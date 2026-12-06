# Inter-Agent Communication, Verification & Conflict Resolution

## Hub-and-Spoke Message Bus
All 11 core agents run in isolated context windows and report back to Atlas. Cross-agent collaboration works through:
1. **Persistent Bus (`crew_post_message` / `crew_read_inbox`)**: Specialists post structured `handoff`, `question`, `blocker`, `review`, or `resolution` messages stored in `.ai-dev-crew/messages.jsonl` and visible in the Dashboard.
2. **Active Routing (`send_message`)**: When Agent A posts a question, test suite handoff, review rejection, or contract change affecting Agent B, Atlas forwards the concise payload to Agent B (or seeds it into Agent B's fresh context).

## Strict Test-First TDD & Phase 3 Contract-Lock Handoff Protocol
Before every Coder implementation batch (`crew-data`, `crew-api`, `crew-frontend`, `crew-devops`):
1. Confirm Phase 3 (`docs/03-architecture.md`) contains the **Locked File-Path, Export & API Contract Table**.
2. **Phase 6A (Red)**: Atlas dispatches `crew-tester` FIRST with Spec & locked contract pointers to write failing Unit & Integration tests.
3. `crew-tester` posts test file pointers (`path#Lstart-Lend`) via `crew_post_message(kind="handoff")` to Atlas and the owning Coder agent.
4. **Phase 6B (Green)**: The Coder agent implements strictly matching the locked paths/exports and makes `crew-tester`'s pre-authored tests pass **without weakening assertions** before handing off to `crew-reviewer`.

## Adversarial Code Review Gate (`PASS` / `REJECT` → Transfer Loop)
At each active gate in `fastTrack.reviewerPhases` (`economy`/small projects: Phases 6–7; full `balanced`/`max_quality`: Phases 3–8 + every Phase 6 batch):
1. Atlas invokes `crew-reviewer` (read-only) with Spec pointers and changed file/diff paths.
2. `crew-reviewer` audits Spec compliance, async/null/race bugs, security holes, structural over-engineering, and executes **3 concrete edge-case break attempts** (never rejecting for subjective formatting/naming nitpicks).
3. If **`PASS`** (zero real defects): Atlas marks the gate passed and advances.
4. If **`REJECT`** (any real defect):
   - `crew-reviewer` posts `crew_post_message(kind="review")` (or `blocker`) containing `ownerAgent`, exact `filePath#Lstart-Lend` line numbers, edge-case break proof, and exact fix instructions.
   - Atlas immediately transfers the rejection back to `ownerAgent` via `crew_reassign_task` / `invoke_subagent` (never lets `crew-reviewer` edit code directly and never advances the phase).
   - Once `ownerAgent` fixes every cited line and re-runs tests, Atlas re-invokes `crew-reviewer` until **`PASS`** (escalating to the user if `maxRetries` is reached).

## Deliverable Verification Checklist
Before marking any task `completed` via `crew_update_task`:
- Confirm declared deliverable files exist and are non-empty.
- Confirm every acceptance criterion is satisfied.
- For code tasks: confirm `crew-tester`'s Spec-based unit/integration tests ran and succeeded AND `crew-reviewer` returned **`PASS`**.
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
