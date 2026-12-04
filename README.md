<p align="center">
  <img src="assets/logo.svg" alt="Helion Crew Logo" width="140" />
</p>

# Helion Crew — Google Antigravity Plugin (`v2.2.0`)

A reusable, token-lean **AI Software Development Crew** plugin for **Google Antigravity** (formerly *AI Dev Crew*), coordinated by **Atlas (Project Manager)** with **10 Core Specialist Agents**, **5 Built-in On-Demand Specialist Skills**, a **GitHub Skill Import & Non-Destructive Slimming System**, **Per-Task Nov 2026 Model Routing**, an essentials-first **MCP App Monitoring Dashboard** with a dedicated **Settings Page** & **4 Switchable Themes**, strict **User Approval Gates**, **Isolated Per-Agent Context Windows**, and a **5-Hour Rolling Quota Safe-Stop Guard**.

Provide a software project idea in any Antigravity workspace — Atlas selects only the specialists needed, coordinates tasks in parallel and sequence across a 9-phase lifecycle, verifies deliverables, requests approvals at critical checkpoints, and guides the project from idea to deployment and documentation.

---

## Screenshots

### Dashboard Overview & 9-Phase Development Lifecycle
![Helion Crew Dashboard Overview — KPIs, Context Health, 5h Quota Guard & 9-Phase Lifecycle](docs/screenshots/01-dashboard-overview.jpg)

### 10 Core Specialist Agents Roster
![Helion Crew 10 Core Specialist Agents Roster](docs/screenshots/02-core-agents-roster.jpg)

### Project-Wise Agent Usage & Cross-Project Matrix
![Helion Crew Project-Wise Agent Usage Breakdown](docs/screenshots/03-project-usage.jpg)

### Central Skills Manager (GitHub Import, Slimmer & Security Scanner)
![Helion Crew Central Skills Manager](docs/screenshots/04-skills-manager.jpg)

### Activity & Audit Log (Live Delegation, Handoffs & Transitions)
![Helion Crew Live Activity and Audit Log](docs/screenshots/05-activity-log.jpg)

### Create Custom Specialist Agent (Markdown Instructions & Least-Privilege Tools)
![Helion Crew Create Custom Specialist Agent](docs/screenshots/10-create-custom-agent.jpg)

### Settings — Appearance & 4 Switchable Themes
![Helion Crew Settings — Appearance and Themes](docs/screenshots/06-settings-appearance.jpg)

### Settings — Token Optimizer & Nov 2026 Per-Task Model Routing
![Helion Crew Settings — Token Optimizer and Model Routing](docs/screenshots/07-settings-token-optimizer.jpg)

### Settings — Safety & Permission Gates
![Helion Crew Settings — Safety and Permission Profiles](docs/screenshots/08-settings-permissions.jpg)

### Settings — Context Rollover & 5-Hour Quota Safe-Stop Guard
![Helion Crew Settings — Context Rollover and 5-Hour Quota Guard](docs/screenshots/09-settings-context-quota.png)

---

## Architecture Overview

```mermaid
flowchart TD
    User["User (Project Idea & Approvals)"] <--> Atlas["Atlas — Project Manager (atlas-orchestrator Skill)"]
    Atlas -->|"invoke_subagent / send_message / run_workflow"| Agents["10 Core Specialist Agents (Isolated Context Windows)"]
    Atlas <-->|"MCP Stdio"| Server["TypeScript Orchestrator MCP Server"]
    Agents <-->|"Tasks, Inbox, Notes, Skills"| Server

    subgraph CoreEngine["Orchestrator Engine (packages/mcp-server)"]
        DAG["DAG Task Scheduler & Retry/Reassignment"]
        Router["Token Optimizer & Nov 2026 Model Router"]
        Approval["Approval State Machine (Immutable Rejections)"]
        SkillMgr["GitHub Skill Importer, Security Scanner & Slimmer"]
        Memory["Persistent Memory, Context Monitor & Checkpoints"]
        Quota["5-Hour Quota Watchdog & Auto-Safe-Stop"]
    end

    Server --- CoreEngine
    Server <--> Dashboard["Interactive MCP App Dashboard + Settings Page (Side Pane & Global Sidebar)"]
    Hooks["Lifecycle Hooks (hooks.json -> hook-runner.mjs)"] -->|"PreToolUse / PreInvocation / SessionStart / Stop"| CoreEngine
```

