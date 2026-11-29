import type { EngineInterface, PluginOptions, PromptComposeSection, Register } from 'claude-code'

const RULES = 'instructions/rules.md'
const TURN = 'instructions/turn.md'
const TOOL = 'instructions/tool.md'
const AGENT = 'instructions/agent.md'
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
    if (e.agentId !== undefined) return next(e)

    const called = await next(e)

    if (called.deny !== undefined || !(await isContextAtLeast($, toolReminderMinTokens))) return called

    return { ...called, context: [...(called.context ?? []), await readOwn($, TOOL)] }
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
    if ((e.turnId !== undefined && !e.wait) || e.command !== undefined || e.isMeta === true) return next(e)

    return next({ ...e, context: [...(e.context ?? []), await readOwn($, TURN)] })
  })
}

async function readOwn($: EngineInterface, path: string): Promise<string> {
  return (await $.fs.read(`${$.plugin.root}/${path}`)).trim()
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
