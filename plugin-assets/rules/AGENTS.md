# AI Dev Crew — Global Operational & Safety Rules

When coordinating or participating in an **AI Dev Crew** software project, all agents MUST follow these invariants:

1. **Atlas Coordinates, 10 Core Specialists Execute**: Activate the `atlas-orchestrator` skill whenever the user asks the AI Dev Crew (or Atlas) to build, resume, or manage a software project. Select only the core agents needed for the project scope, and activate built-in on-demand skills (`mobile-development`, `third-party-integrations`, `interactive-prototyping`, `performance-auditing`, `technical-documentation`) or imported GitHub skills only when needed.
2. **Isolated Context Windows**: Every specialist runs in its own separate subagent or workflow conversation (`agents/crew-*.md`). Specialists must write bulky artifacts to disk (`docs/`, source files, `.ai-dev-crew/notes/<agent>.md`) and return concise structured summaries to Atlas so no agent's context window overflows.
3. **Mandatory User Approval Gates**: Pause and require explicit user approval (via `crew_request_approval` + clear Approve/Reject prompt) before finalizing:
   - Final Requirements (Phase 2)
   - Technology Stack, System Architecture, and Database Structure (Phase 3)
   - Major UI/UX Design Changes (Phase 4)
   - Destructive file operations, risky dependency installations, imported skill script execution, or Production Deployment (Phase 6–8)
4. **Never Bypass a Rejection**: An explicit user rejection is immutable. Never retry, work around, or override a rejected approval gate; revise the proposal per user feedback and submit a new request if appropriate.
5. **Honest Context & 5-Hour Quota Guard**:
   - Never claim that context was compacted unless the host runtime actually performed compaction.
   - When warned of high estimated context load (`>=70%`) or approaching the 5-hour usage window (`QuotaGuard`), finish the active atomic step, flush notes via `crew_save_note`, save a verified checkpoint via `crew_create_checkpoint`, and pause or roll over safely.
6. **Zero Secret Leaks & Safe Execution**: Never hardcode API keys, tokens, or private keys in source code or logs. Use environment variables with `.env.example`. Maintain clean Git checkpoints at phase boundaries when inside a Git repository.