---

## 10 Core Specialist Agents

Every specialist runs in its **own isolated Antigravity subagent context window** (`plugin-assets/agents/crew-*.md`) with explicit least-privilege native tool grants:

| # | Agent ID | Name & Role | Core Responsibilities |
| :-: | :--- | :--- | :--- |
| 1 | `crew-atlas` | **Atlas** — Project Manager | Project coordination (Phases 1–9), dynamic team selection, task delegation, approval risk briefs, persistent memory/ADRs, checkpoints, and final docs coordination. |
| 2 | `crew-sherlock` | **Sherlock** — Requirements Analyst | Business analysis, domain/market research, product vision, MVP scoping, SRS (`docs/01-idea-brief.md`, `docs/02-requirements.md`), user stories, and acceptance criteria. |
| 3 | `crew-architect` | **Architect** — System Architect | Tech stack selection, feasibility research, modular architecture, API contracts, Mermaid diagrams, technical conflict resolution, and DAG task planning. |
| 4 | `crew-pixel` | **Pixel** — UI/UX & Prototype Designer | User flows, wireframes, WCAG AA accessibility, visual design systems/tokens, dark/light themes, and interactive clickable prototypes. |
| 5 | `crew-data` | **Data** — Database Engineer | Relational/document schemas, Mermaid ER diagrams, constraints, indexes, reversible migrations, seed data, repositories, and query optimization. |
| 6 | `crew-api` | **API** — Backend Developer | Backend services, REST/GraphQL/RPC APIs, validation, auth/RBAC, business logic, third-party API/webhook integrations, and backend tests. |
| 7 | `crew-frontend` | **Frontend** — Frontend Developer | Responsive accessible web UI, components, state management, typed API clients, frontend tests, and on-demand cross-platform mobile apps. |
| 8 | `crew-tester` | **Tester** — QA & Debugging Engineer | Unit, integration, functional & E2E test suites, deterministic root-cause debugging, surgical bug fixes with regression tests, and QA coordination. |
| 9 | `crew-security` | **Security** — Security Engineer | Threat modeling, OWASP & dependency audits, secret hygiene checks, diff-level code quality reviews, and performance bottleneck reviews. |
| 10 | `crew-devops` | **DevOps** — DevOps Engineer | Git checkpoint hygiene, `.env.example` setup, Docker/Compose, CI/CD workflows, infrastructure configs, and approval-gated production deployments. |

### 5 Built-in On-Demand Specialist Skills
Loaded progressively only when relevant (zero permanent context bloat):
- `mobile-development` — React Native / Expo / Flutter mobile architecture, secure storage & offline sync
- `third-party-integrations` — OAuth, webhooks, payment gateways, retries, idempotency & mockable adapters
- `interactive-prototyping` — Clickable Phase 4 HTML/React prototype sandboxes
- `performance-auditing` — Bundle size, N+1 queries, API latency & render profiling
- `technical-documentation` — Verified READMEs, API docs, synchronized Mermaid diagrams & completion reports

*(Original 24-agent v1 definitions are preserved in [archive/agents-v1-24/](archive/agents-v1-24/) with restoration instructions.)*

---

## Key Features

### 1. 9-Phase Software Development Lifecycle
1. **Idea Analysis** → 2. **Requirements Engineering** *(Approval Gate)* → 3. **System Architecture** *(Tech Stack, Architecture & DB Approval Gates)* → 4. **UI/UX Design** *(Design Approval Gate; auto-skipped for headless/CLI apps)* → 5. **Development Planning** *(DAG Task Breakdown)* → 6. **Implementation** *(Parallel isolated subagents/workflows)* → 7. **Testing & Review** → 8. **Deployment** *(Mandatory Production Approval Gate)* → 9. **Documentation**.

