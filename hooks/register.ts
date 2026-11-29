import type { EngineInterface, PluginOptions, PromptComposeSection, Register } from 'claude-code'

const RULES = 'instructions/rules.md'
const TURN = 'instructions/turn.md'
const TOOL = 'instructions/tool.md'
const AGENT = 'instructions/agent.md'
const AGENT_CALL = 'instructions/agent-call.md'
const PAGE_FETCH = 'instructions/page-fetch.md'
const LANGUAGE = 'instructions/language.md'
const LANGUAGE_PLACEHOLDER = '{language}'
const LANGUAGE_FALLBACK = "the language of the user's messages"
const LANGUAGE_TOOLS: ReadonlySet<string> = new Set(['Agent', 'Task', 'SendMessage', 'TaskOutput'])
const AGENT_TOOLS: ReadonlySet<string> = new Set(['Agent', 'Task'])
const SHELL_TOOLS: ReadonlySet<string> = new Set(['Bash', 'PowerShell'])
const FORK = 'fork'
const URL_FETCH = /\b(curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b[^\n]*https?:\/\//i
const AGENT_SECTIONS: ReadonlySet<string> = new Set(['Doing the task', 'Facts and checks', 'Code and commands', 'Skills and delegation'])
const BARE = 'bare'
const SKILL_LISTING = 'skill_listing'
const LISTING_ENTRY = '- '

export const register: Register = (on, options) => {
  const deferredTools = namesIn(options.deferred_tools)
  const loadedTools = namesIn(options.loaded_tools)
  const excludedToolLines = namesIn(options.excluded_tool_lines)
  const excludedSections = namesIn(options.excluded_sections)
  const excludedReminders = namesIn(options.excluded_reminders)
  const excludedAgents = namesIn(options.excluded_agents)
  const describedSkills = namesIn(options.described_skills)
  const remindedCommands = namesIn(options.reminded_commands)
  const toolReminderMinTokens = numberIn(options.tool_reminder_min_tokens)

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)

    if (e.traits.includes(BARE)) return composed

    const kept = composed.sections.filter(section => !isExcluded(section.id, e.model, excludedSections))

    return { sections: [...kept, section($, 'rules', await readOwn($, RULES))] }
  })

  on('tool.describe', async ($, e, next) => {
    const described = await next(e)
    const description = withoutLines(described.description, excludedToolLines)

    if (deferredTools.has(e.tool)) return { ...described, description, isDeferred: true }
    if (loadedTools.has(e.tool)) return { ...described, description, isDeferred: false }

    return { ...described, description }
  })

  on('tool.call', async ($, e, next) => {
    if (isAgentCallWithoutModel(e, excludedAgents)) return { deny: await readOwn($, AGENT_CALL) }
    if (e.agentId !== undefined) return next(e)

    const called = await next(e)

    if (called.deny !== undefined) return called

    const reminders = [
      ...(LANGUAGE_TOOLS.has(e.tool) ? [await languageReminder($)] : []),
      ...(fetchesUrlFromShell(e) ? [await readOwn($, PAGE_FETCH)] : []),
      ...((await isContextAtLeast($, toolReminderMinTokens)) ? [await readOwn($, TOOL)] : []),
    ]

    return reminders.length === 0 ? called : { ...called, context: [...(called.context ?? []), ...reminders] }
  })

  on('classic.SubagentStart', async ($, e, next) => {
    const started = await next(e)

    if (excludedAgents.has(e.agent_type)) return started

    const rules = sectionsOf(await readOwn($, RULES), AGENT_SECTIONS)

    return { ...started, additionalContext: [...(started.additionalContext ?? []), `${await readOwn($, AGENT)}\n\n${rules}`] }
  })

  on('prompt.attachment', ($, e, next) => {
    if (excludedReminders.has(e.type)) return { text: null }
    if (e.type !== SKILL_LISTING) return next(e)

    const isDescribed = (skill: string): boolean => skill.startsWith(`${$.plugin.name}:`) || describedSkills.has(skill)

    return next({ ...e, text: withOtherSkillsByName(e.text, isDescribed) })
  })

  on('prompt.submit', async ($, e, next) => {
    const isSkippedCommand = e.command !== undefined && !remindedCommands.has(e.command.name)

    if ((e.turnId !== undefined && !e.wait) || isSkippedCommand || e.isMeta === true) return next(e)

    return next({ ...e, context: [...(e.context ?? []), await readOwn($, TURN), await languageReminder($)] })
  })
}

