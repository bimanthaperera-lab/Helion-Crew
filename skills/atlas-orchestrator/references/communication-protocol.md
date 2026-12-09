# Inter-Agent Communication, Verification & Conflict Resolution

## Hub-and-Spoke Message Bus
All 10 core agents run in isolated context windows and report back to Atlas. Cross-agent collaboration works through:
1. **Persistent Bus (`crew_post_message` / `crew_read_inbox`)**: Specialists post structured `handoff`, `question`, `blocker`, `review`, or `resolution` messages stored in `.ai-dev-crew/messages.jsonl` and visible in the Dashboard. Every `handoff` MUST pass **`structuredHandoff`** (`invariants`, `lockedPaths`, `edgeCases`, optional `openRisks`, `nextAction`) instead of freeform narrative prose so subtle business rules are never lost across multi-hop handoffs.
2. **Active Routing (`send_message`)**: When Agent A posts a question, test suite handoff, review rejection, or contract change affecting Agent B, Atlas forwards the concise payload to Agent B (or seeds it into Agent B's fresh context).

## Strict Test-First TDD, True Red Check & Phase 3 Contract-Lock Handoff Protocol
Before every Coder implementation batch (`crew-data`, `crew-api`, `crew-frontend`, `crew-devops`):
1. Confirm Phase 3 (`docs/03-architecture.md`) contains the **Locked File-Path, Export & API Contract Table**.
2. **Phase 6A (True Red) & Phase 6A.5 (Test Spec Audit)**: Atlas dispatches `crew-tester` FIRST with Spec & locked contract pointers to write Unit & Integration tests and run them once to prove a **True Red** failure. Before Phase 6B, `crew-architect` or `crew-security` runs a fast **Test Spec Audit** (`crew_record_test_audit`) confirming acceptance criteria coverage, zero mock-abuse, and zero brittle internal assertions.
3. `crew-tester` posts `redRunVerified: true`, failing assertion output, and `structuredHandoff` pointers (`Invariants`, `Locked Paths`, `Edge Cases`) via `crew_post_message(kind="handoff")` to Atlas and the owning Coder agent.
4. **Phase 6B (Green)**: The Coder agent implements strictly matching the locked paths/exports, never modifies `crew-tester`'s existing test files or weakens assertions (enforced by hooks + `crew-security`), and makes tests pass before handing off to `crew-security`.

## Adversarial Code Review Gate (`crew-security` + `crew_record_review` Enforced `PASS` / `REJECT` Loop)
At each active gate in `fastTrack.reviewerPhases` (`economy`/small projects: Phases 6–7; full `balanced`/`max_quality`: Phases 3–8 + every Phase 6 batch):
1. Atlas invokes `crew-security` (read-only) with Spec pointers and changed file/diff paths.
2. `crew-security` runs `git diff -- "*test*" "*spec*"` first to verify zero test tampering, audits Spec/contract compliance, async/null/race bugs, security holes, structural over-engineering, executes **3 concrete edge-case break attempts** (never rejecting for subjective formatting/naming nitpicks), and calls **`crew_record_review`**.
3. If **`PASS`** (zero real defects): `crew_record_review` unlocks `crew_set_phase` and displays a green `PASS` badge in the Dashboard.
4. If **`REJECT`** (any real defect):
   - `crew-security` calls `crew_record_review(verdict="REJECT", ...)` (red `REJECT` badge in Dashboard) and posts `crew_post_message(kind="review")` (or `blocker`) containing `ownerAgent`, exact `filePath#Lstart-Lend` line numbers, edge-case break proof, and exact fix instructions.
   - Atlas immediately transfers the rejection back to `ownerAgent` via `crew_reassign_task` / `invoke_subagent` (never lets `crew-security` edit code directly and `crew_set_phase` blocks advancing without `PASS`).
   - Once `ownerAgent` fixes every cited line and re-runs tests, Atlas re-invokes `crew-security` until **`PASS`** (escalating to the user if `maxRetries` is reached).

## Deliverable Verification Checklist
Before marking any task `completed` via `crew_update_task`:
- Confirm declared deliverable files exist and are non-empty.
- Confirm every acceptance criterion is satisfied.
- For code tasks: confirm `crew-tester`'s Spec-based unit/integration tests ran and succeeded AND `crew-security` recorded **`PASS`**.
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
