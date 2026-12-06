# Dynamic 11-Core-Agent Team Selection Matrix

Select the smallest effective subset of the **11 core agents** via `crew_select_team`, always keeping `crew-tester` (strict Test-First TDD unit & integration tests from locked Phase 3 contracts) and `crew-reviewer` (phase-by-phase adversarial `PASS`/`REJECT` code reviewer) active, and activate built-in on-demand specialist skills only when required.

| Project Archetype | Active Core Agents | Inactive Core Agents | On-Demand Specialist Skills |
| :--- | :--- | :--- | :--- |
| **Full-Stack Web SaaS** | `crew-atlas`, `crew-sherlock`, `crew-architect`, `crew-pixel`, `crew-data`, `crew-api`, `crew-frontend`, `crew-tester`, `crew-reviewer`, `crew-security`, `crew-devops` | *(none)* | `third-party-integrations` (if OAuth/payments/webhooks), `interactive-prototyping` (optional), `performance-auditing` (if perf-sensitive), `technical-documentation` (Phase 9) |
| **Frontend / Static Web App** | `crew-atlas`, `crew-sherlock`, `crew-architect`, `crew-pixel`, `crew-frontend`, `crew-tester`, `crew-reviewer`, `crew-security`, `crew-devops` | `crew-data`, `crew-api` | `interactive-prototyping` (optional), `performance-auditing`, `technical-documentation` |
| **Backend API / Microservice** | `crew-atlas`, `crew-sherlock`, `crew-architect`, `crew-data`, `crew-api`, `crew-tester`, `crew-reviewer`, `crew-security`, `crew-devops` | `crew-pixel`, `crew-frontend` | `third-party-integrations` (if external APIs), `performance-auditing`, `technical-documentation` |
| **Mobile App (+ Backend)** | `crew-atlas`, `crew-sherlock`, `crew-architect`, `crew-pixel`, `crew-data`, `crew-api`, `crew-frontend`, `crew-tester`, `crew-reviewer`, `crew-security`, `crew-devops` | *(none; skip `crew-data`/`crew-api` if offline-only)* | **`mobile-development`** (assigned to `crew-frontend` & `crew-architect`), `third-party-integrations`, `technical-documentation` |
| **CLI Tool / SDK / Library** | `crew-atlas`, `crew-sherlock`, `crew-architect`, `crew-api`, `crew-tester`, `crew-reviewer`, `crew-security` (+ `crew-devops` if publishing) | `crew-pixel`, `crew-data`, `crew-frontend` | `performance-auditing` (optional), `technical-documentation` |
