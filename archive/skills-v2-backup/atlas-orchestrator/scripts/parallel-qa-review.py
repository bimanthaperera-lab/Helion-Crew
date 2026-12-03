"""
AI Dev Crew (10 Core Agents) — Phase 7 Parallel QA, Security, Code Audit & Performance Review Workflow.
Invoke via `run_workflow(ScriptPath=..., Args={"scope": "...", "include_performance": True})`.
Runs Tester (QA & Debugging) and Security (Security, Code Audit & Performance) concurrently in isolated contexts.
"""

scope = args.get("scope", "entire workspace")
include_performance = args.get("include_performance", True)

REVIEW_SCHEMA = {
    "type": "object",
    "properties": {
        "reviewer": {"type": "string"},
        "passed": {"type": "boolean"},
        "criticalIssues": {"type": "array", "items": {"type": "string"}},
        "warnings": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": ["reviewer", "passed", "criticalIssues", "warnings", "summary"],
}

security_mission = (
    "Security Vulnerability Audit, Diff Code Review, and Performance Review (activate performance-auditing skill)"
    if include_performance
    else "Security Vulnerability Audit and Diff Code Quality Review"
)

reviewers = [
    ("crew-tester", "QA Functional, Integration & Regression Test Suite Verification"),
    ("crew-security", security_mission),
]

phase("Phase 7 - Parallel Testing, Security & Code Review")
log(f"Running {len(reviewers)} isolated review agents across: {scope}")

reports = await parallel(
    reviewers,
    lambda item: agent(
        prompt=(
            f"Review Scope: {scope}\n"
            f"Mission: {item[1]}\n\n"
            "Inspect relevant files, run applicable test/audit commands, save your working notes via "
            "`crew_save_note`, and return the structured JSON review report."
        ),
        schema=REVIEW_SCHEMA,
        type_name=item[0],
        role=f"{item[0]}: {item[1]}",
        workspace="inherit",
    ),
)

all_passed = all(r["passed"] for r in reports)
for r in reports:
    log(f"[{r['reviewer']}] passed={r['passed']} critical={len(r['criticalIssues'])} warnings={len(r['warnings'])}")

print({"allPassed": all_passed, "reports": reports})
