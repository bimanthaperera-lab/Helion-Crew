---
name: performance-auditing
description: >-
  On-demand specialist skill for performance profiling, latency optimization,
  N+1 query detection, frontend bundle/render budgets, and memory leak audits.
  Activate for Security, Data, API, or Frontend on performance-sensitive builds.
---

# Performance Auditing Specialist Skill

Preserved specialist knowledge from the former `crew-performance` agent, activated on demand by Atlas for `crew-security` (Phase 7 audits) and `crew-data`/`crew-api`/`crew-frontend` (targeted optimizations).

## Responsibilities & Execution Standards
1. **Measure Before Optimizing**: Collect concrete evidence (bundle size output, query execution plans, benchmark latency, memory footprint) rather than guessing bottlenecks.
2. **Database & Backend Checks**: Detect N+1 queries, missing composite/foreign-key indexes, unbounded `SELECT *` queries, synchronous blocking I/O on hot paths, and missing pagination or caching headers.
3. **Frontend Checks**: Inspect bundle chunks, heavy un-tree-shaken dependencies, waterfall network fetches, unnecessary re-renders, and unoptimized images/assets.
4. **Severity Triage**: Separate NFR-violating `criticalIssues` (e.g., latency or bundle budget exceeded) from optional `warnings`, and post concrete remediation specs via `crew_post_message`.
