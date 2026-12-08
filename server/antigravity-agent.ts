import { spawn } from 'node:child_process'
import { accessSync, constants, statSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { AcpConnection, AcpError, acpObject } from './agent-acp.js'
import type { AgentChoice, AgentPermission, AgentRunOptions, AgentStatus, CliAgentProvider } from './agent-cli.js'

const missing = '未找到 agy。请安装 Antigravity CLI，或在设置中指定可执行文件。'
const loginRequired = 'Antigravity CLI 需要登录。请打开登录终端，然后刷新状态。'
const acpArgs = ['acp', '--sandbox']
type ConfigOption = { id: string; category: string; currentValue: string; choices: AgentChoice[] }

function envValue(env: NodeJS.ProcessEnv, name: string) {
  return Object.entries(env).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1] ?? ''
}

export function resolveAntigravityCommand(env: NodeJS.ProcessEnv, platform = process.platform): string | undefined {
  const name = platform === 'win32' ? 'agy.exe' : 'agy'
  const explicit = envValue(env, 'TEXLOOM_AGY_EXECUTABLE')
  const home = envValue(env, platform === 'win32' ? 'LOCALAPPDATA' : 'HOME')
  const directories = envValue(env, 'PATH').split(path.delimiter).map(directory => directory.trim().replace(/^"(.*)"$/, '$1'))
  if (path.isAbsolute(home)) directories.push(platform === 'win32' ? path.join(home, 'agy', 'bin') : path.join(home, '.local', 'bin'))
  const candidates = explicit ? [explicit] : directories.filter(directory => path.isAbsolute(directory)).map(directory => path.join(directory, name))
  return candidates.find(file => {
    if (!path.isAbsolute(file) || path.basename(file).toLowerCase() !== name) return false
    try { accessSync(file, constants.X_OK); return statSync(file).isFile() } catch { return false }
  })
}

function configOptions(result: Record<string, unknown>): ConfigOption[] {
  if (!Array.isArray(result.configOptions)) return []
  return result.configOptions.flatMap(raw => {
    const option = acpObject(raw)
    if (option.type !== 'select' || typeof option.id !== 'string' || typeof option.currentValue !== 'string' || !Array.isArray(option.options)) return []
    const choices = option.options.flatMap(rawChoice => {
      const choice = acpObject(rawChoice)
      const values: unknown[] = Array.isArray(choice.options) ? choice.options : [choice]
      return values.flatMap(rawValue => {
        const value = acpObject(rawValue)
        return typeof value.value === 'string' && typeof value.name === 'string' ? [{ value: value.value, label: value.name }] : []
      })
    })
    return [{ id: option.id, category: typeof option.category === 'string' ? option.category : option.id, currentValue: option.currentValue, choices }]
  })
}

function selectors(options: ConfigOption[]) {
  return {
    models: options.find(option => option.category === 'model')?.choices ?? [],
    efforts: options.find(isEffort)?.choices ?? [],
  }
}

function isEffort(option: ConfigOption) { return ['thought_level', 'effort'].includes(option.category) }

function isAuthError(error: unknown) {
  return error instanceof Error && (/authentication required|not (?:logged|signed) in|unauthenticated/i.test(error.message)
    || (error instanceof AcpError && error.code === -32000 && /auth|login|sign.in/i.test(error.message)))
}

function initialize(acp: AcpConnection) {
  return acp.request('initialize', { protocolVersion: 1, clientCapabilities: {}, clientInfo: { name: 'texloom', title: 'TeXloom', version: '1.0.0' } }).then(result => {
    if (result.protocolVersion !== 1) throw new Error('此 Antigravity CLI 版本与 TeXloom 的 ACP 协议不兼容')
    return acpObject(result.agentCapabilities)
  })
}

async function closeSession(acp: AcpConnection, capabilities: Record<string, unknown>, sessionId: string) {
  if (acpObject(capabilities.sessionCapabilities).close) await acp.request('session/close', { sessionId }, 2000).catch(() => {})
}

async function probe(executable: string, env: NodeJS.ProcessEnv): Promise<AgentStatus> {
  const cwd = await mkdtemp(path.join(tmpdir(), 'texloom-agy-status-'))
  let acp: AcpConnection | undefined
  try {
    acp = new AcpConnection(executable, acpArgs, cwd, env, () => {})
    const capabilities = await initialize(acp)
    const result = await acp.request('session/new', { cwd, mcpServers: [] })
    if (typeof result.sessionId !== 'string') throw new Error('Antigravity ACP 未返回会话 ID')
    await closeSession(acp, capabilities, result.sessionId)
    return { installed: true, authenticated: true, detail: 'Antigravity ACP 已就绪，使用本机登录', ...selectors(configOptions(result)) }
  } catch (error) {
    const needsLogin = isAuthError(error)
    const detail = needsLogin ? loginRequired : error instanceof Error ? error.message : String(error)
    return { installed: true, authenticated: false, needsLogin, detail }
  } finally {
    await acp?.close()
    await rm(cwd, { recursive: true, force: true }).catch(() => {})
  }
}

