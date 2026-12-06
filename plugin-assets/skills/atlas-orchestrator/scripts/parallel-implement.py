"""
Helion Crew — Phase 6 Strict Test-First TDD & Parallel Coder Implementation Template (Token-Optimized).
Invoke via `run_workflow(ScriptPath=..., Args={"test_tasks": [...], "tasks": [...], "workspace_mode": "share"})`.
- Phase 6A (Strict Test-First Red): ALWAYS runs `crew-tester` Unit & Integration test tasks FIRST against `docs/02-requirements.md` and the Phase 3 Locked File-Path, Export & API Contract Table (`docs/03-architecture.md`).
- Phase 6B (Parallel Coder Green): Runs independent Coder tasks in parallel against the pre-authored tests and locked contracts.
- Phase 6C (Post-Batch Gate): After this workflow returns, Atlas MUST run `crew-security` (adversarial PASS/REJECT gate via `crew_record_review`) and transfer any REJECT findings back to the owning Coder agent.
Honors per-task `recommendedModel` ('flash_lite' / 'flash' -> Gemini 4 Hydrogen, 'inherit' -> User Selected).
Never place user approval checkpoints inside a run_workflow script.
"""

test_tasks = args.get("test_tasks", [])
tasks = args.get("tasks", [])
workspace_mode = args.get("workspace_mode", "share")

RESULT_SCHEMA = {
    "type": "object",
    "properties": {
        "taskId": {"type": "string"},
        "status": {"type": "string", "enum": ["completed", "blocked", "needs_review"]},
        "filesChanged": {"type": "array", "items": {"type": "string"}},
        "verification": {"type": "string"},
        "handoffNotes": {"type": "string"},
    },
    "required": ["taskId", "status", "filesChanged", "verification", "handoffNotes"],
}


def build_agent_call(t):
    is_tester = t.get("assignedAgent") == "crew-tester"
    extra = (
        "Author Unit & Integration tests directly from the Spec and the Phase 3 Locked File-Path, Export & API "
        "Contract Table (`docs/03-architecture.md`), run the new test file ONCE to prove a True Red failure "
        "(failing for missing implementation, not syntax errors or fake-green mocks), post `redRunVerified: true` "
        "and test file pointers via `crew_post_message(kind='handoff')`, and never weaken assertions."
        if is_tester
        else "Read the Phase 3 Locked Contract Table (`docs/03-architecture.md`) and `crew-tester`'s pre-authored "
        "Test-First suites, implement cleanly matching locked file paths/exports without over-engineering or "
        "security/async/null/race flaws, NEVER modify `crew-tester`'s existing test files or weaken assertions, "
        "pass all tests, and prepare for strict `crew-security` adversarial PASS/REJECT gating via `crew_record_review`."
    )
    return agent(
        prompt=(
            f"Task ID: {t['taskId']} | Title: {t['title']}\n"
            f"Goal: {t['description']}\n"
            f"Criteria: {t.get('acceptanceCriteria', [])}\n"
            f"File Pointers: {t.get('contextRefs', [])}\n\n"
            f"{extra} Save concise notes via `crew_save_note`, call `crew_update_task`, "
            "and finish with a compact JSON summary (<=160 words)."
        ),
        schema=RESULT_SCHEMA,
        type_name=t["assignedAgent"],
        role=f"{t['assignedAgent']}: {t['title']}",
        workspace=workspace_mode,
        model=t.get("recommendedModel", "inherit"),
    )


test_results = []
if test_tasks:
    phase("Phase 6A - Strict Test-First Unit & Integration Suites (crew-tester)")
    log(f"Launching {len(test_tasks)} Test-First Red suite task(s) before Coder implementation")
    test_results = await parallel(test_tasks, build_agent_call)
    for r in test_results:
        log(f"[TEST-FIRST {r['status']}] {r['taskId']} -> {len(r['filesChanged'])} file(s)")

phase("Phase 6B - Parallel Specialist Implementation (Green)")
log(f"Launching {len(tasks)} Coder task(s) with workspace={workspace_mode}")

results = await parallel(tasks, build_agent_call)

for r in results:
    log(f"[{r['status']}] {r['taskId']} -> {len(r['filesChanged'])} file(s) changed")

print({"testResults": test_results, "results": results, "nextRequiredGate": "crew-security"})
