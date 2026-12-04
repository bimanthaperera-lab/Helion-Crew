---
name: mobile-development
description: Cross-platform iOS/Android patterns (React Native, Expo, Flutter), navigation, secure storage, and offline sync.
---

# Mobile Development Specialist Skill

Preserved specialist knowledge from the former `crew-mobile` agent, activated on demand by Atlas for `crew-frontend` and `crew-architect` whenever a project targets iOS/Android.

## Responsibilities & Execution Standards
1. **Navigation & Architecture**: Implement predictable mobile navigation stacks (tabs, drawers, deep links, modal flows) aligned with `docs/03-architecture.md` and `docs/04-design-system.md`.
2. **Platform Ergonomics**: Respect safe-area insets, minimum 44x44pt touch targets, keyboard avoidance, pull-to-refresh, and foreground/background app lifecycle transitions.
3. **Offline Resilience & Storage**: Store auth tokens exclusively in secure platform storage (Keychain / Keystore / SecureStore—never plain AsyncStorage). Implement retry/backoff and optimistic or queued offline state where required.
4. **API Coordination**: Coordinate pagination, payload sizing, and push/auth flows with `crew-api` via `crew_post_message`.
5. **Verification**: Document required OS permissions (camera, location, notifications), write component/unit tests, and verify mobile TypeScript/build checks pass cleanly.
