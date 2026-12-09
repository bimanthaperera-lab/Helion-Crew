<div align="center">

<img src="assets/logo.svg" alt="Helion Crew Logo" width="136" />

# Helion Crew

**A Token-Lean, 10-Agent AI Software Development Crew Plugin for Google Antigravity**

[![Version](https://img.shields.io/badge/version-2.5.4-087BFF?style=for-the-badge)](https://github.com/bimanthaperera-lab/Helion-Crew/blob/main/plugin.json)
[![CI](https://img.shields.io/github/actions/workflow/status/bimanthaperera-lab/Helion-Crew/ci.yml?branch=main&label=CI&style=for-the-badge)](https://github.com/bimanthaperera-lab/Helion-Crew/actions/workflows/ci.yml)
[![Platform](https://img.shields.io/badge/Google_Antigravity-Plugin-00D9FF?style=for-the-badge&logo=google&logoColor=white)](https://antigravity.google/docs/plugins)
[![License: MIT](https://img.shields.io/github/license/bimanthaperera-lab/Helion-Crew?style=for-the-badge&color=10B981)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/bimanthaperera-lab/Helion-Crew?style=for-the-badge&color=F59E0B)](https://github.com/bimanthaperera-lab/Helion-Crew/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/bimanthaperera-lab/Helion-Crew?style=for-the-badge&color=8B5CF6)](https://github.com/bimanthaperera-lab/Helion-Crew/network/members)
[![Last Commit](https://img.shields.io/github/last-commit/bimanthaperera-lab/Helion-Crew?style=for-the-badge&color=6366F1)](https://github.com/bimanthaperera-lab/Helion-Crew/commits/main)

![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-MCP_App-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-SingleFile-646CFF?style=flat-square&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![MCP Tools](https://img.shields.io/badge/MCP_Tools-64_Verified-087BFF?style=flat-square)
![Core Agents](https://img.shields.io/badge/Core_Agents-10_Isolated-8B5CF6?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-46%2F46_Passing-10B981?style=flat-square)

<p>
  <a href="#-screenshots">Screenshots</a> •
  <a href="#-architecture-overview">Architecture</a> •
  <a href="#-10-core-specialist-agents">Agents</a> •
  <a href="#-key-features">Features</a> •
  <a href="#-installation">Installation</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-contributors">Contributors</a>
</p>

</div>

---

**Helion Crew** *(formerly AI Dev Crew)* turns **Google Antigravity** into a structured, multi-agent software engineering team coordinated by **Atlas (Project Manager)**. Drop any software idea into a workspace and Atlas dynamically activates only the specialists your project needs — orchestrating parallel & sequential execution across a **9-phase development lifecycle**, optimizing token usage with **Per-Task Nov 2026 Model Routing**, enforcing **strict approval gates**, and protecting your progress with a **5-Hour Rolling Quota Safe-Stop Guard**.

> [!TIP]
> **One-Command Zero-Build Install:**
> ```bash
> agy plugin install https://github.com/bimanthaperera-lab/Helion-Crew
> ```

---

## ✨ Why Helion Crew?

| Capability | What It Solves |
| :--- | :--- |
| **10 Isolated Specialist Agents** | Keeps each specialist's context window clean and focused — with **Phase 3 Contract Locking**, strict **Test-First True-Red TDD (`crew-tester`)**, and **Security & Adversarial Code Reviewer (`crew-security`)** enforcing high-signal `PASS`/`REJECT` phase gating via `crew_record_review`. |
| **Adaptive Workflow Tiers** | Automatically sizes each project (`micro` 2-stage, `small` 3-stage, `standard` 6-stage, or `enterprise` 9-stage) so small scripts and landing pages skip heavy 9-phase ceremony (~55–85% fewer tokens) with mid-project tier upgrades via Dashboard or `crew_set_workflow_profile`. |
| **Token Optimizer & Nov 2026 Model Routing** | Cuts per-turn overhead up to ~55% via non-destructive skill slimming (`<=3 KB`), stack auto-pruning, compact MCP replies, and adaptive **Gemini 4 Hydrogen** / **Neon / Carbon / Claude 5.5** routing. |
| **Essentials-First MCP App Dashboard** | Single-file React UI embedded natively in Antigravity's Side Pane & Left Sidebar with a **`+ New Project` Fresh-Conversation Launcher**, **4 switchable themes**, **Selected-Project Live Usage & Context Compaction**, **Skills Manager**, and a dedicated **Settings (`⚙️`)** page. |
| **GitHub Skill Manager & Security Scanner** | Safely imports & adapts open-source skills (including Claude Code `SKILL.md` repos) with automated RCE, secret-leak, and obfuscation scanning. |
| **Safety Floor & 5-Hour Quota Watchdog** | Hard-blocks destructive commands & secret leaks across all profiles, honors immutable user rejections, and auto-checkpoints before hitting Antigravity's 5-hour rolling quota limit. |

---

## 📸 Screenshots

### Dashboard Overview & 9-Phase Development Lifecycle
![Helion Crew Dashboard Overview — KPIs, Context Health, 5h Quota Guard & 9-Phase Lifecycle](docs/screenshots/01-dashboard-overview.jpg)

### 10 Core Specialist Agents Roster
![Helion Crew 10 Core Specialist Agents Roster](docs/screenshots/02-core-agents-roster.jpg)

### Project-Wise Agent Usage & Cross-Project Matrix
![Helion Crew Project-Wise Agent Usage Breakdown](docs/screenshots/03-project-usage.jpg)

### Central Skills Manager (GitHub Import, Slimmer & Security Scanner)
![Helion Crew Central Skills Manager](docs/screenshots/04-skills-manager.jpg)

### Activity Log & Custom Specialist Agent Builder

| Live Activity & Audit Log | Create Custom Specialist Agent |
| :---: | :---: |
| ![Helion Crew Live Activity and Audit Log](docs/screenshots/05-activity-log.jpg) | ![Helion Crew Create Custom Specialist Agent](docs/screenshots/10-create-custom-agent.jpg) |

### Dedicated Settings Page (`⚙️`)

| Appearance & 4 Switchable Themes | Token Optimizer & Nov 2026 Model Routing |
| :---: | :---: |
| ![Helion Crew Settings — Appearance and Themes](docs/screenshots/06-settings-appearance.jpg) | ![Helion Crew Settings — Token Optimizer and Model Routing](docs/screenshots/07-settings-token-optimizer.jpg) |

| Safety & Permission Gates | Context Rollover & 5-Hour Quota Guard |
| :---: | :---: |
| ![Helion Crew Settings — Safety and Permission Profiles](docs/screenshots/08-settings-permissions.jpg) | ![Helion Crew Settings — Context Rollover and 5-Hour Quota Guard](docs/screenshots/09-settings-context-quota.png) |

---

## 🏗️ Architecture Overview

```mermaid
flowchart TD
    User["User (Project Idea & Approvals)"] <--> Atlas["Atlas — Project Manager (atlas-orchestrator Skill)"]
    Atlas -->|"invoke_subagent / send_message / run_workflow"| Agents["10 Core Specialist Agents (Isolated Context Windows)"]
    Atlas <-->|"MCP Stdio"| Server["TypeScript Orchestrator MCP Server (61 Tools)"]
    Agents <-->|"Tasks, Inbox, Notes, Skills"| Server

    subgraph CoreEngine["Core Engine (packages/mcp-server)"]
        DAG["DAG Task Scheduler & Auto-Retry/Reassignment"]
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

## 🤖 10 Core Specialist Agents

Every specialist runs in its **own isolated Antigravity subagent context window** (`agents/crew-*.md`) with explicit least-privilege native tool grants:

| # | Agent ID | Specialist | Core Responsibilities |
| :-: | :--- | :--- | :--- |
| 1 | `crew-atlas` | **Atlas** — Project Manager | Phases 1–9 orchestration, dynamic team selection, strict Test-First TDD dispatch, `crew-security` `REJECT`-to-owner routing, approval risk briefs, persistent memory/ADRs, and verified checkpoints. |
| 2 | `crew-sherlock` | **Sherlock** — Requirements Analyst | Business analysis, market/domain research, MVP scoping, SRS (`docs/01-idea-brief.md`, `docs/02-requirements.md`), user stories, and testable acceptance criteria. |
| 3 | `crew-architect` | **Architect** — System Architect | Tech stack selection, feasibility research, modular architecture, **Phase 3 Locked File-Path/Export/API Contract Table**, Mermaid diagrams, conflict resolution, and Test-First/review-gated DAG task planning. |
| 4 | `crew-pixel` | **Pixel** — UI/UX & Prototype Designer | User flows, wireframes, WCAG AA accessibility, design tokens, dark/light themes, and clickable interactive prototypes. |
| 5 | `crew-data` | **Data** — Database Engineer | Relational/document schemas, Mermaid ERDs, constraints, indexes, reversible migrations, seeds, repositories, and query tuning. |
| 6 | `crew-api` | **API** — Backend Developer | REST/GraphQL/RPC APIs, validation, auth/RBAC, business logic, third-party API/webhook integrations, and backend tests. |
| 7 | `crew-frontend` | **Frontend** — Frontend Developer | Accessible responsive web UI, components, state management, typed API clients, UI tests, and on-demand cross-platform mobile apps. |
| 8 | `crew-tester` | **Tester** — QA & Debugging Engineer | Strict Test-First True-Red unit & integration suites from locked Phase 3 contracts before coding, E2E suites, root-cause debugging, surgical fixes with regression tests, and QA sign-off. |
| 9 | `crew-security` | **Security** — Security & Adversarial Code Reviewer | Threat modeling, OWASP/dependency/secret audits, performance reviews, and phase-by-phase adversarial code review (test-tamper check, spec/contract gaps, async/null/race bugs, over-engineering, 3 edge-case break attempts, strict `PASS`/`REJECT` via `crew_record_review`). |
| 10 | `crew-devops` | **DevOps** — DevOps Engineer | Git checkpoint hygiene, `.env.example` configs, Docker/Compose, CI/CD pipelines, infrastructure, and approval-gated production deploys. |

### 5 Built-in On-Demand Specialist Skills
Loaded progressively only when relevant (zero permanent context bloat):

| Skill | Purpose |
| :--- | :--- |
| `mobile-development` | React Native / Expo / Flutter mobile architecture, secure storage & offline sync |
| `third-party-integrations` | OAuth, signed webhooks, payment gateways, retries, idempotency & mockable adapters |
| `interactive-prototyping` | Clickable Phase 4 HTML/React prototype sandboxes |
| `performance-auditing` | Bundle size budgets, N+1 query detection, API latency & render profiling |
| `technical-documentation` | Verified READMEs, API references, synchronized Mermaid diagrams & completion reports |

> *Need the original 24-agent v1 roster? All legacy definitions are preserved in [archive/agents-v1-24/](archive/agents-v1-24/) with restoration steps.*

---

## 🚀 Key Features

### 1. Adaptive Workflow Tiers (Auto-Sized over the 9-Phase Lifecycle)
Instead of forcing every tiny fix or landing page through all 9 phases, Atlas auto-sizes each project at `crew_init_project` (or honors your Settings default / live Dashboard switcher via `crew_set_workflow_profile`):

| Profile | Best For | Active Stages | Skipped Phases | Est. Token Savings |
| :--- | :--- | :--- | :--- | :---: |
| **`micro`** *(Express)* | Bug fixes, small scripts, single-component edits | **2 Stages**: `P6` Build & Test → `P7` Verify & Diff Review | `P1–P5`, `P8–P9` | **~75–85%** |
| **`small`** *(Lean)* | Landing pages, CLI tools, mini APIs, small SPAs | **3 Stages**: `P2` 1-Page `docs/spec.md` → `P6` Build → `P7` QA/Security & README | `P1`, `P3–P5`, `P8–P9` | **~55–70%** |
| **`standard`** *(Balanced)* | Full-stack web apps, SaaS MVPs, mobile/API services | **6 Stages**: `P1+2` → `P3` Arch+DAG → *(P4 UI)* → `P6` → `P7` → `P8+9` | `P5` folded into `P3` | **~30–40%** |
| **`enterprise`** *(Full)* | Multi-service platforms, regulated/high-risk systems | **All 9 Phases**: `P1 → P9` with P3–P8 adversarial gates | None *(except P4 if headless)* | Full Governance |

Upgrading a project mid-flight (e.g., `small` → `standard`) preserves every completed phase and task automatically.

### 2. Interactive MCP App Dashboard & Dedicated Settings Page (`⚙️`)
Bundled into a single self-contained HTML MCP App (`ui://ai-dev-crew/dashboard.html`) available from both Antigravity's **Side Pane (`+` → Helion Crew)** and **Left Sidebar (`Helion Crew`)**:
- **6 Operational Tabs** with pagination across high-volume views: **Crew Roster & Agent Detail Drawer** (per-agent live transcript token & default context window meters + **`Reset & Compact`** / **`Checkpoint for /compact`** with `>=50%` smart highlight), **Project Usage** (strictly scoped to the active selected project's specialists & token footprint), **Approvals Queue**, **Skills Manager**, **Activity & Audit Log**, and **Memory & Checkpoints**.
- **Floating Essential-Only Push Notifications**: Unobtrusive live alerts for critical actions without cluttering the workspace.
- **4 Switchable Color Themes** *(persisted across sessions)*:
  - **Helion Midnight** *(Default — `#080D1B` / `#101A30` / `#087BFF` / `#00D9FF` / `#8B5CF6`)*
  - **Helion Daylight** *(Crisp studio light theme)*
  - **Graphite Slate** *(Cool dark neutral slate)*
  - **Antigravity Host** *(Inherits your active Antigravity IDE theme automatically)*

### 3. Token Optimization & Nov 2026 Per-Task Model Routing
- **Efficiency Presets** (`crew_set_token_settings` / Settings Page): **`balanced`** *(Default)*, **`economy`** *(max savings + Fast-Track phase merging)*, and **`max_quality`** *(disables compression & routing)*.
- **Per-Task Model Routing**:
  - **`task_adaptive`** *(Default)*: Scores every task (`trivial`, `standard`, `complex`, `critical`) — offloads routine scaffolding/docs/tests to **Gemini 4 Hydrogen** while keeping complex architecture, debugging, and security on your selected **Gemini 4 Neon / Carbon / Claude 5.5** model.
  - **`user_selected`**: Locks 100% of subagents to your exact selected Antigravity model (`inherit`).
- **Non-Destructive Skill Slimming & Stack Auto-Pruning**: `crew_skill_slim` distills large imported `SKILL.md` guides to `<= 3 KB` (preserving untouched originals in `references/full-guide.md`) and `crew_sync_project_skills` mutes stack-irrelevant skills per project type.
- **Compact MCP Replies & Hook Deduplication**: Model-facing MCP tool responses stay compact while the Dashboard receives rich structured snapshots, and `PreInvocation` context alerts fire once per severity threshold.

### 4. GitHub Skill Import & Security Scanner
- Imports open-source skills (including **Claude Code `SKILL.md`** repos) while keeping untouched originals in `${PLUGIN_DATA}/skills-registry/originals/` and building an Antigravity compatibility layer in `adapted/`.
- Never blindly copies Claude hooks/configs (`hooks.json`, `settings.json`, `.claude-plugin/`).
- Scans scripts & dependency manifests for RCE, secret leaks, obfuscation, exfiltration, and npm install hooks; blocks incompatible/critical-risk skills from enabling and gates script execution behind explicit user approval (`skill_script_execution`).

### 5. Safety Floor, Permission Profiles & 5-Hour Quota Watchdog
Configure governance anytime in **Settings (`⚙️`) → Safety & Permission Gates** (or via `crew_set_permissions`):

| Profile | Behavior |
| :--- | :--- |
| **`essential`** *(Default)* | Zero nagging on normal edits or routine phases — prompts only for production deploys, sensitive `.env`/`.key` files, destructive Git ops, risky global installs, and imported skill scripts. |
| **`autonomous`** | Smooth end-to-end execution across Phases 1–9 — pauses only for production deploys, destructive Git ops, and sensitive files. |
| **`strict`** | Explicit approval checkpoints across every phase gate and existing file overwrite. |

> [!IMPORTANT]
> **Permanent Safety Floor (All Profiles):** Catastrophic shell commands (`rm -rf /`, `git push --force`, `DROP DATABASE`, `curl | sh`) and hardcoded secret writes (AWS, GitHub, OpenAI, Stripe, GCP, private keys) are **permanently blocked (`deny`)** by lifecycle hooks regardless of profile. When approaching the configurable 5-hour quota stop buffer (default `280m / 300m`) or HTTP 429 signals, `QuotaGuard` blocks new subagents, saves a verified checkpoint with the safe resume timestamp, and halts cleanly.

---

## 📦 Installation

### Prerequisites
- **Google Antigravity** (Desktop App, IDE, or CLI)
- **Node.js 20+** *(verified on Node.js 22 & 24)* and **npm**
- **Python 3.8+** *(optional, for `run_workflow` parallel scripts)*

### Option A: One-Command Install via Antigravity CLI *(Recommended)*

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

### Optional: Pre-Import Curated Open-Source Engineering Skills
Pre-import 19 MIT / Apache-2.0 skills from [`obra/superpowers`](https://github.com/obra/superpowers), [`affaan-m/everything-claude-code`](https://github.com/affaan-m/everything-claude-code), [`anthropics/skills`](https://github.com/anthropics/skills), and [`nextlevelbuilder/ui-ux-pro-max-skill`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill):

```bash
npm run import:skills
```

*(Set `GITHUB_TOKEN` if you encounter GitHub's unauthenticated API rate limit, or import individual skills directly from **Dashboard → Skills Manager**.)*

---

## ⚡ Quick Start

1. Open a **New Conversation** in Google Antigravity inside any project workspace.
2. Share your software idea with Atlas:
   ```text
   Start a new project with Atlas and the Helion Crew: build a SaaS invoice tracker for freelancers.
   ```
3. Open **Helion Crew** from the side pane **`+`** menu or left sidebar icon to monitor live progress, inspect **Project Usage**, resolve approvals, manage skills, and click **`⚙️` Settings** to customize themes, token optimization, model routing, and quota guards.

---

## 📁 Repository Structure

```text
├── plugin.json, mcp_config.json, hooks.json, assets/, agents/, skills/, rules/, dist/
│                            # Self-contained root Marketplace & zero-build GitHub bundle
├── packages/
│   ├── shared/              # Shared TypeScript types, Zod schemas, 10-agent catalog, Nov 2026 model tiers & safety rules
│   ├── mcp-server/          # Stdio MCP server (64 tools), DAG, approvals, Token Optimizer, Skill Manager/Slimmer & hooks
│   └── dashboard-ui/        # React + TypeScript single-file MCP App Dashboard, Settings Page & 4-theme CSS (Vite)
├── plugin-assets/           # Source plugin manifest, agents, skills, rules, hooks & SVG logo
├── scripts/
│   ├── package-plugin.mjs   # Packages self-contained root Marketplace plugin bundle
│   ├── install-plugin.mjs   # Deploys compiled bundle to ~/.gemini/config/plugins/ai-dev-crew
│   ├── validate-plugin.mjs  # Strict validation of manifest, hooks, rules, 10 agents, 6 skills & dist
│   ├── smoke-test-mcp.mjs   # End-to-end JSON-RPC Stdio MCP server verification (64 tools)
│   ├── import-curated-skills.mjs  # Optional curated GitHub skills importer
│   └── slim-installed-skills.mjs  # Non-destructively slims installed skills to <=3 KB
└── archive/                 # Verbatim v1 24-agent backup & built-in skills backup
```

### Development Scripts

```bash
npm run build                    # Build shared, MCP server, single-file Dashboard UI & root bundle
npm run typecheck                # Strict TypeScript check across all 3 workspaces
npm run test                     # Run all 46 unit & integration tests (5 shared + 41 mcp-server)
npm run validate:plugin          # Validate manifest, hooks, rules, 10 agents, 6 skills & root bundle
node scripts/smoke-test-mcp.mjs  # Verify Stdio MCP server (64 tools) & dashboard HTML resource
npm run install:plugin           # Deploy built bundle to ~/.gemini/config/plugins/ai-dev-crew
```

---

## 📄 License

MIT License — see [LICENSE](LICENSE). Upstream GitHub skills imported via the Skill Manager retain their original licenses and untouched source files in `${PLUGIN_DATA}/skills-registry/originals/`.

---

## 👥 Contributors

Thanks to everyone who has contributed to **Helion Crew**! Pull requests, bug reports, and feature ideas are always welcome.

<a href="https://github.com/bimanthaperera-lab/Helion-Crew/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=bimanthaperera-lab/Helion-Crew" alt="Helion Crew Contributors" />
</a>

Made with [contrib.rocks](https://contrib.rocks).

<div align="center">
  <br />
  <sub>If Helion Crew helps your Antigravity workflow, consider giving it a ⭐ on GitHub!</sub>
</div>
