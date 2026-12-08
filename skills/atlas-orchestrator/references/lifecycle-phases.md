# Adaptive Lifecycle Playbook (Auto-Sized Tiers over 9 Phases)

Do **not** force small or express projects through all 9 phases. Follow `project.workflowProfile` set at `crew_init_project` (or upgraded mid-project via `crew_set_workflow_profile`):

| Workflow Profile | Active Stages | Skipped Phases | Team Size | Docs & Review Gate |
| :--- | :--- | :--- | :---: | :--- |
| **`micro`** *(Express)* | **P6** (Build & Test) → **P7** (Verify & Diff Review) | P1–P5, P8–P9 | 2–3 | Inline brief only (no `docs/01–09`); `crew-security` PASS at **P7** |
| **`small`** *(Lean)* | **P2** (1-Page `docs/spec.md` + Contract) → **P6** (Test-First Build) → **P7** (QA, Review & `README.md`) | P1, P3–P5, P8–P9 | 3–4 | Single concise `docs/spec.md` (`<=80` lines) + `README.md`; `crew-security` PASS at **P7** |
| **`standard`** *(Balanced)* | **P1+2** (Merged) → **P3** (Arch+DAG) → *(P4 if UI)* → **P6** (Build) → **P7** (QA/Review) → **P8+9** (Merged) | P5 (folded into P3) | 5–7 | Focused specs (`02`, `03`, optional `04`, `README`); `crew-security` PASS at **P6–P7** |
| **`enterprise`** *(Full)* | **All 9 Phases (`P1 → P9`)** | None *(except P4 if headless)* | 7–10 | Complete `docs/01–09` + ADRs + Threat Model; `crew-security` PASS at **P3–P8** |

**Standing Quality Gates across Active Phases**:
- **Strict Test-First TDD, True Red Check & Contract Lock**: Lock exact file paths, exported signatures, and API/DTO contracts before coding (`docs/03-architecture.md` in `standard`/`enterprise`, `docs/spec.md` in `small`, inline brief in `micro`). In Phase 6, `crew-tester` ALWAYS writes Unit & Integration tests and runs them once to prove a **True Red** failure **BEFORE** Coder agents implement.
- **Adversarial Review (`crew-security` + `crew_record_review` Enforced)**: Run `crew-security` on `fastTrack.reviewerPhases` (`micro`/`small`: **P7**; `standard`/`economy`: **P6–P7**; `enterprise`/`max_quality`: **P3–P8** + every Phase 6 batch). Start code reviews with `git diff -- "*test*" "*spec*"` test-tamper verification. Record every verdict via **`crew_record_review`** (`crew_set_phase` blocks advancing without **`PASS`**). Reject ONLY on real defects (no formatting/naming nitpicks); on **`REJECT`**, Atlas transfers exact line numbers & fix instructions back to the owning agent and re-reviews until **`PASS`**.

## Phase 0 — Brownfield Repo Recon (Existing Repositories Only)
- **Trigger**: Automatic when `crew_init_project` detects `projectMode: "brownfield"` (existing manifests or source files). Skipped on empty greenfield workspaces.
- **Agents**: `crew-architect` (or `crew-atlas` on `micro`/`small`).
- **Deliverable**: `docs/00-repo-recon.md` (existing folder structure, naming/styling conventions, auth & DB middleware, test runner, shared utilities, and exact blast radius) recorded via **`crew_record_repo_recon`**.
- **Exit**: Every downstream specialist reads `docs/00-repo-recon.md` so new code conforms to existing codebase patterns instead of introducing conflicting conventions.

## Phase 1 — Idea Analysis
- **Agents**: `crew-atlas`, `crew-sherlock`.
- **Deliverable**: `docs/01-idea-brief.md` (core problem, domain research, target personas, MVP objectives, scope boundaries, risks).
- **Exit**: Clarify critical ambiguities with the user before advancing.