async function languageReminder($: EngineInterface): Promise<string> {
  const language = await $.settings.read({ key: 'language' })
  const name = typeof language === 'string' && language.trim() !== '' ? language.trim() : LANGUAGE_FALLBACK

  return (await readOwn($, LANGUAGE)).replace(LANGUAGE_PLACEHOLDER, name)
}

async function readOwn($: EngineInterface, path: string): Promise<string> {
  return (await $.fs.read(`${$.plugin.root}/${path}`)).trim()
}

function isAgentCallWithoutModel(call: object, exemptTypes: ReadonlySet<string>): boolean {
  const tool = fieldOf(call, 'tool')
  const type = fieldOf(call, 'subagent_type')

  if (typeof tool !== 'string' || !AGENT_TOOLS.has(tool) || typeof fieldOf(call, 'model') === 'string') return false

  return !(typeof type === 'string' && (type === FORK || exemptTypes.has(type)))
}

function fetchesUrlFromShell(call: object): boolean {
  const tool = fieldOf(call, 'tool')
  const command = fieldOf(call, 'command')

  return typeof tool === 'string' && SHELL_TOOLS.has(tool) && typeof command === 'string' && URL_FETCH.test(command)
}

function fieldOf(value: object, key: string): unknown {
  return Reflect.get(value, key)
}

async function isContextAtLeast($: EngineInterface, minTokens: number): Promise<boolean> {
  const { context } = await $.session.usage()

  return (context.tokens ?? 0) >= minTokens
}

function isExcluded(id: string, model: string, entries: ReadonlySet<string>): boolean {
  return [...entries].some(entry => {
    const [entryId, modelPart] = entry.split('@')

    return entryId === id && (modelPart === undefined || model.includes(modelPart))
  })
}

function withOtherSkillsByName(listing: string, isDescribed: (skill: string) => boolean): string {
  const kept: string[] = []
  let isCollapsing = false

  for (const line of listing.split('\n')) {
    if (line.startsWith(LISTING_ENTRY)) {
      const skill = skillOf(line)
      isCollapsing = !isDescribed(skill)
      kept.push(isCollapsing ? `${LISTING_ENTRY}${skill}` : line)
    } else if (!isCollapsing) {
      kept.push(line)
    }
  }

  return kept.join('\n')
}

function skillOf(entry: string): string {
  const end = entry.indexOf(': ', LISTING_ENTRY.length)

  return entry.slice(LISTING_ENTRY.length, end === -1 ? undefined : end)
}

function withoutLines(text: string, phrases: ReadonlySet<string>): string {
  return text.split('\n').filter(line => ![...phrases].some(phrase => phrase !== '' && line.includes(phrase))).join('\n')
}

function sectionsOf(text: string, names: ReadonlySet<string>): string {
  return text.split(/\n(?=## )/).filter(part => names.has(part.slice(3, part.indexOf('\n')).trim())).join('\n\n').trim()
}

function section($: EngineInterface, name: string, text: string): PromptComposeSection {
  return { id: `${$.plugin.name}:${name}`, scope: 'session', text }
}

function namesIn(value: PluginOptions[string] | undefined): ReadonlySet<string> {
  return new Set(typeof value === 'object' ? value : [])
}

function numberIn(value: PluginOptions[string] | undefined): number {
  return typeof value === 'number' ? value : 0
}
