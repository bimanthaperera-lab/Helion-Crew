# 9-Phase Software Development Lifecycle Playbook (10 Core Agents)

Execute phases sequentially while running independent specialist tasks in parallel within each phase.

## Phase 1 — Idea Analysis
- **Agents**: `crew-atlas`, `crew-sherlock`.
- **Deliverable**: `docs/01-idea-brief.md` (core problem, domain research, target personas, MVP objectives, scope boundaries, risks).
- **Exit**: Clarify critical ambiguities with the user before advancing.

## Phase 2 — Requirements Engineering
- **Agents**: `crew-sherlock`, `crew-atlas` (approval risk brief).
- **Deliverable**: `docs/02-requirements.md` (SRS: functional requirements, non-functional requirements, user stories, MoSCoW priority, testable acceptance criteria).
- **Mandatory Gate**: `final_requirements` — call `crew_request_approval` and pause for user sign-off.

## Phase 3 — System Architecture
- **Agents**: `crew-architect`, `crew-data` (if stateful), `crew-security`.
- **Deliverables**: `docs/03-architecture.md` (tech stack, system architecture, API contracts, Mermaid architecture/sequence diagrams), `docs/03-db-schema.md` (schema + Mermaid ERD), `docs/03-security-model.md`.
- **Mandatory Gates**: `tech_stack`, `architecture`, and (if database used) `database_structure`. Log decisions via `crew_log_decision`.

## Phase 4 — UI/UX Design
- **Skip Condition**: Skip via `crew_set_phase(..., skipPhases=[4])` for pure CLI, backend API, or headless libraries.
- **Agents**: `crew-pixel` (+ activate `interactive-prototyping` skill when clickable prototype is needed).
- **Deliverables**: `docs/04-user-flows.md`, `docs/04-ux-specs.md`, `docs/04-design-system.md`, optional clickable prototype.
- **Mandatory Gate**: `major_design_change`.

## Phase 5 — Development Planning
- **Agents**: `crew-architect`, `crew-atlas`.
- **Actions**: Break approved specs into dependency-ordered atomic DAG tasks (`crew_create_task`) + `docs/05-dev-plan.md`. Save a `phase_boundary` checkpoint via `crew_create_checkpoint`.

## Phase 6 — Implementation
- **Agents**: Subset of `crew-data`, `crew-api` (+ `third-party-integrations` skill if needed), `crew-frontend` (+ `mobile-development` skill if mobile), `crew-devops` (+ `crew-tester` on failures).
- **Execution**: Pull parallel-ready batches via `crew_get_ready_tasks`. Run independent modules concurrently via `invoke_subagent` (`Workspace="share"`/`"branch"`) or `scripts/parallel-implement.py`.
- **Dynamic Gates**: Destructive file ops, risky dependency installs, or imported skill script execution require explicit user approval.

## Phase 7 — Testing & Review
- **Agents**: `crew-tester` (unit/integration/E2E testing + root-cause debugging/fixes) and `crew-security` (security vulnerability review + code audit + `performance-auditing` skill when perf-sensitive).
- **Execution**: Run `scripts/parallel-qa-review.py` or parallel subagents.
- **Exit**: All tests passing, zero critical/high vulnerabilities, code audit findings resolved.

## Phase 8 — Deployment
- **Agents**: `crew-devops`, `crew-security`, `crew-atlas`.
- **Actions**: Prepare Docker/CI/CD/hosting configs, verify `.env.example` and secret hygiene, run dry-run build/deploy checks, author `docs/08-deployment-checklist.md`.
- **Mandatory Gate**: `production_deployment` — NEVER run live deploy commands until explicitly approved.

## Phase 9 — Documentation
- **Agents**: `crew-atlas` (+ owning specialists `crew-architect`/`crew-api`/`crew-frontend`/`crew-devops`), activating the `technical-documentation` skill.
- **Deliverables**: Verified `README.md`, setup/API guides, synchronized Mermaid diagrams, and `docs/09-completion-report.md`.
- **Exit**: Save final verified checkpoint and hand off to user.