## Phase 2 — Requirements Engineering
- **Agents**: `crew-sherlock`, `crew-atlas` (approval risk brief).
- **Deliverable**: `docs/02-requirements.md` (SRS: functional requirements, non-functional requirements, user stories, MoSCoW priority, testable acceptance criteria).
- **Mandatory Gate**: `final_requirements` — call `crew_request_approval` and pause for user sign-off.

## Phase 3 — System Architecture
- **Agents**: `crew-architect`, `crew-data` (if stateful), `crew-security` (read-only threat model via `crew_save_note` + phase gate).
- **Deliverables**: `docs/03-architecture.md` (tech stack, system architecture, **Locked File-Path, Export & API Contract Table**, Mermaid architecture/sequence diagrams), `docs/03-db-schema.md` (schema + Mermaid ERD), `docs/03-security-model.md` (Threat Model & Security Spec produced by read-only `crew-security` via `crew_save_note` & report, persisted to disk by `crew-architect` or `crew-atlas`).
- **Phase Review Gate**: `crew-security` verifies zero missed SRS requirements, zero auth/data-leak design gaps, zero over-engineering, and tests 3 architectural edge cases (`PASS`/`REJECT` via `crew_record_review` → transfer to `crew-architect`/`crew-data`).
- **Mandatory Gates**: `tech_stack`, `architecture`, and (if database used) `database_structure`. Log decisions via `crew_log_decision`.

## Phase 4 — UI/UX Design
- **Skip Condition**: Skip via `crew_set_phase(..., skipPhases=[4])` for pure CLI, backend API, or headless libraries.
- **Agents**: `crew-pixel` (+ activate `interactive-prototyping` skill when clickable prototype is needed), `crew-security` (phase gate).
- **Deliverables**: `docs/04-user-flows.md`, `docs/04-ux-specs.md`, `docs/04-design-system.md`, optional clickable prototype.
- **Phase Review Gate**: `crew-security` checks UX/prototype specs against `docs/02-requirements.md` and error/empty/auth edge cases (`PASS`/`REJECT` → transfer to `crew-pixel`).
- **Mandatory Gate**: `major_design_change`.

## Phase 5 — Development Planning
- **Agents**: `crew-architect`, `crew-atlas`, `crew-security` (plan check).
- **Actions**: Break approved specs into dependency-ordered atomic DAG tasks (`crew_create_task`) + `docs/05-dev-plan.md`. For every implementation module, schedule a paired `crew-tester` **Test-First Unit & Integration Test** task as a strict **predecessor** (`dependsOn`) BEFORE the Coder task, followed by a post-batch `crew-security` adversarial review task. Verify with `crew-security` that zero Spec requirements or locked contracts are dropped. Save a `phase_boundary` checkpoint via `crew_create_checkpoint`.

