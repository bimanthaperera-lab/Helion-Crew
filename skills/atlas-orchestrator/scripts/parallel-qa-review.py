"""
Helion Crew — Phase 7 Parallel QA, Security & Code Audit Workflow (Token-Optimized).
Invoke via `run_workflow(ScriptPath=..., Args={"scope": "...", "include_performance": True, "tester_model": "flash", "security_model": "inherit"})`.
"""

scope = args.get("scope", "entire workspace")
include_performance = args.get("include_performance", True)
tester_model = args.get("tester_model", "inherit")
security_model = args.get("security_model", "inherit")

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
    "Security Audit, Diff Code Review, and Performance Check (load performance-auditing only if needed)"
    if include_performance
    else "Security Vulnerability Audit and Diff Code Quality Review"
)

reviewers = [
    ("crew-tester", "QA Functional, Integration & Regression Suite Verification", tester_model),
    ("crew-security", security_mission, security_model),
]

phase("Phase 7 - Parallel Testing & Security Review")
log(f"Running {len(reviewers)} isolated review agents across: {scope}")

reports = await parallel(
    reviewers,
    lambda item: agent(
        prompt=(
            f"Scope: {scope}\nMission: {item[1]}\n\n"
            "Inspect relevant files/diffs, run test/audit commands, save brief notes via "
            "`crew_save_note`, and return a concise JSON report (<=160 words)."
        ),
        schema=REVIEW_SCHEMA,
        type_name=item[0],
        role=f"{item[0]}: {item[1]}",
        workspace="inherit",
        model=item[2],
    ),
)

all_passed = all(r["passed"] for r in reports)
for r in reports:
    log(f"[{r['reviewer']}] passed={r['passed']} critical={len(r['criticalIssues'])} warnings={len(r['warnings'])}")

print({"allPassed": all_passed, "reports": reports})
