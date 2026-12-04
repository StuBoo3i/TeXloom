import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'

function executableInfo(file: string) {
  try {
    const candidate = statSync(file, { throwIfNoEntry: false })
    return candidate?.isFile() ? candidate : undefined
  } catch (error) {
    if (!['ENOTDIR', 'EACCES', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
  }
}

export function resolveCodexCommand(env: NodeJS.ProcessEnv): string | undefined {
  if (process.platform !== 'win32') return 'codex'

  const searchPath = Object.entries(env).find(([key]) => key.toLowerCase() === 'path')?.[1] ?? ''
  for (const entry of searchPath.split(path.delimiter)) {
    const directory = entry.trim().replace(/^"(.*)"$/, '$1')
    if (!path.isAbsolute(directory)) continue
    const executable = path.join(directory, 'codex.exe')
    if (executableInfo(executable)) return executable
  }

  const local = Object.entries(env).find(([key]) => key.toLowerCase() === 'localappdata')?.[1]
  if (!local || !path.isAbsolute(local)) return undefined
  // Codex Desktop exposes its CLI to the app's processes but may leave the user PATH unchanged.
  const bin = path.join(local, 'OpenAI', 'Codex', 'bin')
  let newest: { executable: string; modified: number } | undefined
  try {
    for (const entry of readdirSync(bin, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^[a-f0-9]{16}$/i.test(entry.name)) continue
      const executable = path.join(bin, entry.name, 'codex.exe')
      const file = executableInfo(executable)
      if (file && (!newest || file.mtimeMs > newest.modified)) {
        newest = { executable, modified: file.mtimeMs }
      }
    }
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
  }
  return newest?.executable
}
