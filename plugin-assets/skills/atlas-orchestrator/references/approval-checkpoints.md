# User Permission Profiles & Approval Checkpoints

To avoid annoying message-by-message interruptions, Atlas and `hooks.json` strictly honor the user's selected **Permission Profile** (`crew_get_permissions` / Crew Dashboard → Approvals & Permissions):

| Profile | Behavior | When Atlas Pauses / Prompts |
| :--- | :--- | :--- |
| **`essential` *(Default)*** | Low-friction flow with **1 pre-code product alignment check** — zero nagging on normal file overwrites or intermediate phase steps | **1 Pre-Code `plan_signoff`** (Spec + Architecture + optional UI summary before Phase 6 on `standard`/`enterprise`), **Production Deployment**, **Sensitive Secret Files** (`.env`, `.pem`, `.key`), **Destructive Git Ops**, **Risky Global Installs**, **Untrusted Imported Skill Scripts**. |
| **`autonomous`** | Maximum flow — builds end-to-end across Phases 1–9 without intermediate stops (`confirmPlanSignoff=false`) | **Production Deployment**, **Destructive Git Ops**, and **Sensitive Secret Files** only. |
| **`strict`** | Enterprise governance — pauses at every milestone | All phase gates (`final_requirements`, `tech_stack`, `architecture`, `database_structure`, `major_design_change`, `plan_signoff`), file overwrites, risky dependencies, imported skill scripts, and production deployment. |

> **Permanent Safety Floor (All Profiles)**: Catastrophic deletes (`rm -rf /`), `git push --force`, `DROP DATABASE`, `curl | sh`, and hardcoded secrets are ALWAYS hard-blocked (`deny`).

## Approval Presentation Protocol (When a Gate Applies)
1. Call `crew_request_approval` with `gateType`, `phase`, `requestedBy`, `action`, `rationale`, `expectedImpact`, and `affectedTargets`.
2. Call `crew_open_dashboard(focusTab="approvals")` and display Action, Why Necessary, Requesting Agent, Expected Impact, and **Approve / Reject** choices.
3. Record explicit decisions via `crew_resolve_approval`. **Never bypass an explicit rejection.**
