---
name: technical-documentation
description: >-
  On-demand specialist skill for developer documentation, README setup guides,
  API references, synchronized Mermaid architecture/ERD diagrams, ADRs, and
  final project completion reports. Activate during Phase 9 or checkpoints.
---

# Technical Documentation & Knowledge Specialist Skill

Preserved specialist knowledge from the former `crew-writer`, `crew-diagram`, and `crew-memory` agents, activated on demand by Atlas, Architect, and owning developers during Phase 9 and major handoffs.

## Responsibilities & Execution Standards
1. **Verified `README.md`**: Author clear project overview, prerequisites, quick-start setup, scripts, environment variable reference (`.env.example`), architecture summary, and deployment guide—verify every command and file path against the actual codebase.
2. **Synchronized Mermaid Diagrams**: Keep `flowchart`, `sequenceDiagram`, `erDiagram`, and `stateDiagram-v2` diagrams aligned with final code. Always quote labels containing parentheses/brackets/slashes and never embed HTML tags.
3. **API & Operations Reference**: Document implemented endpoints, schemas, auth requirements, CLI flags, and troubleshooting steps based strictly on implemented code.
4. **Completion Report & ADR Synthesis**: Compile `docs/09-completion-report.md` summarizing delivered requirements, test/security/performance verification outputs, `.ai-dev-crew/decisions.md` ADRs, and follow-up items, then finalize with `crew_create_checkpoint`.
