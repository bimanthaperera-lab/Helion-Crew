# Inter-Agent Communication, Verification & Conflict Resolution

## Hub-and-Spoke Message Bus
All 10 core agents run in isolated context windows and report back to Atlas. Cross-agent collaboration works through:
1. **Persistent Bus (`crew_post_message` / `crew_read_inbox`)**: Specialists post structured `handoff`, `question`, `blocker`, `review`, or `resolution` messages stored in `.ai-dev-crew/messages.jsonl` and visible in the Dashboard.
2. **Active Routing (`send_message`)**: When Agent A posts a question or contract change affecting Agent B, Atlas forwards the concise payload to Agent B (or seeds it into Agent B's fresh context).

## Deliverable Verification Checklist
Before marking any task `completed` via `crew_update_task`:
- Confirm declared deliverable files exist and are non-empty.
- Confirm every acceptance criterion is satisfied.
- For code tasks: confirm build/lint/test commands ran and succeeded.
- Confirm the specialist saved its working note (`crew_save_note`).

## Conflict Resolution Protocol
When two specialists disagree (e.g., API contract mismatch between `crew-api` and `crew-frontend`, or performance vs. security tradeoff):
1. Pause dependent tasks.
2. Route both perspectives to `crew-architect` (or `crew-security` for security conflicts).
3. Record the binding resolution via `crew_log_decision` and post a `resolution` message to both agents.

## Failure & Automatic Reassignment
When a specialist returns `blocked` or errors:
1. Log the failure via `crew_update_task(status="failed", error=...)`.
2. For build/runtime/test failures: route to `crew-tester` (QA & Debugging Engineer) to reproduce, root-cause, and fix with a regression test, or call `crew_reassign_task` to reassign.
3. If `escalatedToUser: true` (exceeded `maxRetries`), stop retrying and ask the user for guidance.
