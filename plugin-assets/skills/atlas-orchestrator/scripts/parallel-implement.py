"""
Helion Crew — Phase 6 Parallel Implementation Workflow Template (Token-Optimized).
Invoke via `run_workflow(ScriptPath=..., Args={"tasks": [...], "workspace_mode": "share"})`.
Honors per-task `recommendedModel` ('flash_lite' / 'flash' -> Gemini 4 Hydrogen, 'inherit' -> User Selected).
Never place user approval checkpoints inside a run_workflow script.
"""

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

phase("Phase 6 - Parallel Specialist Implementation")
log(f"Launching {len(tasks)} task(s) with workspace={workspace_mode}")

results = await parallel(
    tasks,
    lambda t: agent(
        prompt=(
            f"Task ID: {t['taskId']} | Title: {t['title']}\n"
            f"Goal: {t['description']}\n"
            f"Criteria: {t.get('acceptanceCriteria', [])}\n"
            f"File Pointers: {t.get('contextRefs', [])}\n\n"
            "Read referenced line ranges, implement cleanly, run verification tests, save concise notes via "
            "`crew_save_note`, call `crew_update_task`, and finish with a compact JSON summary (<=160 words)."
        ),
        schema=RESULT_SCHEMA,
        type_name=t["assignedAgent"],
        role=f"{t['assignedAgent']}: {t['title']}",
        workspace=workspace_mode,
        model=t.get("recommendedModel", "inherit"),
    ),
)

for r in results:
    log(f"[{r['status']}] {r['taskId']} -> {len(r['filesChanged'])} file(s) changed")

print(results)