const statuses = new Map<string, { until: number; checking: boolean; value: Promise<AgentStatus> }>()

function toolDescription(tool: Record<string, unknown>) {
  const input = acpObject(tool.rawInput)
  const locations: unknown[] = Array.isArray(tool.locations) ? tool.locations : []
  const paths = locations.map(location => acpObject(location).path)
  const details = [input.command, input.path, input.file_path, ...paths].filter((value): value is string => typeof value === 'string' && Boolean(value))
  return [...new Set([typeof tool.title === 'string' ? tool.title : String(tool.kind ?? 'Antigravity CLI'), ...details])].join('\n')
}

type RunAcpOptions = AgentRunOptions & { executable: string; args?: string[] }

export async function runAntigravityAcp({ executable, args = acpArgs, cwd, env, threadId, prompt, recoveryPrompt, model, effort, signal, timeoutSeconds, onEvent, onPermission }: RunAcpOptions) {
  let sessionId = threadId
  let capabilities: Record<string, unknown> = {}
  let connectedSession = false
  let streamedText = ''
  let actualModel: string | undefined
  let cancelled = false
  let timedOut = false
  let killTimer: NodeJS.Timeout | undefined
  const permissions = new Map<string | number, AbortController>()
  const tools = new Map<string, Record<string, unknown>>()
  const seenTools = new Set<string>()
  const acp = new AcpConnection(executable, args, cwd, env, message => {
    const params = acpObject(message.params)
    if (message.method === '$/cancel_request') {
      const id = params.requestId ?? params.id
      if (typeof id === 'string' || typeof id === 'number') permissions.get(id)?.abort()
      return
    }
    if (message.method === 'session/update' && params.sessionId === sessionId && connectedSession) {
      const update = acpObject(params.update)
      const content = acpObject(update.content)
      if (update.sessionUpdate === 'agent_message_chunk' && content.type === 'text' && typeof content.text === 'string') {
        streamedText += content.text
        onEvent({ type: 'delta', text: content.text })
      }
      if (['tool_call', 'tool_call_update'].includes(String(update.sessionUpdate)) && typeof update.toolCallId === 'string') {
        const tool = { ...tools.get(update.toolCallId), ...update }
        tools.set(update.toolCallId, tool)
        if (typeof tool.title === 'string' && !seenTools.has(update.toolCallId)) {
          seenTools.add(update.toolCallId)
          onEvent({ type: 'tool', text: toolDescription(tool) })
        }
      }
      return
    }
    const id = message.id
    if (typeof id !== 'string' && typeof id !== 'number') return
    if (message.method !== 'session/request_permission') { acp.unsupported(id); return }
    const options = (Array.isArray(params.options) ? params.options : []).flatMap<AgentPermission['options'][number]>(raw => {
      const option = acpObject(raw)
      return typeof option.optionId === 'string' && typeof option.name === 'string' && (option.kind === 'allow_once' || option.kind === 'reject_once')
        ? [{ value: option.optionId, label: option.name, kind: option.kind }] : []
    })
    if (cancelled || params.sessionId !== sessionId || !onPermission || !options.length) {
      acp.respond(id, { outcome: { outcome: 'cancelled' } })
      return
    }
    const controller = new AbortController()
    permissions.set(id, controller)
    const tool = acpObject(params.toolCall)
    const knownTool = typeof tool.toolCallId === 'string' ? tools.get(tool.toolCallId) : undefined
    void onPermission({ title: toolDescription({ ...knownTool, ...tool }), options }, controller.signal).catch(() => undefined).then(choice => {
      permissions.delete(id)
      const optionId = !controller.signal.aborted && options.some(option => option.value === choice) ? choice : undefined
      acp.respond(id, { outcome: optionId ? { outcome: 'selected', optionId } : { outcome: 'cancelled' } })
    })
  })
  function cancel() {
    if (cancelled) return
    cancelled = true
    for (const permission of permissions.values()) permission.abort()
    if (connectedSession) acp.notify('session/cancel', { sessionId })
    killTimer = setTimeout(() => acp.terminate(), connectedSession ? 2000 : 0)
  }
  signal?.addEventListener('abort', cancel, { once: true })
  if (signal?.aborted) cancel()
  const timer = timeoutSeconds > 0 ? setTimeout(() => { timedOut = true; cancel() }, timeoutSeconds * 1000) : undefined
  try {
    capabilities = await initialize(acp)
    const setup = { cwd, mcpServers: [] }
    let result: Record<string, unknown> | undefined
    let resumed = false
    if (threadId) {
      const method = acpObject(capabilities.sessionCapabilities).resume ? 'session/resume' : capabilities.loadSession ? 'session/load' : undefined
      if (!method) throw new Error('此 Antigravity CLI 版本不支持恢复对话')
      try { result = await acp.request(method, { ...setup, sessionId: threadId }); resumed = true }
      catch (error) {
        if (!(error instanceof AcpError) || error.code !== -32002) throw error
      }
    }
    result ??= await acp.request('session/new', setup)
    if (!resumed) {
      if (typeof result.sessionId !== 'string' || !result.sessionId) throw new Error('Antigravity ACP 未返回会话 ID')
      sessionId = result.sessionId
    }
    connectedSession = true
    if (cancelled) throw new Error('已停止本次运行')
    onEvent({ type: 'thread', threadId: sessionId })
    let config = configOptions(result)
    async function select(option: ConfigOption | undefined, value: string, required: boolean) {
      if (!option?.choices.some(choice => choice.value === value)) {
        if (required) throw new Error(`当前 Antigravity 会话不支持所选项（${value}），请刷新 Agent CLI 设置。`)
        return
      }
      if (option.currentValue === value) return
      const updated = configOptions(await acp.request('session/set_config_option', { sessionId, configId: option.id, value }))
      config = updated.length ? updated : config.map(item => item.id === option.id ? { ...item, currentValue: value } : item)
    }
    await select(config.find(option => option.category === 'mode'), 'accept-edits', false)
    if (model) await select(config.find(option => option.category === 'model'), model, true)
    if (effort !== 'auto') await select(config.find(isEffort), effort, true)
    actualModel = config.find(option => option.category === 'model')?.currentValue || undefined
    if (cancelled) throw new Error('已停止本次运行')
    const reply = await acp.request('session/prompt', { sessionId, prompt: [{ type: 'text', text: threadId && !resumed && recoveryPrompt ? recoveryPrompt : prompt }] }, 0)
    if (cancelled || reply.stopReason === 'cancelled') throw new Error('已停止本次运行')
    if (reply.stopReason !== 'end_turn') throw new Error(`Antigravity 提前结束本轮回复（${String(reply.stopReason ?? '未知原因')}）`)
    return { code: 0, text: streamedText.trim(), threadId: sessionId, model: actualModel }
  } catch (error) {
    const detail = timedOut ? `Antigravity CLI 已达到 ${timeoutSeconds} 秒运行上限` : cancelled ? '已停止本次运行' : isAuthError(error) ? loginRequired : error instanceof Error ? error.message : String(error)
    if (isAuthError(error)) statuses.delete(executable)
    return { code: -1, text: streamedText.trim(), threadId: sessionId, error: detail, model: actualModel }
  } finally {
    signal?.removeEventListener('abort', cancel)
    clearTimeout(timer)
    clearTimeout(killTimer)
    for (const permission of permissions.values()) permission.abort()
    if (connectedSession && sessionId) await closeSession(acp, capabilities, sessionId)
    await acp.close()
  }
}

