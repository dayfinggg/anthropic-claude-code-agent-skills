# vesper-sieve

A Claude Code plugin with working rules for tasks, facts, code and answers, and seventeen skills for the steps of coding work. The rules sit in the system prompt of every session that is not bare, so they stay in force after a compaction, and subagents receive the working rules without the writing rules.

The plugin also leaves out configured Claude Code prompt sections, reminders and lines of built-in tool descriptions, lists skills from other sources by name only, keeps configured tools deferred or loaded, and adds one sentence about the reply language after a subagent's result. It blocks no tool call and rewrites no reply.

## Install

Add the repository that holds this file as a marketplace, then install the plugin from it.

```
claude plugin install vesper-sieve --marketplace <owner>/<repository>
```

## Check

```
claude plugin validate .
claude plugin test .
```
