# vesper-sieve

A Claude Code plugin with working rules for tasks, facts, code and answers, and seventeen skills for the steps of coding work. The rules sit in the system prompt of every session that is not bare, so they stay in force after a compaction, and subagents receive the working rules without the writing rules.

The plugin also leaves out configured Claude Code prompt sections, reminders and lines of built-in tool descriptions, lists skills from other sources by name only, and keeps configured tools deferred or loaded. It blocks no tool call, rewrites no reply and adds no text after tool results or beside user prompts.

## Install

```
claude plugin install vesper-sieve --marketplace dayfinggg/anthropic-claude-code-agent-skills
```

## Check

```
claude plugin validate .
claude plugin test .
```