export const antigravityProvider: CliAgentProvider = {
  id: 'antigravity',
  label: 'Antigravity CLI',
  status(env, _keyConfigured, refresh) {
    const executable = resolveAntigravityCommand(env)
    if (!executable) return Promise.resolve({ installed: false, authenticated: false, detail: missing })
    const cached = statuses.get(executable)
    if (cached && (cached.checking || (!refresh && cached.until > Date.now()))) return cached.value
    const entry = { until: 0, checking: true, value: probe(executable, env) }
    statuses.set(executable, entry)
    void entry.value.then(status => { entry.until = Date.now() + (status.authenticated ? 60_000 : 10_000); entry.checking = false }, () => statuses.delete(executable))
    return entry.value
  },
  login(env) {
    if (process.platform !== 'win32') throw new Error('请在系统终端运行 agy acp --login')
    const executable = resolveAntigravityCommand(env)
    if (!executable) throw new Error(missing)
    statuses.delete(executable)
    const child = spawn('powershell.exe', ['-NoExit', '-NoProfile', '-Command', '& $env:TEXLOOM_AGY_EXECUTABLE acp --login'], { detached: true, windowsHide: false, stdio: 'ignore', env: { ...env, TEXLOOM_AGY_EXECUTABLE: executable } })
    child.on('error', () => {})
    child.unref()
  },
  async run(options) {
    const executable = resolveAntigravityCommand(options.env)
    if (!executable) throw new Error(missing)
    return runAntigravityAcp({ ...options, executable })
  },
}
