import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const TEXTS: Readonly<Record<string, string>> = {
  'work.md': '# Working rules\n\n## Facts and checks\n\nfacts rule',
  'writing.md': '## Final answer\n\nanswer rule',
  'agent.md': 'agent text',
  'language.md': 'text for the user is in {language}',
}
const LISTING = [
  'Skills:',
  '- vesper-sieve:clean-code: design heuristics',
  '  second line of its description',
  '- other:skill: a long description',
  '  that continues here',
  '- plain',
].join('\n')
const COMPOSE = { model: 'claude-haiku-test', promptModel: 'claude-haiku-test', surfaces: [], tools: [], outputStyle: null } as const
const ENGINE_TOOL = { plugin: 'engine', tier: 'core' } as const
const OTHER_TOOL = { plugin: 'mcp:docs', tier: 'user' } as const
const DESCRIPTION = 'first line\nIf on the default branch, branch first\nlast line'

function standForEngine(on: On): void {
  on('fs.read', (_, e) => ({ value: TEXTS[e.path.split('\\').join('/').split('/').at(-1) ?? ''] ?? '' }))
  on('settings.read', () => ({ value: { language: 'russian' } }))
  on('tool.call', () => ({ result: {} }))
  on('tool.describe', (_, e) => ({ description: e.description }))
  on('prompt.attachment', (_, e) => ({ text: e.text }))
}

test('the rules join the system prompt as its last section', async ($, on) => {
  standForEngine(on)
  on('prompt.compose', () => ({ sections: [{ id: 'core', scope: 'shared', text: 'core text' }] }))

  const composed = await $.prompt.compose({ ...COMPOSE, traits: [] })

  expect(composed.sections).toEqual([
    { id: 'core', scope: 'shared', text: 'core text' },
    { id: 'vesper-sieve:rules', scope: 'session', text: `${TEXTS['work.md']}\n\n${TEXTS['writing.md']}` },
  ])
})

test('an excluded section leaves the prompt, for every model or for the named one', async ($, on) => {
  standForEngine(on)
  on('prompt.compose', () => ({
    sections: [
      { id: 'act_dont_rederive', scope: 'shared', text: 'a' },
      { id: 'heron_brook', scope: 'shared', text: 'b' },
      { id: 'core', scope: 'shared', text: 'c' },
    ],
  }))

  const forHaiku = await $.prompt.compose({ ...COMPOSE, traits: [] })
  const forOther = await $.prompt.compose({ ...COMPOSE, model: 'claude-other-test', traits: [] })

  expect(forHaiku.sections.map(section => section.id)).toEqual(['core', 'vesper-sieve:rules'])
  expect(forOther.sections.map(section => section.id)).toEqual(['heron_brook', 'core', 'vesper-sieve:rules'])
})

test('a bare session keeps its prompt as it is', async ($, on) => {
  standForEngine(on)
  on('prompt.compose', () => ({ sections: [{ id: 'bare', scope: 'shared', text: 'bare text' }] }))

  const composed = await $.prompt.compose({ ...COMPOSE, traits: ['bare'] })

  expect(composed.sections).toEqual([{ id: 'bare', scope: 'shared', text: 'bare text' }])
})

test('a subagent gets the agent text and the working rules, and an excluded type gets nothing', async ($, on) => {
  standForEngine(on)
  on('classic.SubagentStart', () => ({ additionalContext: ['from another hook'] }))

  const started = await $.classic.SubagentStart({ agent_type: 'general-purpose', agent_id: 'agent-1' })
  const fetcher = await $.classic.SubagentStart({ agent_type: 'web-fetch', agent_id: 'agent-2' })

  expect(started.additionalContext).toEqual(['from another hook', `agent text\n\n${TEXTS['work.md']}`])
  expect(fetcher.additionalContext).toEqual(['from another hook'])
})

test('every tool call runs, and only a subagent result carries the language sentence', async ($, on) => {
  standForEngine(on)

  const agent = await $.tool.call({ tool: 'Agent', description: 'search', prompt: 'find it', subagent_type: 'Explore' })
  const edit = await $.tool.call({ tool: 'Edit', file_path: 'src/app.ts', old_string: 'a', new_string: 'b' })
  const inside = await $.tool.call({ tool: 'SendMessage', to: 'agent-1', message: 'go on', agentId: 'agent-2' })

  expect(agent).toEqual({ result: {}, context: ['text for the user is in russian'] })
  expect(edit).toEqual({ result: {} })
  expect(inside).toEqual({ result: {} })
})

test('skills from other sources are listed by name only', async ($, on) => {
  standForEngine(on)

  const listed = await $.prompt.attachment({ type: 'skill_listing', text: LISTING, origin: { kind: 'engine' } })

  expect(listed.text).toBe(['Skills:', '- vesper-sieve:clean-code: design heuristics', '  second line of its description', '- other:skill', '- plain'].join('\n'))
})

test('an excluded reminder reaches the model as nothing, and another attachment stays whole', async ($, on) => {
  standForEngine(on)

  const dropped = await $.prompt.attachment({ type: 'total_tokens_reminder', text: 'tokens left', origin: { kind: 'engine' } })
  const kept = await $.prompt.attachment({ type: 'date', text: 'today', origin: { kind: 'engine' } })
  const fromHook = await $.prompt.attachment({ type: 'total_tokens_reminder', text: 'from a hook', origin: { kind: 'hook', event: 'PostToolUse' } })

  expect(dropped.text).toBeNull()
  expect(kept.text).toBe('today')
  expect(fromHook.text).toBe('from a hook')
})

test('a sleeping tool is deferred, a loaded one is not, and another tool keeps its placement', async ($, on) => {
  standForEngine(on)

  const sleeping = await $.tool.describe({ tool: 'PowerShell', description: DESCRIPTION, provider: ENGINE_TOOL })
  const loaded = await $.tool.describe({ tool: 'WebSearch', description: DESCRIPTION, provider: ENGINE_TOOL })
  const other = await $.tool.describe({ tool: 'Read', description: DESCRIPTION, provider: ENGINE_TOOL })

  expect(sleeping.isDeferred).toBe(true)
  expect(loaded.isDeferred).toBe(false)
  expect(other.isDeferred).toBeUndefined()
})

test('an excluded line leaves a built-in tool description and stays in any other tool', async ($, on) => {
  standForEngine(on)

  const builtIn = await $.tool.describe({ tool: 'Read', description: DESCRIPTION, provider: ENGINE_TOOL })
  const external = await $.tool.describe({ tool: 'mcp__docs__search', description: DESCRIPTION, provider: OTHER_TOOL })

  expect(builtIn.description).toBe('first line\nlast line')
  expect(external.description).toBe(DESCRIPTION)
})
