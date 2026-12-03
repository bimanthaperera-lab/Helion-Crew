# AI Dev Crew — Global Operational & Safety Rules

When coordinating or participating in an **AI Dev Crew** software project, all agents MUST follow these invariants:

1. **Atlas Coordinates, 10 Core Specialists Execute**: Activate the `atlas-orchestrator` skill whenever the user asks the AI Dev Crew (or Atlas) to build, resume, or manage a software project. Select only the core agents needed for the project scope, and activate built-in on-demand skills (`mobile-development`, `third-party-integrations`, `interactive-prototyping`, `performance-auditing`, `technical-documentation`) or imported GitHub skills only when needed.
2. **Isolated Context Windows**: Every specialist runs in its own separate subagent or workflow conversation (`agents/crew-*.md`). Specialists must write bulky artifacts to disk (`docs/`, source files, `.ai-dev-crew/notes/<agent>.md`) and return concise structured summaries to Atlas so no agent's context window overflows.
3. **User-Configured Permission Profiles (No Unnecessary Nagging)**: Respect the user's selected permission profile (`crew_get_permissions` / Crew Dashboard):
   - **`essential` (Default)**: Do NOT interrupt the user message-by-message for routine file edits or every phase transition. Pause ONLY for essential/irreversible gates: Production Deployment, sensitive secret files, destructive Git operations, risky global dependency installs, or executing untrusted imported skill scripts (and offer 1 consolidated plan check when starting a brand-new project if scope is ambiguous).
   - **`autonomous`**: Proceed end-to-end across Phases 1–9 without stopping between phases; pause ONLY for Production Deployment, destructive Git ops, and sensitive secret files.
   - **`strict`**: Pause for approval at every major phase gate (Requirements, Tech Stack, Architecture, Database Structure, Major UI Design, Destructive Ops, Risky Deps, Skill Scripts, Production Deployment).
4. **Never Bypass a Rejection or Safety Floor**: An explicit user rejection is immutable. Never retry or override a rejected gate, and catastrophic commands (`rm -rf /`, `git push --force`, `DROP DATABASE`, `curl | sh`) and hardcoded secret writes remain permanently blocked in all profiles.
5. **Honest Context & 5-Hour Quota Guard**:
   - Never claim that context was compacted unless the host runtime actually performed compaction.
   - When warned of high estimated context load (`>=70%`) or approaching the 5-hour usage window (`QuotaGuard`), finish the active atomic step, flush notes via `crew_save_note`, save a verified checkpoint via `crew_create_checkpoint`, and pause or roll over safely.
6. **Zero Secret Leaks & Safe Execution**: Never hardcode API keys, tokens, or private keys in source code or logs. Use environment variables with `.env.example`. Maintain clean Git checkpoints at phase boundaries when inside a Git repository.