### 2. Interactive Agent Monitoring Dashboard & Dedicated Settings Page (MCP App)
Bundled as a single self-contained HTML MCP App (`ui://ai-dev-crew/dashboard.html`) accessible from both Antigravity's **Side Pane (`+` → Helion Crew)** and **Left Sidebar (`Helion Crew`)**:
- **Essentials-First Main Dashboard**: Minimal header (**Workspace Switcher**, **Refresh**, **Settings `⚙️`**), **Unified Telemetry Strip** (Active Crew, Overall Progress, Pending Approvals, Failed Tasks), live **Context Health** & **5-Hour Quota** meters, **9-Phase Lifecycle Pipeline**, and **6 Operational Tabs** with pagination across all high-volume views:
  - **Crew Roster & Agent Detail Drawer** (live status rails, per-task model badge, progress shimmer, working notes, messages, audit trail, custom agent creation/renaming).
  - **Project-Wise Agent Usage (`By Project` & `Agent × Project Matrix`)** (also queryable in chat via `crew_project_agent_usage`).
  - **Approvals Queue** (active profile bar with shortcut to Settings, pending approval cards with Rationale/Impact/Approve/Reject, and paginated immutable decision history).
  - **Skills Manager** (GitHub import, compatibility & security reports, enable/disable, per-skill slim/restore, project stack sync, and multi-agent assignment).
  - **Activity & Audit Log** and **Memory & Verified Checkpoints**.
- **Dedicated Settings Page (`⚙️`)** with section filter pills (`All Settings`, `Appearance`, `Tokens & Models`, `Permissions`, `Context & Quota`):
  - **4 Switchable Color Themes** (persisted via `localStorage` + `crew_ui_set_theme`): **Helion Midnight** *(Default — `#080D1B` / `#101A30` / `#087BFF` / `#00D9FF` / `#8B5CF6`)*, **Helion Daylight**, **Graphite Slate**, and **Antigravity Host (Auto)**.
  - **Token Optimizer & Model Routing**: Live estimated token footprint strip, one-click `Slim All Skills (<=3 KB)` / `Restore Full Guides` / `Sync Stack Skills` / `Restore Auto-Pruned`, efficiency presets, routing policy selector, granular toggles, and summary word caps (`140` / `180` / `300`).
  - **Safety & Permission Gates**: Profile presets (`essential`, `autonomous`, `strict`) + 7 per-category approval checkboxes.
  - **Context Rollover & 5-Hour Quota Guard**: Rollover mode toggle (`Pause + /compact` vs `Auto New Chat`), customizable `Soft Warning` / `Hard Auto-Stop` minute thresholds, and `Sync / Reset 5h Window`.

### 3. Token Optimization & Nov 2026 Per-Task Model Routing
Designed to dramatically reduce per-turn token overhead and stretch Antigravity's 5-hour usage window without sacrificing code quality:
- **Efficiency Presets** (`crew_set_token_settings` / Settings Page): **`balanced` *(Default)***, **`economy`** (maximum token savings + Fast-Track phase merging), and **`max_quality`** (disables compression & routing).
- **Per-Task Model Routing (Nov 2026 Antigravity Lineup)**:
  - **`task_adaptive` *(Default)***: Scores each task (`trivial`, `standard`, `complex`, `critical`) and offloads routine scaffolding/docs/tests to **Gemini 4 Hydrogen** while keeping complex architecture, debugging, and security reviews on your selected **Gemini 4 Neon / Gemini 4 Carbon / Claude Sonnet or Opus 5.5** model.
  - **`user_selected`**: Locks 100% of subagents and tasks to your chosen Antigravity model (`inherit`) with zero automatic switching.
- **Non-Destructive Skill Slimming & Stack Auto-Pruning**:
  - `crew_skill_slim` distills large imported `SKILL.md` files to `<= 3 KB` quick-reference sheets while preserving the complete original guide in `references/full-guide.md` (reversible anytime).
  - `crew_sync_project_skills` automatically mutes imported skills unrelated to the active project type (e.g., muting DB/backend skills on frontend-only apps) and restores them on demand.
