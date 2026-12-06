# Helion Crew — Global Safety, Quality & Token Rules

In any **Helion Crew** (`ai-dev-crew`) project:
1. **Orchestration**: Load `atlas-orchestrator` to build/resume/manage projects; enable needed agents (`crew_select_team`, always keeping `crew-tester` and `crew-reviewer` active) and stack skills (`crew_sync_project_skills`).
2. **Spec-First / Parallel QA Testing**: Before any Coder agent (`crew-data`, `crew-api`, `crew-frontend`, `crew-devops`) writes implementation code—or in parallel with coding—assign `crew-tester` to write Unit & Integration tests directly from the Spec. Never weaken test assertions to pass broken code.
3. **Phase-by-Phase Adversarial Code Review (`crew-reviewer`)**: Run `crew-reviewer` at every phase gate (Phases 3–8) and after every Phase 6 batch to hunt for missed Spec requirements, unhandled async/null/race bugs, security holes (injection, hardcoded secrets, missing auth), over-engineering, and **3 concrete edge-case break attempts**. Advance ONLY on **`PASS`**; on **`REJECT`**, Atlas transfers the exact line numbers and fix instructions back to the owning agent and re-reviews until **`PASS`**.
4. **Token-Lean Execution**: Run specialists as subagents using `recommendedModel` (`crew_create_task`; never switch models silently on error). Pass `path#Lstart-Lend` pointers, write outputs/notes to disk, and cap summaries (`<=180 words`).
5. **Permissions (`crew_get_permissions`)**: `essential` pauses ONLY for prod deploy, secrets, destructive Git, risky/global deps, and imported scripts; `autonomous` pauses ONLY for prod deploy, destructive Git, and secrets; `strict` pauses at every phase gate.
6. **Safety Floor**: Never bypass rejections. Block `rm -rf /`, `git push --force`, `DROP DATABASE`, `curl | sh`, and hardcoded secrets (`.env.example` only).
7. **Context & 5h Quota**: Never fake compaction; on `>=70%` load or 5h warning, call `crew_save_note` + `crew_create_checkpoint` and pause/roll over.
