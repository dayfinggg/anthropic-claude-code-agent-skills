import type { EngineInterface, PluginOptions, PromptComposeSection, Register } from 'claude-code'

const WORK = 'instructions/work.md'
const WRITING = 'instructions/writing.md'
const AGENT = 'instructions/agent.md'
const LANGUAGE = 'instructions/language.md'
const LANGUAGE_PLACEHOLDER = '{language}'
const LANGUAGE_FALLBACK = "the language of the user's messages"
const LANGUAGE_TOOLS: ReadonlySet<string> = new Set(['Agent', 'Task', 'SendMessage', 'TaskOutput'])
const ENGINE = 'engine'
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

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)

    if (e.traits.includes(BARE)) return composed

    const kept = composed.sections.filter(section => !isExcluded(section.id, e.model, excludedSections))
    const rules = `${await readOwn($, WORK)}\n\n${await readOwn($, WRITING)}`

    return { sections: [...kept, section($, 'rules', rules)] }
  })

  on('tool.describe', async ($, e, next) => {
    const described = await next(e)
    const isBuiltIn = e.provider.plugin === ENGINE
    const description = isBuiltIn ? withoutLines(described.description, excludedToolLines) : described.description

    if (deferredTools.has(e.tool)) return { ...described, description, isDeferred: true }
    if (loadedTools.has(e.tool)) return { ...described, description, isDeferred: false }

    return { ...described, description }
  })

  on('tool.call', async ($, e, next) => {
    const called = await next(e)

    if (e.agentId !== undefined || called.deny !== undefined || !LANGUAGE_TOOLS.has(e.tool)) return called

    return { ...called, context: [...(called.context ?? []), await languageSentence($)] }
  })

  on('classic.SubagentStart', async ($, e, next) => {
    const started = await next(e)

    if (excludedAgents.has(e.agent_type)) return started

    const rules = `${await readOwn($, AGENT)}\n\n${await readOwn($, WORK)}`

    return { ...started, additionalContext: [...(started.additionalContext ?? []), rules] }
  })

  on('prompt.attachment', ($, e, next) => {
    if (e.origin.kind === ENGINE && excludedReminders.has(e.type)) return { text: null }
    if (e.type !== SKILL_LISTING) return next(e)

    const isDescribed = (skill: string): boolean => skill.startsWith(`${$.plugin.name}:`) || describedSkills.has(skill)

    return next({ ...e, text: withOtherSkillsByName(e.text, isDescribed) })
  })
}

async function languageSentence($: EngineInterface): Promise<string> {
  const language = await $.settings.read({ key: 'language' })
  const name = typeof language === 'string' && language.trim() !== '' ? language.trim() : LANGUAGE_FALLBACK

  return (await readOwn($, LANGUAGE)).replace(LANGUAGE_PLACEHOLDER, name)
}

async function readOwn($: EngineInterface, path: string): Promise<string> {
  return (await $.fs.read(`${$.plugin.root}/${path}`)).trim()
}

function isExcluded(id: string, model: string, entries: ReadonlySet<string>): boolean {
  return [...entries].some(entry => {
    const [entryId, modelPart] = entry.split('@')

    return entryId === id && (modelPart === undefined || modelPart === '' || model.includes(modelPart))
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

function section($: EngineInterface, name: string, text: string): PromptComposeSection {
  return { id: `${$.plugin.name}:${name}`, scope: 'session', text }
}

function namesIn(value: PluginOptions[string] | undefined): ReadonlySet<string> {
  return new Set(typeof value === 'object' ? value : [])
}