- **Compact MCP Replies & Hook Deduplication**: Model-facing MCP tool outputs stay concise by default (while Dashboard UI receives full structured snapshots), and `PreInvocation` context warnings fire once per severity level per conversation.

### 4. GitHub Skill Import & Management System
Import reusable skills (including **Claude Code `SKILL.md`** repositories) safely into Antigravity:
- Preserves untouched originals in `${PLUGIN_DATA}/skills-registry/originals/` and builds an **Antigravity Compatibility Layer** in `adapted/`.
- Never silently drops unsupported Claude frontmatter/tools/placeholders and **never blindly copies Claude hooks/configs** (`hooks.json`, `settings.json`, `.claude-plugin/`).
- Scans all imported scripts and dependency manifests for RCE, secret leaks, obfuscation, exfiltration, and npm install hooks.
- Categorizes every skill into **Compatible**, **Partially Compatible**, or **Incompatible** (blocking incompatible/critical-risk skills from enabling), detects duplicates by ID and SHA-256 content hash, and requires explicit user approval (`skill_script_execution`) before running any imported script.

### 5. Context Isolation, Rollover & 5-Hour Quota Watchdog (`QuotaGuard`)
- Every specialist executes in an isolated subagent context window with working notes persisted in `<workspace>/.ai-dev-crew/notes/`.
- Tracks estimated context load from transcript size and step counts (never falsely claiming native compaction), saves verified checkpoints (`.ai-dev-crew/handoff-brief.md`), and supports both **Safe Pause + `/compact` Prompt** (default) and **Auto New Conversation Rollover**.
- **5-Hour Quota Safe-Stop**: Tracks a persistent rolling 5-hour usage window + real-time rate-limit / `MAX_TOKEN_BUDGET_EXCEEDED` / HTTP 429 hook signals. When approaching the configurable stop buffer (default `4h 40m`), hooks block new subagents, save a verified checkpoint with the safe resume timestamp, and halt cleanly.

### 6. User-Selectable Permission Profiles & Safety Hooks (`hooks.json`)
Avoid repetitive message-by-message permission prompts by choosing your preferred profile in **Settings (`⚙️`) → Safety & Permission Gates** (or via `crew_set_permissions`):
- **`essential` *(Default)***: Zero nagging on normal file overwrites or routine phase transitions — prompts **only** for critical actions (production deploys, sensitive `.env`/`.key` files, destructive Git ops, risky global installs, imported skill scripts).
- **`autonomous`**: Smooth end-to-end execution across Phases 1–9 — prompts **only** on production deployment, destructive Git ops, and sensitive files.
- **`strict`**: Full checkpoint governance across every phase gate and file overwrite.
- **Permanent Safety Floor (All Profiles)**: Hard-blocks (`deny`) catastrophic commands (`rm -rf /`, `git push --force`, `DROP DATABASE`, `curl | sh`) and hardcoded secret writes (AWS, GitHub, OpenAI, Stripe, GCP, private keys).
- Auto-injects the latest verified checkpoint at `SessionStart` when resuming a project.

---

## Installation

### Prerequisites
- **Google Antigravity** (Desktop App, IDE, or CLI)
- **Node.js 20+** (verified on Node.js 24) and **npm**
- **Python 3.8+** (optional, for `run_workflow` parallel scripts)

### Option A: One-Command Install via Antigravity CLI (Recommended)

```bash
agy plugin install https://github.com/bimanthaperera-lab/Helion-Crew
```

### Option B: Build & Install from Source

```bash
git clone https://github.com/bimanthaperera-lab/Helion-Crew.git
cd Helion-Crew

npm install
npm run build
npm run test
npm run validate:plugin
npm run install:plugin
```

This installs the self-contained plugin into `~/.gemini/config/plugins/ai-dev-crew/`, where Antigravity discovers and enables it automatically across all workspaces.