## Phase 6 — Implementation
- **Agents**: `crew-tester` (Phase 6A strict Test-First True Red unit & integration tests), subset of `crew-data`, `crew-api` (+ `third-party-integrations` skill if needed), `crew-frontend` (+ `mobile-development` skill if mobile), `crew-devops` (Phase 6B Green implementation), and `crew-security` (Phase 6C per-batch PASS/REJECT gate).
- **Execution**:
  1. Pull parallel-ready, file-lock-disjoint batches via `crew_get_ready_tasks` (assign `ownedFiles` on every write task so overlapping shared files like `package.json`/schema/types are automatically serialized in `deferredByFileLock` and guarded by `PreToolUse` hooks).
  2. **Phase 6A (Test-First True Red) & Phase 6A.5 (Test Spec Audit)**: Run `crew-tester` FIRST to write Unit & Integration tests directly from `docs/02-requirements.md` and the Phase 3 Locked Contract Table (`docs/03-architecture.md`), run the new test file ONCE to prove a **True Red** failure (missing implementation, not syntax/config error or fake-green mocks), and post `redRunVerified: true` + `structuredHandoff` pointers via `crew_post_message(kind="handoff")`. Before Phase 6B starts, run a fast **Phase 6A.5 Test Spec Audit** (`crew_record_test_audit` by `crew-architect` or `crew-security`) confirming acceptance criteria coverage, zero mock-abuse, and zero brittle private-internal assertions — if `REJECT`, `crew-tester` fixes the tests first.
  3. **Phase 6B (Parallel Coder Green + Controlled CCR)**: Run independent Coder modules concurrently via `invoke_subagent` (`Workspace="share"`/`"branch"`) or `scripts/parallel-implement.py`; Coders must honor locked contracts, never modify existing `crew-tester` test files or weaken assertions, and make tests pass. If a real library/DB/API constraint invalidates a locked contract, file **`crew_request_contract_change`** (never hack around tests) → `crew-architect` approves contract edit → `crew-tester` updates tests + proves True Red (`crew_resolve_contract_change(status="applied", redRunVerified=true)`).
  4. **Phase 6C (Mandatory Per-Batch Adversarial Gate + 3-Strike Circuit Breaker)**: Invoke `crew-security` (starting with `git diff -- "*test*" "*spec*"` tamper check + spec/contract compliance, unhandled async/null/race bugs, security holes, structural over-engineering, 3 edge-case break attempts) and record every verdict via **`crew_record_review`**. On **`REJECT`**: Strike #1 retries same model; Strike #2 automatically bumps task complexity & upgrades `recommendedModel`; Strike #3 hard-pauses (`waiting_approval` via `review_escalation` approval) for human/Architect intervention.
- **Dynamic Gates**: Destructive file ops, risky dependency installs, or imported skill script execution require explicit user approval.

## Phase 7 — Testing & Review
- **Agents**: `crew-tester` (full unit/integration/E2E suite execution, **Live Runtime Verification**, and root-cause debugging/fixes) and `crew-security` (full adversarial cross-module code review + OWASP/dependency/secret audit + `performance-auditing` skill when perf-sensitive; 3 edge-case break tests, strict `PASS`/`REJECT` via `crew_record_review`).
- **Execution**: Run `scripts/parallel-qa-review.py` or parallel subagents. For web/API/full-stack apps, `crew-tester` MUST boot the actual server + DB + frontend in a live smoke run and verify real HTTP/DB health, CORS/auth cookies, and Playwright/headless browser DOM + zero console errors (passing `runtimeCheckVerified: true` + `runtimeCheckNotes` to `crew_record_review`; `runtimeCheckVerified: false` blocks Phase 7 `PASS`). Any `crew-security` **`REJECT`** follows the 3-Strike Circuit Breaker until **`PASS`**.
- **Exit**: All unit/integration/E2E tests passing, live runtime check verified (`runtimeCheckVerified: true` for apps/APIs), `crew-security` records **`PASS`**, zero critical/high vulnerabilities, all findings resolved.

## Phase 8 — Deployment
- **Agents**: `crew-devops`, `crew-security` (config/CI/CD/secret/rollback edge-case gate), `crew-atlas`.
- **Actions**: Prepare Docker/CI/CD/hosting configs, verify `.env.example` and secret hygiene, run dry-run build/deploy checks, author `docs/08-deployment-checklist.md`. `crew-security` verifies zero hardcoded secrets, zero broken deploy/rollback edge cases, and zero over-engineered infra (`PASS`/`REJECT` via `crew_record_review` → transfer to `crew-devops`).
- **Mandatory Gate**: `production_deployment` — NEVER run live deploy commands until explicitly approved.

## Phase 9 — Documentation
- **Agents**: `crew-atlas` (+ owning specialists `crew-architect`/`crew-api`/`crew-frontend`/`crew-devops`), activating the `technical-documentation` skill.
- **Deliverables**: Verified `README.md`, setup/API guides, synchronized Mermaid diagrams, and `docs/09-completion-report.md`.
- **Exit**: Save final verified checkpoint and hand off to user.
