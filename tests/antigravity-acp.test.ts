import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runAntigravityAcp } from '../server/antigravity-agent.js'
import { type AgentEvent, type AgentRunOptions } from '../server/agent-cli.js'
import { laneKey, normalizeAgentSession, sharedAgentContext } from '../server/agent-session.js'

const fakeAcp = String.raw`
  const readline = require('node:readline')
  const send = message => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
  const update = update => send({ method: 'session/update', params: { sessionId: 'saved', update } })
  let configOptions = [
    { id: 'model', type: 'select', category: 'model', currentValue: 'default-model', options: [{ value: 'custom-model', name: 'Custom' }] },
    { id: 'mode', type: 'select', category: 'mode', currentValue: 'default', options: [{ value: 'accept-edits', name: 'Accept Edits' }] },
  ]
  let promptId
  readline.createInterface({ input: process.stdin }).on('line', line => {
    const { id, method, params, result } = JSON.parse(line)
    const respond = result => send({ id, result })
    switch (method) {
      case 'initialize':
        respond({ protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { close: {} } } })
        break
      case 'session/load':
        if (params.sessionId !== 'saved') throw new Error('wrong session')
        update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'historical text' } })
        respond({ configOptions })
        break
      case 'session/set_config_option':
        if (!configOptions.find(option => option.id === params.configId)?.options.some(choice => choice.value === params.value)) throw new Error('wrong config')
        configOptions = configOptions.map(option => option.id === params.configId ? { ...option, currentValue: params.value } : option)
        respond({ configOptions })
        break
      case 'session/prompt':
        if (configOptions.find(option => option.id === 'mode')?.currentValue !== 'accept-edits') throw new Error('workspace edit mode was not set')
        promptId = id
        update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '中' } })
        send({ id: 77, method: 'session/request_permission', params: {
          sessionId: 'saved', toolCall: { title: 'Edit main.tex', locations: [{ path: 'main.tex' }] },
          options: [
            { kind: 'allow_once', optionId: 'yes', name: 'Allow once' },
            { kind: 'allow_always', optionId: 'always', name: 'Always' },
            { kind: 'reject_once', optionId: 'no', name: 'Deny once' },
          ],
        } })
        break
      case 'session/cancel':
        send({ id: promptId, result: { stopReason: 'cancelled' } })
        break
      case 'session/close':
        respond({})
        break
      default:
        if (id !== 77 || result.outcome.outcome === 'cancelled') break
        update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: result.outcome.optionId === 'yes' ? '文' : '拒绝' } })
        send({ id: promptId, result: { stopReason: 'end_turn' } })
    }
  })
`

function run(options: Partial<AgentRunOptions>) {
  return runAntigravityAcp({
    executable: process.execPath, args: ['--eval', fakeAcp],
    cwd: process.cwd(), env: process.env, mode: 'edit', threadId: 'saved',
    prompt: 'Continue', model: 'custom-model', effort: 'auto', timeoutSeconds: 5,
    onEvent: () => {}, ...options,
  })
}

test('Antigravity resumes with workspace edit approval and forwards single-use tool permission', async () => {
  const events: AgentEvent[] = []
  const result = await run({
    onEvent: event => events.push(event),
    onPermission: async permission => {
      assert.match(permission.title, /main\.tex/)
      assert.deepEqual(permission.options.map(option => option.value), ['yes', 'no'])
      return 'yes'
    },
  })
  assert.deepEqual(result, { code: 0, model: 'custom-model', text: '中文', threadId: 'saved' })
  assert.deepEqual(events, [{ type: 'thread', threadId: 'saved' }, { type: 'delta', text: '中' }, { type: 'delta', text: '文' }])
})

test('Stopping Antigravity cancels a pending permission and preserves the partial response', async () => {
  const controller = new AbortController()
  const result = await run({
    signal: controller.signal,
    onPermission: async (_permission, signal) => {
      const cancelled = new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))
      controller.abort()
      await cancelled
      return undefined
    },
  })
  assert.equal(result.code, -1)
  assert.equal(result.text, '中')
  assert.equal(result.threadId, 'saved')
  assert.match(result.error ?? '', /已停止/)
})

test('Antigravity native session IDs and its only recovery context survive a TeXloom reload', () => {
  const key = laneKey('antigravity', 'antigravity-default')
  const saved = normalizeAgentSession({
    schemaVersion: 2,
    messages: [
      { id: 1, role: 'user', provider: 'codex', profileId: 'codex-default', text: 'other agent' },
      { id: 2, role: 'assistant', provider: 'antigravity', profileId: 'antigravity-default', text: 'own conversation' },
    ],
    lanes: { [key]: { provider: 'antigravity', profileId: 'antigravity-default', threadId: 'saved', lastSeen: 2 } },
  })
  assert.equal(saved.lanes[key].threadId, 'saved')
  assert.match(sharedAgentContext(saved, key, 12, false, true), /own conversation/)
  assert.doesNotMatch(sharedAgentContext(saved, key, 12, false, true), /other agent/)
  assert.equal(sharedAgentContext(saved, key, 0, true), '')
})
