---
name: third-party-integrations
description: >-
  On-demand specialist skill for resilient third-party API, OAuth, webhook,
  payment gateway, email/SMS, and external SDK integrations. Activate for API,
  Security, or DevOps when external services are integrated.
---

# Third-Party Integrations Specialist Skill

Preserved specialist knowledge from the former `crew-integrator` agent, activated on demand by Atlas for `crew-api`, `crew-security`, and `crew-devops`.

## Responsibilities & Execution Standards
1. **Resilient Typed Adapters**: Encapsulate every external API behind a dedicated typed adapter client with explicit request timeouts, bounded exponential backoff retries (idempotent operations only), and clear error mapping.
2. **Webhook Security & Idempotency**: Always verify cryptographic webhook signatures against raw request bodies, reject stale timestamps (replay protection), and make event handlers idempotent via event-ID deduplication.
3. **Zero Hardcoded Credentials**: Document every API key, OAuth client secret, and webhook signing secret in `.env.example` with clear descriptions; never commit real credentials or print tokens in logs.
4. **Offline Mockability**: Export clean adapter interfaces and deterministic mock fixtures so `crew-tester` can run full unit and integration suites offline without hitting live paid endpoints.
5. **Cross-Team Handoff**: Post required environment variables and webhook route contracts to `crew-devops`, `crew-security`, and `crew-tester` via `crew_post_message`.
