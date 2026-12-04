# Helion Crew — Global Safety & Token Rules

In any **Helion Crew** (`ai-dev-crew`) project:
1. **Orchestration**: Load `atlas-orchestrator` to build/resume/manage projects; enable only needed agents (`crew_select_team`) and stack skills (`crew_sync_project_skills`).
2. **Token-Lean Execution**: Run specialists as subagents using `recommendedModel` (`crew_create_task`; never switch models silently on error). Pass `path#Lstart-Lend` pointers, write outputs/notes to disk, and cap summaries (`<=180 words`).
3. **Permissions (`crew_get_permissions`)**: `essential` pauses ONLY for prod deploy, secrets, destructive Git, risky/global deps, and imported scripts; `autonomous` pauses ONLY for prod deploy, destructive Git, and secrets; `strict` pauses at every phase gate.
4. **Safety Floor**: Never bypass rejections. Block `rm -rf /`, `git push --force`, `DROP DATABASE`, `curl | sh`, and hardcoded secrets (`.env.example` only).
5. **Context & 5h Quota**: Never fake compaction; on `>=70%` load or 5h warning, call `crew_save_note` + `crew_create_checkpoint` and pause/roll over.
