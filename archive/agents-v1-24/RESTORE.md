# Archive: Original 24-Agent AI Dev Crew (v1)

This directory preserves verbatim backups of all **24 original specialist agent definitions** (`crew-*.md`) and the original TypeScript catalog (`agents-v1-24.ts`) prior to the optimization into **10 core agents + 5 reusable on-demand specialist skills**.

## How to Restore the Original 24-Agent Team
If you ever want to revert back to the 24-agent roster:
1. Copy all `crew-*.md` files from this folder back into `plugin-assets/agents/`.
2. Restore `agents-v1-24.ts` into `packages/shared/src/agents.ts`.
3. Update `scripts/validate-plugin.mjs` expected agent count from `10` back to `24`.
4. Run `npm run build && npm run test && npm run install:plugin`.