### Optional: Import Curated High-Star GitHub Skills
You can also pre-import and assign the curated set of 19 open-source (MIT / Apache-2.0) engineering skills from [`obra/superpowers`](https://github.com/obra/superpowers), [`affaan-m/everything-claude-code`](https://github.com/affaan-m/everything-claude-code), [`anthropics/skills`](https://github.com/anthropics/skills), and [`nextlevelbuilder/ui-ux-pro-max-skill`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill):

```bash
npm run import:skills
```

*(Set `GITHUB_TOKEN` in your environment if you hit GitHub's unauthenticated API rate limit, or import individual skills directly inside the **Crew Dashboard → Skills Manager** tab.)*

---

## Quick Start

1. Open a **New Conversation** in Google Antigravity (inside any project workspace).
2. Give Atlas your software idea:
   ```text
   Start a new project with Atlas and the AI Dev Crew: build a SaaS invoice tracker for freelancers.
   ```
3. Open **Helion Crew Dashboard** from the side pane **`+`** menu or left sidebar **Helion Crew** icon to monitor agents, resolve approval checkpoints, manage skills, and click the **`⚙️` Settings** button to customize themes, token optimization, model routing, permission gates, and 5-hour quota thresholds.

---

## Repository Structure

```text
├── packages/
│   ├── shared/              # Shared TypeScript types, Zod schemas, 10-agent catalog, Nov 2026 model tiers & safety rules
│   ├── mcp-server/          # Stdio MCP orchestrator server (56 tools), DAG, approvals, Skill Manager/Slimmer & hook runner
│   └── dashboard-ui/        # React + TypeScript single-file MCP App Dashboard, Settings Page & 4-theme CSS (Vite)
├── plugin-assets/
│   ├── plugin.json          # Antigravity plugin manifest (v2.2.0)
│   ├── mcp_config.json      # Stdio MCP server declaration (${PLUGIN_ROOT}, ${PLUGIN_DATA})
│   ├── hooks.json           # Lifecycle safety, audit, context & 5h quota hooks
│   ├── rules/AGENTS.md      # Token-lean always-on crew guardrails
│   ├── agents/crew-*.md     # 10 core specialist agent definitions
│   └── skills/              # atlas-orchestrator + 5 built-in on-demand specialist skills
├── scripts/
│   ├── package-plugin.mjs   # Packages self-contained root Marketplace plugin bundle
│   ├── install-plugin.mjs   # Deploys compiled plugin to ~/.gemini/config/plugins/ai-dev-crew
│   ├── validate-plugin.mjs  # Validates manifest, hooks, rules, 10 agents & 6 built-in skills
│   ├── smoke-test-mcp.mjs   # End-to-end JSON-RPC Stdio MCP server verification (56 tools)
│   ├── import-curated-skills.mjs  # Optional curated GitHub skills importer
│   └── slim-installed-skills.mjs  # Non-destructively slims installed imported skills to <=3 KB
└── archive/                 # Verbatim v1 24-agent backup & built-in skills backup
```

## Development Scripts

```bash
npm run build            # Build shared, MCP server + hook runner, single-file Dashboard UI & root bundle
npm run typecheck        # Strict TypeScript check across all 3 workspaces
npm run test             # Run all 26 unit & integration tests (4 shared + 22 mcp-server)
npm run validate:plugin  # Validate Antigravity plugin manifest, hooks, rules, 10 agents & 6 skills
node scripts/smoke-test-mcp.mjs  # Verify Stdio MCP server (56 tools) & dashboard HTML resource
npm run install:plugin   # Deploy built bundle to ~/.gemini/config/plugins/ai-dev-crew
```

## License

MIT License — see [LICENSE](LICENSE). Upstream GitHub skills imported via the Skill Manager retain their original licenses and untouched source files in `${PLUGIN_DATA}/skills-registry/originals/`.

---

## Contributors

Thanks to everyone who has contributed to **Helion Crew**!

<a href="https://github.com/bimanthaperera-lab/Helion-Crew/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=bimanthaperera-lab/Helion-Crew" alt="Helion Crew Contributors" />
</a>

Made with [contrib.rocks](https://contrib.rocks).
