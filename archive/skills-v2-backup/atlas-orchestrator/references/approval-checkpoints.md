# Mandatory User Approval Checkpoints

## Required Gates
1. `final_requirements` — Final functional/non-functional requirements & acceptance criteria (Phase 2).
2. `tech_stack` — Core languages, frameworks, runtime, and third-party libraries (Phase 3).
3. `architecture` — System boundaries, API design, and deployment topology (Phase 3).
4. `database_structure` — Schema, tables/collections, indexes, and migration plan (Phase 3).
5. `major_design_change` — Initial design system/wireframes and any major UX overhaul (Phase 4+).
6. `destructive_file_op` — Overwriting critical files, deleting directories, or destructive Git resets.
7. `risky_dependency_install` — Global/system packages or high-impact third-party dependencies.
8. `production_deployment` — Any live production deployment, infrastructure apply, or package publish (Phase 8).

## Approval Presentation Protocol
Whenever an approval checkpoint is reached:
1. Call `crew_request_approval` with all required fields (`gateType`, `phase`, `requestedBy`, `action`, `rationale`, `expectedImpact`, `affectedTargets`).
2. Call `crew_open_dashboard(focusTab="approvals")` so the user can approve/reject directly in the side pane.
3. In your chat response, display:
   - **Requested Action**
   - **Why It Is Necessary**
   - **Requesting Agent**
   - **Expected Impact**
   - Explicit **Approve** and **Reject** options (and pause—call no further execution tools).
4. Once the user responds:
   - If approved in the Dashboard UI, verify via `crew_check_approval`.
   - If approved/rejected in chat, immediately record it via `crew_resolve_approval`.
   - **If rejected**: Stop that action permanently. Acknowledge the rejection, gather user feedback, revise the plan, and submit a **new** approval request only when ready.
