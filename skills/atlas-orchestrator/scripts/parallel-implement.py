"""
Helion Crew — Phase 6 Spec-First/Parallel QA & Implementation Workflow Template (Token-Optimized).
Invoke via `run_workflow(ScriptPath=..., Args={"test_tasks": [...], "tasks": [...], "parallel_tests_with_code": False, "workspace_mode": "share"})`.
- If `parallel_tests_with_code` is False (default TDD mode): runs `crew-tester` spec-based Unit & Integration test tasks FIRST, then launches Coder tasks.
- If `parallel_tests_with_code` is True: launches `crew-tester` spec test tasks IN PARALLEL alongside Coder tasks.
- After this workflow returns, Atlas MUST run `crew-reviewer` (PASS/REJECT gate) and transfer any REJECT findings back to the owning Coder agent.
Honors per-task `recommendedModel` ('flash_lite' / 'flash' -> Gemini 4 Hydrogen, 'inherit' -> User Selected).
Never place user approval checkpoints inside a run_workflow script.
"""

test_tasks = args.get("test_tasks", [])
tasks = args.get("tasks", [])
parallel_tests_with_code = args.get("parallel_tests_with_code", False)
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
        "Author Unit & Integration tests directly from the Spec (happy paths + edge cases), "
        "post test file pointers via `crew_post_message(kind='handoff')`, and never weaken assertions."
        if is_tester
        else "Read referenced Spec & `crew-tester` test files, implement cleanly without over-engineering "
        "or security/async/null/race flaws, pass all Spec unit & integration tests without weakening assertions, "
        "and prepare for strict `crew-reviewer` PASS/REJECT gating."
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
if test_tasks and not parallel_tests_with_code:
    phase("Phase 6A - Spec-First Unit & Integration Test Authoring (crew-tester)")
    log(f"Launching {len(test_tasks)} spec-test task(s) before implementation")
    test_results = await parallel(test_tasks, build_agent_call)
    for r in test_results:
        log(f"[TEST-FIRST {r['status']}] {r['taskId']} -> {len(r['filesChanged'])} file(s)")

batch = (test_tasks + tasks) if parallel_tests_with_code else tasks
phase("Phase 6B - Parallel Specialist Implementation")
log(f"Launching {len(batch)} task(s) with workspace={workspace_mode} (parallel_tests={parallel_tests_with_code})")

results = await parallel(batch, build_agent_call)

for r in results:
    log(f"[{r['status']}] {r['taskId']} -> {len(r['filesChanged'])} file(s) changed")

print({"testResults": test_results, "results": results, "nextRequiredGate": "crew-reviewer"})
