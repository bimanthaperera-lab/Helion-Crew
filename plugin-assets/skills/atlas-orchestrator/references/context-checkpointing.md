# Context Isolation, Rollover & 5-Hour Quota Safe-Stop Runbook

## 1. Per-Agent Isolated Context Windows
- Every core specialist spawned via `invoke_subagent` or `run_workflow` gets its own isolated context window.
- Specialists MUST keep returned summaries concise (<500 words) and store full specifications/notes on disk (`.ai-dev-crew/notes/<agent>.md` and `docs/`).
- Rotate long-running specialists to a fresh subagent instance between phases or when a specialist's context approaches 70% estimated load.

## 2. Context Limit Protection (Never Fake Compaction)
- Antigravity plugins cannot programmatically execute `/compact` in-place. Never claim context was compacted unless the user ran `/compact` or the host reported compaction.
- When `PreInvocation` warns of **Critical Context Load (`>=82%` estimated)**:
  1. Complete the current atomic edit/command.
  2. Atlas synthesizes completed work, key decisions, and pending task IDs into a compact handoff summary and calls `crew_create_checkpoint(reason="context_threshold")`.
  3. Check the project's `rolloverMode`:
     - **`pause_and_prompt` (default)**: Pause cleanly and instruct the user to run `/compact` or start a new conversation (`SessionStart` automatically injects the verified checkpoint).
     - **`auto_new_conversation` (opt-in)**: Use Antigravity's `ConversationService/CreateConversation` API (see built-in `conversations` skill) to open a fresh conversation seeded with `.ai-dev-crew/handoff-brief.md`, then halt cleanly.

## 3. 5-Hour Quota Watchdog Safe-Stop (`QuotaGuard`)
- `QuotaGuard` tracks elapsed time inside a persistent 5-hour rolling window (`usage-window.json`) plus real-time rate-limit / `MAX_TOKEN_BUDGET_EXCEEDED` / HTTP 429 hook signals.
- At **Soft Warning (default 4h 15m)**: Finish the current milestone; do not begin large multi-agent phases.
- At **Hard Safe-Stop (default 4h 40m — 20-min buffer) or any rate-limit signal**:
  - Hooks block spawning new subagents/workflows, save a verified `quota_5h_safe_stop` checkpoint with the exact `safeResumeAfterIso` timestamp, and terminate cleanly so no files are left half-written.
  - Once the 5-hour window resets (or the user clicks **Sync / Reset 5h** in the Dashboard), resume seamlessly from `.ai-dev-crew/handoff-brief.md`.
