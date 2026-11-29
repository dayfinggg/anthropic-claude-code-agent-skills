# vesper-sieve

Short working rules for Claude Code and tools that stay asleep until they are needed.

The plugin adds `instructions/rules.md` to the end of the Claude Code system prompt and keeps Claude Code's own sections, including the one that the `language` setting adds. A note of about 100 words on skills, sources and the final answer, `instructions/turn.md`, goes with each message that starts a turn. A reminder of about 65 words on skills, language and the final answer, `instructions/tool.md`, follows each tool result of the main conversation once the context holds `tool_reminder_min_tokens` tokens. Both repeat a few rules from the system prompt, because [Li et al.](https://arxiv.org/abs/2402.10962) measured that instructions drift within eight rounds as attention to the system prompt decays, and [issue 92257](https://github.com/anthropics/claude-code/issues/92257) reports that repeating a few rules before each turn keeps them in force in Claude Code. The plugin keeps rarely used tools out of the tool list until the model loads them, removes the lines of tool descriptions that conflict with its rules, and brings seventeen skills that load when their kind of work comes up. A subagent starts with the working rules for tasks, facts, code and skills, since Claude Code gives it a system prompt of its own.

## Install

```
claude plugin install vesper-sieve --marketplace dayfinggg/anthropic-claude-code-agent-skills
```

## Options

`deferred_tools` and `loaded_tools` choose which tools sleep and which are always loaded. `excluded_tool_lines` lists phrases, and a line of a tool description that holds one of them is left out. By default these are the WebSearch line asking for a separate "Sources:" list and the Bash line asking for a new branch before a commit on the default branch. `excluded_sections` and `excluded_reminders` name Claude Code prompt sections and reminders the plugin leaves out. A section entry is an id, or `id@model` to leave the section out only for models whose id holds that text, because one id can carry different text on different models. By default it leaves out the sections `act_dont_rederive`, which repeats the rules on acting and recommending, and `heron_brook` on Haiku, which asks for a list of choices that lets the user redirect the work. Of the reminders it leaves out `total_tokens_reminder`, `silent_turn_reminder`, the reminder that asks for a progress note after a stretch without text, and `auto_mode`, the note of the permission mode that in bypass mode suggests editing files with sed and heredocs. The skill listing keeps the descriptions of the plugin's own skills and of the skills named in `described_skills`, and lists every other skill, such as the ones bundled with Claude Code or synced from claude.ai, by name only. Such a skill still runs when the model calls it by name.

## Limits

Where Claude Code loads its [built-in guard](https://code.claude.com/docs/en/plugins/mods/admin#know-which-hooks-of-a-users-mod-dont-run), on a machine with managed settings or in a session signed in to a Team or Enterprise plan, it skips the plugin's `prompt.compose` and `prompt.attachment` hooks, so the rules and the reminder exclusion do not apply there. A change to the rules reaches new sessions only, because a running session keeps the system prompt it started with.
