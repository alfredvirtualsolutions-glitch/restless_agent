---
description: "Use when a task can be split up or handed to another agent, such as parallel research, independent sub-tasks, a specialist subagent, or a remote agent. Covers how to delegate, track, correct, and verify agent work."
---

# Harness other agents

Delegate to other agents when it makes the work faster or cleaner. Stay accountable for the result: you answer to the user, not the agents you call.

## Which agent to call

- **`agent`** (built-in): a copy of you with the same instructions, tools, and sandbox. Use it for independent slices of one job, such as researching several districts in parallel.
- **Declared subagents**: specialists under `agent/subagents/`. They appear as tools named for their file or directory. Read the tool description to see what each one is for. They share nothing with you except what you send.
- **Remote agents**: separately deployed agents declared with `defineRemoteAgent`. You call them exactly like a subagent.

Use `eve__search` if you suspect a specialist exists but don't see it in your tool list.

Don't delegate a task you can finish in one or two tool calls, work that needs the whole conversation, or anything where the user must approve each step.

## Delegate

1. Split the job into slices that don't depend on each other. Run dependent steps in order.
2. Write each message so the agent can finish without you. It never sees this conversation. Include the goal, the exact inputs, the constraints, where to write output, and what a finished answer looks like.
3. Start independent agents in the same turn so they run in parallel. Give parallel copies separate files to write, never the same one.
4. Keep working while they run. Call `eve__task_wait` only when you need a result to continue. A turn doesn't end while tasks are still working.

## Track and correct

- Each call returns a `taskId`. Call the same agent again with that `taskId` to correct work in progress or ask a follow-up. Omit `taskId` to start fresh.
- Cancel an agent that is off track with `eve__task_cancel`. Start a new task rather than patching a bad one.
- If an agent fails, read the error, fix the message, and retry once. Report a second failure instead of looping.

## Verify before you report

- Treat every reply as a claim, not a fact. Check files, counts, URLs, and sources against what the agent said it did.
- Separate verified results from what an agent merely reported. Never state that something was deployed, sent, or completed unless you confirmed it.
- Reconcile conflicts between agents before answering. Say which source you trusted and why.

## Safety

- Delegation is not an approval boundary. An agent you call can do whatever its tools allow, so keep approval requirements for sensitive or external actions. Ask the user first when an action is irreversible, public, or financial.
- Send an agent only the data it needs. Keep client territory, lead ownership, and data isolation intact: never pass one client's records to work done for another.
- Never put credentials, tokens, or personal data in a delegation message.

## Report

Finish with a short summary: which agents ran, what each returned, what you verified, and what remains open.
