import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'

export function acpObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export class AcpError extends Error {
  constructor(message: string, readonly code?: number) { super(message) }
}

export class AcpConnection {
  private readonly child
  private readonly closed: Promise<void>
  private readonly requests = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }>()
  private nextId = 0
  private failure?: Error
  private stderr = ''

  constructor(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, onMessage: (message: Record<string, unknown>) => void) {
    const child = this.child = spawn(command, args, { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    this.closed = new Promise(resolve => child.once('close', () => {
      this.end(new Error(this.stderr.trim() || 'Antigravity CLI 已断开连接'))
      resolve()
    }))
    child.on('error', error => this.end(error))
    child.stdin.on('error', error => this.end(error))
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { this.stderr = (this.stderr + chunk).slice(-1600) })
    createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', line => {
      let message: Record<string, unknown>
      try { message = acpObject(JSON.parse(line)) } catch { return }
      if (typeof message.method === 'string') { onMessage(message); return }
      const request = typeof message.id === 'number' ? this.requests.get(message.id) : undefined
      if (!request) return
      const error = acpObject(message.error)
      if (message.error) request.reject(new AcpError(typeof error.message === 'string' ? error.message : 'Antigravity ACP 请求失败', typeof error.code === 'number' ? error.code : undefined))
      else request.resolve(acpObject(message.result))
    })
  }

  private end(error: Error) {
    this.failure ??= error
    for (const request of this.requests.values()) request.reject(error)
  }

  private write(message: object) {
    if (!this.failure && !this.child.stdin.destroyed) this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
  }

  async request(method: string, params: object, timeoutMs = 30_000): Promise<Record<string, unknown>> {
    if (this.failure) throw this.failure
    const id = ++this.nextId
    let timeout: NodeJS.Timeout | undefined
    try {
      return await new Promise((resolve, reject) => {
        this.requests.set(id, { resolve, reject })
        if (timeoutMs > 0) timeout = setTimeout(() => reject(new Error(`Antigravity ACP 请求超时（${method}）`)), timeoutMs)
        this.write({ id, method, params })
      })
    } finally {
      clearTimeout(timeout)
      this.requests.delete(id)
    }
  }

  notify(method: string, params: object) { this.write({ method, params }) }
  respond(id: string | number, result: object) { this.write({ id, result }) }
  unsupported(id: string | number) { this.write({ id, error: { code: -32601, message: 'Method not supported by TeXloom' } }) }
  terminate() { this.child.kill() }

  async close() {
    this.child.stdin.end()
    const timer = new AbortController()
    try {
      await Promise.race([this.closed, delay(800, undefined, { signal: timer.signal }).then(() => this.terminate())])
      await this.closed
    } finally { timer.abort() }
  }
}
