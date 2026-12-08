import { t } from './i18n'
export type AgentProviderId = 'codex' | 'claude' | 'gemini' | 'doubao' | 'antigravity'
export type AgentChoice = { value: string; label: string }
export type AgentPermission = { requestId: string; title: string; options: (AgentChoice & { kind: 'allow_once' | 'reject_once' })[] }
export type AgentProfile = {
  id: string
  provider: AgentProviderId
  label: string
  isolated: boolean
  model: string
  effort: 'auto' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  timeoutSeconds: number
  contextTurns: number
  shareContext: boolean
  executablePath?: string
  keyConfigured: boolean
  status: { installed: boolean; authenticated: boolean; needsLogin?: boolean; detail: string; account?: { name?: string; email?: string }; models?: AgentChoice[]; efforts?: AgentChoice[] }
}
export type AgentChange = { path: string; kind: 'created' | 'modified' | 'deleted'; beforeHash?: string; afterHash?: string; beforeSize: number; afterSize: number; binary: boolean; before?: string; after?: string }
export type AgentMessage = { id: number; role: 'user' | 'assistant' | 'system'; text: string; at: string; provider: AgentProviderId; profileId: string; model?: string; status?: 'partial' }
export type AgentSession = { schemaVersion: 2; messages: AgentMessage[]; pending: AgentChange[]; pendingLane?: string; running: boolean }
export const providerLabels: Record<AgentProviderId, string> = { codex: 'Codex CLI', claude: 'Claude Code', gemini: 'Gemini CLI', antigravity: 'Antigravity CLI', get doubao() { return t("豆包 CLI") } }
export const usesNativeDraft = (provider?: AgentProviderId) => provider === 'codex' || provider === 'antigravity'
export const agentProfilesUrl = (refresh = false) => '/api/agent/profiles' + (refresh ? '?refresh=1' : '')

export function preferredAgentProfile(projectId: string): string {
  const selected = localStorage.getItem('texloom:agent-profile:' + projectId)
  return selected === 'antigravity-sandbox' ? 'antigravity-default' : selected || 'codex-default'
}

export async function agentApi<T>(url: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(url, { method, headers: { 'X-TeXloom-Agent': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  if (!response.ok) {
    const detail = await response.json().catch(() => ({})) as { message?: string; error?: string }
    throw new Error(detail.message || detail.error || t("请求失败（{0}）", response.status))
  }
  return response.json() as Promise<T>
}
