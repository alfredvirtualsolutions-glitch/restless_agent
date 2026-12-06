# restless-agentx

An [eve](https://eve.dev) agent that works as an executive operations supervisor for a financial-advisor client, and doubles as a coding agent you can reach from GitHub comments or a web chat. It can run code in a sandbox, delegate to other agents, and call external services over MCP.

## What this agent can do

```mermaid
flowchart LR
    subgraph IN["Where you reach it"]
        WEB["Web chat<br/>(Next.js + Vercel sign-in)"]
        GH["GitHub comments<br/>@restless-agentx"]
    end

    subgraph CORE["Agent core"]
        MODEL["Model<br/>gemini-2.5-flash-lite"]
        INSTR["Instructions<br/>VBS executive reporting"]
        SKILLS["Skills<br/>harness-agents · investigate · review"]
    end

    subgraph DO["What it can do"]
        CODE["Code<br/>sandboxed shell, read files,<br/>code__apply_patch"]
        GIT["Git and GitHub<br/>git__gh as the signed-in user"]
        DELEG["Delegate<br/>agent copies · subagents ·<br/>remote agents"]
        MCP["Call MCP servers"]
    end

    subgraph EXT["Connected services"]
        CF["Cloudflare"]
        SB["Supabase"]
        FC["Firecrawl"]
    end

    WEB --> CORE
    GH --> CORE
    CORE --> CODE
    CORE --> GIT
    CORE --> DELEG
    CORE --> MCP
    MCP --> CF
    MCP --> SB
    MCP --> FC
```

| Capability | What it gives you | Where it lives |
| --- | --- | --- |
| **Executive reporting** | Daily VBS report: district coverage, leads, appointments, failed runs, corrective actions. Separates verified results from estimates. | `agent/instructions.md` |
| **Coding** | Investigate, review, and change code in a Vercel Sandbox. Edits go through `code__apply_patch`; `write_file` is disabled. | `agent/extensions/code.ts`, `agent/sandbox.ts` |
| **Git and GitHub** | Clone, branch, and run authenticated `git__gh` commands as the caller. | `agent/extensions/git.ts`, `agent/lib/github.ts` |
| **Delegation** | Split work across parallel agent copies, specialist subagents, or remote eve agents, then verify results. | `agent/skills/harness-agents/` |
| **Cloudflare** | Compute, storage, and AI via the Cloudflare MCP server. | `agent/connections/cloudflare.ts` |
| **Supabase** | Databases, auth, and storage via the Supabase MCP server. | `agent/connections/supabase.ts` |
| **Firecrawl** | Search, scrape, and crawl websites into clean markdown. | `agent/connections/firecrawl.ts` |
| **Web chat** | Signed-in chat UI with session history, plus hands-free voice conversation (mic button: speak, hear the reply, repeat). Listening uses the browser's speech recognition (Chrome, Edge, or Safari); replies are spoken by an AI voice through `app/api/speak/route.ts` (AI Gateway, `elevenlabs/eleven-flash-v2.5` by default, override with `SPEECH_MODEL`), falling back to the browser voice if it fails. |  `app/_components/use-voice-conversation.ts`, `agent/channels/eve.ts` |
| **GitHub channel** | Answers `@restless-agentx` mentions in issues and pull requests. | `agent/channels/github.ts` |

Skills are loaded on demand. `investigate` and `review` come from the code extension. `harness-agents` is this project's own.

## Delegating to other agents

The `harness-agents` skill teaches the agent to split a job, start agents in parallel, track them by `taskId`, and verify what comes back before reporting.

```mermaid
sequenceDiagram
    participant U as You
    participant A as restless-agentx
    participant W1 as Agent A
    participant W2 as Agent B

    U->>A: Large task
    A->>A: Load harness-agents skill, split into independent slices
    par Slice 1
        A->>W1: Self-contained message
    and Slice 2
        A->>W2: Self-contained message
    end
    W1-->>A: Result with taskId
    W2-->>A: Result with taskId
    opt Needs correction
        A->>W1: Follow-up using the same taskId
        W1-->>A: Revised result
    end
    A->>A: Verify against files, counts, sources
    A-->>U: Summary: who ran, what was verified, what is open
```

Which agent to call:

- **`agent`**: a copy of the root agent with the same tools and sandbox. Good for parallel slices of one job.
- **Declared subagents**: specialists under `agent/subagents/`. None are defined yet.
- **Remote agents**: separately deployed eve agents declared with `defineRemoteAgent`. None are defined yet.

## VBS retirement-intelligence pipeline

This is the workflow the instructions ask the agent to supervise and report on. The agent's own connectors cover Cloudflare, Supabase, and Firecrawl. Steps without a matching connector in this repo (for example Sendly and Calendly) are described in the instructions but are not wired up here, so the agent must report their status from evidence rather than assume it.

```mermaid
flowchart TD
    A[District Bible] --> D[Hermes Intelligence Engine]
    B[Higher Education Bible] --> D
    C[Retirement Knowledge Base] --> D
    D --> E[District and signal monitoring]
    E --> F[Lead extraction]
    F --> G[Identity and email validation]
    G --> H[Global deduplication]
    H --> I[Intent qualification]
    I --> J[Client configuration engine]
    J --> K[Fair lead distribution]
    K --> L[Advisor 1]
    K --> M[Advisor 2]
    K --> N[Advisor 3]
    D --> O[Daily creative studio]
    O --> P[Landing page generator]
    P --> Q[Calendly integration]
    Q --> R[Compliance and approval]
    R --> S[Cloudflare deployment]
    S --> T[Campaign tracking]
    K --> U[Approved outreach]
    U --> V[Sendly]
    V --> T
    T --> W[Appointment management]
    W --> X[Client dashboard]
    X --> Y[Performance analysis]
    Y --> D
```

Rules the agent follows: keep client territories separate, keep lead ownership exclusive, isolate data between clients, require approval before outreach or deployment, and never claim a deployment succeeded without verifying it.

## How GitHub access is kept safe

```mermaid
flowchart TD
    C["Comment mentions @restless-agentx"] --> T{"Author is owner,<br/>member or collaborator?"}
    T -- No --> X["Ignored"]
    T -- Yes --> K["Repository checked out with<br/>an App installation token"]
    K --> H["reset-github-egress hook clears the token<br/>before the model runs"]
    H --> R["Agent works from the checkout<br/>and replies in the thread"]
    R --> G["git__gh is blocked on this turn"]
    S["Signed-in web chat user"] --> L["git__gh uses that user's own token<br/>limited to their access"]
```

- Turns started from a GitHub comment cannot run `git__gh`, so content under review cannot borrow the commenter's access.
- If the hook cannot clear the token, the turn is cancelled rather than run with it attached.

## Develop

Requires Node 24 and pnpm.

```bash
pnpm install
pnpm dev:eve      # run the agent locally
pnpm typecheck
pnpm eval         # run evals
pnpm run deploy   # deploy to Vercel
```

| Variable | Purpose |
| --- | --- |
| `GITHUB_BOT_NAME` | GitHub App slug used for mentions. Defaults to `restless-agentx`. |
| `GITHUB_CONNECTOR` | Vercel Connect GitHub connector. Defaults to `github/restless-agentx-github`. |
| `VERCEL_APP_CLIENT_ID`, `VERCEL_APP_CLIENT_SECRET` | Vercel sign-in for the web chat. |
| `BETTER_AUTH_SECRET` | Session secret for the web chat. |

Connections to Cloudflare, Supabase, and Firecrawl are provisioned through Vercel Connect on first use.
