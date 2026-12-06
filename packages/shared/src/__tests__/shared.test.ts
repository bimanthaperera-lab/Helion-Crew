import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_CATALOG,
  LIFECYCLE_PHASES,
  resolveAgentId,
  evaluateCommandSafety,
  detectSecretsInText,
  detectTestWeakeningPatterns,
  isSensitiveFilePath,
  isTestFilePath,
  isRateLimitError,
} from '../index.js';

describe('shared catalog and safety rules', () => {
  it('registers exactly 11 unique core agents and resolves legacy 24-agent aliases', () => {
    assert.equal(AGENT_CATALOG.length, 11);
    const ids = new Set(AGENT_CATALOG.map((a) => a.id));
    assert.equal(ids.size, 11);
    assert.ok(ids.has('crew-reviewer'));
    const teams = new Set(AGENT_CATALOG.map((a) => a.team));
    assert.equal(teams.size, 4);
    assert.equal(LIFECYCLE_PHASES.length, 9);

    assert.equal(resolveAgentId('crew-debugger'), 'crew-tester');
    assert.equal(resolveAgentId('crew-code-reviewer'), 'crew-reviewer');
    assert.equal(resolveAgentId('crew-reviewer'), 'crew-reviewer');
    assert.equal(resolveAgentId('crew-mobile'), 'crew-frontend');
    assert.equal(resolveAgentId('crew-memory'), 'crew-atlas');
    assert.equal(resolveAgentId('crew-auditor'), 'crew-security');
    assert.equal(resolveAgentId('crew-api'), 'crew-api');
  });

  it('hard-blocks catastrophic commands and prompts on production deploy', () => {
    const rmMatch = evaluateCommandSafety('rm -rf /');
    assert.equal(rmMatch?.severity, 'deny');

    const forcePush = evaluateCommandSafety('git push origin main --force');
    assert.equal(forcePush?.severity, 'deny');

    const deployMatch = evaluateCommandSafety('vercel --prod');
    assert.equal(deployMatch?.severity, 'force_ask');
    assert.equal(deployMatch?.requiredGateType, 'production_deployment');

    const safeCmd = evaluateCommandSafety('npm test');
    assert.equal(safeCmd, null);
  });

  it('detects secret patterns and sensitive paths while allowing .env.example', () => {
    const fakeKey = 'AKIA' + '1234567890ABCDEF';
    assert.equal(detectSecretsInText(`token=${fakeKey}`)?.ruleId, 'secret-aws-key');
    assert.equal(detectSecretsInText('APP_PORT=3000'), null);

    assert.equal(isSensitiveFilePath('/proj/.env'), true);
    assert.equal(isSensitiveFilePath('/proj/.env.example'), false);
  });

  it('detects quota and rate-limit error strings', () => {
    assert.equal(isRateLimitError('MAX_TOKEN_BUDGET_EXCEEDED'), true);
    assert.equal(isRateLimitError('HTTP 429 rate limit exceeded'), true);
    assert.equal(isRateLimitError('TypeScript compilation error TS2322'), false);
  });

  it('detects test file paths and test-weakening patterns', () => {
    assert.equal(isTestFilePath('src/auth/auth.test.ts'), true);
    assert.equal(isTestFilePath('src/__tests__/billing.ts'), true);
    assert.equal(isTestFilePath('tests/test_invoice.py'), true);
    assert.equal(isTestFilePath('src/auth/auth.service.ts'), false);

    assert.equal(detectTestWeakeningPatterns('it.skip("handles auth", () => {})')?.ruleId, 'test-skip-js');
    assert.equal(detectTestWeakeningPatterns('@pytest.mark.skip\ndef test_x(): pass')?.ruleId, 'test-skip-py');
    assert.equal(detectTestWeakeningPatterns('expect(true).toBe(true);')?.ruleId, 'test-tautology');
    assert.equal(detectTestWeakeningPatterns('assert.equal(res.status, 200);'), null);
  });
});
