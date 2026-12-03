"""
AI Dev Crew — Phase 6 Parallel Implementation Workflow Template.
Invoke via `run_workflow(ScriptPath=..., Args={"tasks": [...], "workspace_mode": "share"})`.
Each task runs in its own isolated specialist context window and returns a schema-validated deliverable.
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
log(f"Launching {len(tasks)} independent specialist task(s) with workspace={workspace_mode}")

results = await parallel(
    tasks,
    lambda t: agent(
        prompt=(
            f"Task ID: {t['taskId']}\n"
            f"Title: {t['title']}\n"
            f"Description: {t['description']}\n"
            f"Acceptance Criteria: {t.get('acceptanceCriteria', [])}\n"
            f"Context Refs: {t.get('contextRefs', [])}\n\n"
            "Implement this task cleanly, run verification tests, save your working note via "
            "`crew_save_note`, update status via `crew_update_task`, and finish with the required JSON schema."
        ),
        schema=RESULT_SCHEMA,
        type_name=t["assignedAgent"],
        role=f"{t['assignedAgent']}: {t['title']}",
        workspace=workspace_mode,
    ),
)

for r in results:
    log(f"[{r['status']}] {r['taskId']} -> {len(r['filesChanged'])} file(s) changed")

print(results)
