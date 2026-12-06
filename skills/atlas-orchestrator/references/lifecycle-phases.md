# 9-Phase Software Development Lifecycle Playbook (10 Core Agents)

Execute phases sequentially while running independent specialist tasks in parallel within each phase.
**Standing Quality Gates across Phases**:
- **Strict Test-First TDD, True Red Check & Phase 3 Contract Lock**: In Phase 3, `crew-architect` locks exact file paths, exported signatures, and API/DTO contracts in `docs/03-architecture.md`. In Phase 6, `crew-tester` ALWAYS writes Unit & Integration tests and runs them once to prove a **True Red** failure (missing implementation, not syntax error or fake-green) **BEFORE** Coder agents implement (zero import/signature drift).
- **Phase-by-Phase Adversarial Review (`crew-security` + `crew_record_review` Enforced)**: Follow `fastTrack.reviewerPhases`: in **`economy`** mode or small projects (`<=6` active agents), run `crew-security` at **Phases 6–7 code/QA gates**; in full **`balanced`** / **`max_quality`** builds, run at **Phases 3–8** + every Phase 6 batch. Start Phases 6–7 with `git diff -- "*test*" "*spec*"` test-tamper verification. Record every verdict via **`crew_record_review`** (`crew_set_phase` blocks advancing without **`PASS`**). Reject ONLY on real defects (no formatting/naming nitpicks); on **`REJECT`**, Atlas transfers exact line numbers & fix instructions back to the owning agent and re-reviews until **`PASS`**.

## Phase 1 — Idea Analysis
- **Agents**: `crew-atlas`, `crew-sherlock`.
- **Deliverable**: `docs/01-idea-brief.md` (core problem, domain research, target personas, MVP objectives, scope boundaries, risks).
- **Exit**: Clarify critical ambiguities with the user before advancing.

## Phase 2 — Requirements Engineering
- **Agents**: `crew-sherlock`, `crew-atlas` (approval risk brief).
- **Deliverable**: `docs/02-requirements.md` (SRS: functional requirements, non-functional requirements, user stories, MoSCoW priority, testable acceptance criteria).
- **Mandatory Gate**: `final_requirements` — call `crew_request_approval` and pause for user sign-off.

## Phase 3 — System Architecture
- **Agents**: `crew-architect`, `crew-data` (if stateful), `crew-security` (threat model + phase gate).
- **Deliverables**: `docs/03-architecture.md` (tech stack, system architecture, **Locked File-Path, Export & API Contract Table**, Mermaid architecture/sequence diagrams), `docs/03-db-schema.md` (schema + Mermaid ERD), `docs/03-security-model.md`.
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
  1. Pull parallel-ready batches via `crew_get_ready_tasks`.
  2. **Phase 6A (Test-First True Red)**: Run `crew-tester` FIRST to write Unit & Integration tests directly from `docs/02-requirements.md` and the Phase 3 Locked Contract Table (`docs/03-architecture.md`), run the new test file ONCE to prove a **True Red** failure (missing implementation, not syntax/config error or fake-green mocks), and post `redRunVerified: true` + test file pointers via `crew_post_message(kind="handoff")`.
  3. **Phase 6B (Parallel Coder Green)**: Run independent Coder modules concurrently via `invoke_subagent` (`Workspace="share"`/`"branch"`) or `scripts/parallel-implement.py`; Coders must honor locked contracts, never modify existing `crew-tester` test files or weaken assertions (guarded by hooks), and make tests pass.
  4. **Phase 6C (Mandatory Per-Batch Adversarial Gate)**: Invoke `crew-security` (starting with `git diff -- "*test*" "*spec*"` tamper check + spec/contract compliance, unhandled async/null/race bugs, security holes, structural over-engineering, 3 edge-case break attempts) and record every verdict via **`crew_record_review`**. If **`REJECT`**, Atlas transfers exact line numbers & fix instructions back to the owning Coder agent, re-runs tests, and re-reviews until **`PASS`**.
- **Dynamic Gates**: Destructive file ops, risky dependency installs, or imported skill script execution require explicit user approval.

## Phase 7 — Testing & Review
- **Agents**: `crew-tester` (full unit/integration/E2E suite execution + root-cause debugging/fixes) and `crew-security` (full adversarial cross-module code review + OWASP/dependency/secret audit + `performance-auditing` skill when perf-sensitive; 3 edge-case break tests, strict `PASS`/`REJECT` via `crew_record_review`).
- **Execution**: Run `scripts/parallel-qa-review.py` or parallel subagents. Any `crew-security` **`REJECT`** is transferred by Atlas back to the owning agent with exact line numbers & fixes until **`PASS`**.
- **Exit**: All unit/integration/E2E tests passing, `crew-security` records **`PASS`**, zero critical/high vulnerabilities, all findings resolved.

## Phase 8 — Deployment
- **Agents**: `crew-devops`, `crew-security` (config/CI/CD/secret/rollback edge-case gate), `crew-atlas`.
- **Actions**: Prepare Docker/CI/CD/hosting configs, verify `.env.example` and secret hygiene, run dry-run build/deploy checks, author `docs/08-deployment-checklist.md`. `crew-security` verifies zero hardcoded secrets, zero broken deploy/rollback edge cases, and zero over-engineered infra (`PASS`/`REJECT` via `crew_record_review` → transfer to `crew-devops`).
- **Mandatory Gate**: `production_deployment` — NEVER run live deploy commands until explicitly approved.

## Phase 9 — Documentation
- **Agents**: `crew-atlas` (+ owning specialists `crew-architect`/`crew-api`/`crew-frontend`/`crew-devops`), activating the `technical-documentation` skill.
- **Deliverables**: Verified `README.md`, setup/API guides, synchronized Mermaid diagrams, and `docs/09-completion-report.md`.
- **Exit**: Save final verified checkpoint and hand off to user.
