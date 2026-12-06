"""
Helion Crew — Phase 7 Parallel QA, Adversarial Code Review & Security Audit Workflow (Token-Optimized).
Invoke via `run_workflow(ScriptPath=..., Args={"scope": "...", "include_performance": True, "tester_model": "flash", "reviewer_model": "inherit", "security_model": "inherit"})`.
"""

scope = args.get("scope", "entire workspace")
include_performance = args.get("include_performance", True)
tester_model = args.get("tester_model", "inherit")
reviewer_model = args.get("reviewer_model", "inherit")
security_model = args.get("security_model", "inherit")

REVIEW_SCHEMA = {
    "type": "object",
    "properties": {
        "reviewer": {"type": "string"},
        "verdict": {"type": "string", "enum": ["PASS", "REJECT"]},
        "passed": {"type": "boolean"},
        "ownerAgent": {"type": "string"},
        "edgeCasesTested": {"type": "array", "items": {"type": "string"}},
        "criticalIssues": {"type": "array", "items": {"type": "string"}},
        "warnings": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": ["reviewer", "verdict", "passed", "criticalIssues", "warnings", "summary"],
}

reviewer_mission = (
    "Adversarial Code Review: FIRST run `git diff -- '*test*' '*spec*' '*__tests__*'` to verify zero unauthorized "
    "test tampering or fake-green mocks; then hunt for missed Spec/contract requirements, unhandled async/null/race "
    "bugs, security holes (SQL/NoSQL injection, hardcoded secrets, missing auth checks), and structural "
    "over-engineering. Invent 3 concrete edge cases and try to break the code. Reject ONLY for real defects "
    "(never subjective formatting/naming nitpicks). Record verdict via `crew_record_review`; return PASS ONLY if "
    "zero real defects exist, otherwise REJECT with exact filePath#Lstart-Lend line numbers, ownerAgent, and fixes."
)

security_mission = (
    "Security Vulnerability Audit (OWASP, dependencies, secret hygiene) and Performance Check "
    "(load performance-auditing only if needed)"
    if include_performance
    else "Security Vulnerability Audit (OWASP, dependencies, secret hygiene)"
)

reviewers = [
    ("crew-tester", "QA Unit, Integration, Functional & E2E Regression Suite Verification", tester_model),
    ("crew-reviewer", reviewer_mission, reviewer_model),
    ("crew-security", security_mission, security_model),
]

phase("Phase 7 - Parallel Testing, Adversarial Code Review & Security Audit")
log(f"Running {len(reviewers)} isolated review agents across: {scope}")

reports = await parallel(
    reviewers,
    lambda item: agent(
        prompt=(
            f"Scope: {scope}\nMission: {item[1]}\n\n"
            "Inspect relevant Spec docs, files, and diffs; verify exact line numbers; run test/audit commands; "
            "save brief notes via `crew_save_note`; and return a concise JSON report (<=180 words)."
        ),
        schema=REVIEW_SCHEMA,
        type_name=item[0],
        role=f"{item[0]}: {item[1]}",
        workspace="inherit",
        model=item[2],
    ),
)

all_passed = all(r["passed"] and r["verdict"] == "PASS" for r in reports)
for r in reports:
    log(f"[{r['reviewer']}] verdict={r['verdict']} passed={r['passed']} critical={len(r['criticalIssues'])} warnings={len(r['warnings'])}")

print({"allPassed": all_passed, "reports": reports})
