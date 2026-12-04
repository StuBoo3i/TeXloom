using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Threading;
using System.Windows.Forms;

internal static class Launcher
{
    [STAThread]
    private static int Main(string[] args)
    {
        bool stop = args.Contains("--stop");
        bool openBrowser = !args.Contains("--no-browser");
        int port;
        if (!int.TryParse(Environment.GetEnvironmentVariable("TEXLOOM_DESKTOP_PORT"), out port) || port < 1024 || port > 65535)
            port = 3001;
        string url = "http://127.0.0.1:" + port;
        string instance = @"Local\TeXloom.Desktop." + port;
        Application.EnableVisualStyles();

        using (var mutex = new Mutex(false, instance))
        {
            bool ownsMutex;
            try { ownsMutex = mutex.WaitOne(0); }
            catch (AbandonedMutexException) { ownsMutex = true; }
            if (!ownsMutex)
            {
                if (stop)
                {
                    try { using (var signal = EventWaitHandle.OpenExisting(instance + ".stop")) signal.Set(); }
                    catch (WaitHandleCannotBeOpenedException) { return 1; }
                    try { if (!mutex.WaitOne(15000)) return 1; }
                    catch (AbandonedMutexException) { }
                    mutex.ReleaseMutex();
                    return 0;
                }
                if (WaitForService(url, null))
                {
                    if (openBrowser) OpenWorkspace(url);
                    return 0;
                }
                return ShowFailure("The existing TeXloom instance did not respond.");
            }

            try
            {
                if (stop) return 0;
                if (IPGlobalProperties.GetIPGlobalProperties().GetActiveTcpListeners().Any(listener =>
                    listener.Port == port && (IPAddress.IsLoopback(listener.Address) || listener.Address.Equals(IPAddress.Any) || listener.Address.Equals(IPAddress.IPv6Any))))
                    return ShowFailure("Port " + port + " is already in use. Close the other service and open TeXloom again.");
                return Run(url, port, instance, openBrowser);
            }
            catch (Exception error) { return ShowFailure(error.Message); }
            finally { mutex.ReleaseMutex(); }
        }
    }

    private static int Run(string url, int port, string instance, bool openBrowser)
    {
        string app = AppDomain.CurrentDomain.BaseDirectory;
        string state = Environment.GetEnvironmentVariable("TEXLOOM_DATA_ROOT");
        if (string.IsNullOrEmpty(state) || !Path.IsPathRooted(state))
            state = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TeXloom");
        string cache = Path.Combine(state, "tectonic");
        SeedCache(Path.Combine(app, "runtime", "tex-cache"), cache);
        Directory.CreateDirectory(state);
        string log = Path.Combine(state, "service.log");
        var processInfo = new ProcessStartInfo(Path.Combine(app, "runtime", "node.exe"), "server/index.js");
        processInfo.WorkingDirectory = app;
        processInfo.UseShellExecute = false;
        processInfo.CreateNoWindow = true;
        processInfo.RedirectStandardOutput = true;
        processInfo.RedirectStandardError = true;
        processInfo.EnvironmentVariables["PORT"] = port.ToString();
        processInfo.EnvironmentVariables["TEXLOOM_DATA_ROOT"] = state;
        processInfo.EnvironmentVariables["TECTONIC_CACHE_DIR"] = cache;
        processInfo.EnvironmentVariables["PATH"] = (processInfo.EnvironmentVariables["PATH"] ?? "") + ";" + Path.Combine(app, "runtime", "git", "cmd");

        using (var signal = new EventWaitHandle(false, EventResetMode.ManualReset, instance + ".stop"))
        using (var writer = new StreamWriter(log, false) { AutoFlush = true })
        using (var child = new Process { StartInfo = processInfo })
        {
            DataReceivedEventHandler append = (sender, entry) => {
                if (entry.Data != null) lock (writer) writer.WriteLine(entry.Data);
            };
            child.OutputDataReceived += append;
            child.ErrorDataReceived += append;
            child.Start();
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            try
            {
                if (!WaitForService(url, child))
                    return ShowFailure("The local service could not start. See " + log);
                if (openBrowser) OpenWorkspace(url);
                using (var icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath))
                using (var menu = new ContextMenuStrip())
                using (var tray = new NotifyIcon { Icon = icon, Text = "TeXloom", ContextMenuStrip = menu, Visible = true })
                using (var timer = new System.Windows.Forms.Timer { Interval = 500 })
                {
                    menu.Items.Add("Open TeXloom", null, (sender, entry) => OpenWorkspace(url));
                    menu.Items.Add("Exit TeXloom", null, (sender, entry) => Application.ExitThread());
                    tray.DoubleClick += (sender, entry) => OpenWorkspace(url);
                    timer.Tick += (sender, entry) => {
                        if (signal.WaitOne(0) || child.HasExited) Application.ExitThread();
                    };
                    timer.Start();
                    Application.Run();
                    tray.Visible = false;
                }
                return 0;
            }
            finally
            {
                if (!child.HasExited) child.Kill();
                child.WaitForExit();
            }
        }
    }

    private static void SeedCache(string seed, string cache)
    {
        if (!Directory.Exists(seed)) return;
        Directory.CreateDirectory(cache);
        foreach (string file in Directory.GetFiles(seed))
        {
            string target = Path.Combine(cache, Path.GetFileName(file));
            if (!File.Exists(target)) File.Copy(file, target);
        }
        foreach (string directory in Directory.GetDirectories(seed))
            SeedCache(directory, Path.Combine(cache, Path.GetFileName(directory)));
    }

    private enum ServiceStatus { Unavailable, TeXloom, InUse }

    private static ServiceStatus CheckService(string url)
    {
        try
        {
            var request = (HttpWebRequest)WebRequest.Create(url + "/api/health");
            request.Proxy = null;
            request.AllowAutoRedirect = false;
            request.Timeout = 650;
            request.ReadWriteTimeout = 650;
            using (var response = (HttpWebResponse)request.GetResponse())
                return response.Headers["X-TeXloom-Desktop"] == "1" ? ServiceStatus.TeXloom : ServiceStatus.InUse;
        }
        catch (WebException error)
        {
            if (error.Response != null)
            {
                error.Response.Dispose();
                return ServiceStatus.InUse;
            }
            return error.Status == WebExceptionStatus.ConnectFailure || error.Status == WebExceptionStatus.Timeout
                ? ServiceStatus.Unavailable : ServiceStatus.InUse;
        }
    }

    private static bool WaitForService(string url, Process child)
    {
        var timer = Stopwatch.StartNew();
        while (timer.Elapsed < TimeSpan.FromSeconds(20))
        {
            if (child != null && child.HasExited) return false;
            var status = CheckService(url);
            if (status == ServiceStatus.TeXloom) return true;
            if (status == ServiceStatus.InUse) return false;
            Thread.Sleep(150);
        }
        return false;
    }

    private static void OpenWorkspace(string url)
    {
        try { Process.Start(new ProcessStartInfo(url + "/?view=workspace") { UseShellExecute = true }); }
        catch (Exception error) { ShowFailure(error.Message + Environment.NewLine + url); }
    }

    private static int ShowFailure(string message)
    {
        MessageBox.Show(message, "TeXloom", MessageBoxButtons.OK, MessageBoxIcon.Error);
        return 1;
    }
}
