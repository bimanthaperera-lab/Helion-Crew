export interface SafetyMatch {
  severity: 'deny' | 'force_ask';
  ruleId: string;
  reason: string;
  requiredGateType?:
    | 'destructive_file_op'
    | 'risky_dependency_install'
    | 'skill_script_execution'
    | 'production_deployment';
}

interface PatternRule {
  ruleId: string;
  severity: 'deny' | 'force_ask';
  pattern: RegExp;
  reason: string;
  requiredGateType?:
    | 'destructive_file_op'
    | 'risky_dependency_install'
    | 'skill_script_execution'
    | 'production_deployment';
}

export const DANGEROUS_COMMAND_RULES: readonly PatternRule[] = [
  {
    ruleId: 'cmd-rm-rf-root',
    severity: 'deny',
    pattern: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(\/|\*|~|\$HOME|C:\\)/i,
    reason: 'Blocked catastrophic recursive delete command.',
  },
  {
    ruleId: 'cmd-win-format-disk',
    severity: 'deny',
    pattern: /\b(format\s+[a-z]:|diskpart|bcdedit|Remove-Item\s+.*-Recurse.*-Force\s+['"]?(C:\\|\/))/i,
    reason: 'Blocked destructive Windows disk/filesystem command.',
  },
  {
    ruleId: 'cmd-git-force-push',
    severity: 'deny',
    pattern: /\bgit\s+push\s+.*(--force\b|-f\b|--force-with-lease)/i,
    reason: 'Blocked git force push to prevent remote history loss.',
  },
  {
    ruleId: 'cmd-drop-database',
    severity: 'deny',
    pattern: /\bDROP\s+(DATABASE|SCHEMA)\b/i,
    reason: 'Blocked destructive SQL DROP DATABASE/SCHEMA statement.',
  },
  {
    ruleId: 'cmd-curl-pipe-shell',
    severity: 'deny',
    pattern: /\b(curl|wget)\b.*\|\s*(sh|bash|zsh|pwsh|powershell|iex)\b/i,
    reason: 'Blocked piping remote network script directly into a shell.',
  },
  {
    ruleId: 'cmd-prod-deploy',
    severity: 'force_ask',
    pattern:
      /\b(vercel\s+.*--prod|netlify\s+deploy\s+.*--prod|firebase\s+deploy|wrangler\s+deploy|terraform\s+apply|kubectl\s+apply|helm\s+upgrade|docker\s+push|npm\s+publish|flyctl\s+deploy|gcloud\s+run\s+deploy|aws\s+s3\s+sync.*--delete)\b/i,
    reason: 'Production deployment command requires explicit user approval.',
    requiredGateType: 'production_deployment',
  },
  {
    ruleId: 'cmd-destructive-git-reset',
    severity: 'force_ask',
    pattern: /\bgit\s+(reset\s+--hard|clean\s+-[a-zA-Z]*f)/i,
    reason: 'Destructive Git operation can discard uncommitted work.',
    requiredGateType: 'destructive_file_op',
  },
  {
    ruleId: 'cmd-risky-global-install',
    severity: 'force_ask',
    pattern: /\b(npm\s+(i|install)\s+.*(-g|--global)|pip\s+install\s+.*--break-system-packages|choco\s+install|winget\s+install)\b/i,
    reason: 'Global/system-level package installation requires user confirmation.',
    requiredGateType: 'risky_dependency_install',
  },
];

export const SECRET_PATTERNS: readonly { ruleId: string; label: string; pattern: RegExp }[] = [
  { ruleId: 'secret-aws-key', label: 'AWS Access Key ID', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { ruleId: 'secret-github-pat', label: 'GitHub Token', pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{30,}\b/ },
  { ruleId: 'secret-openai', label: 'OpenAI API Key', pattern: /\bsk-(proj-)?[A-Za-z0-9_-]{32,}\b/ },
  { ruleId: 'secret-stripe-live', label: 'Stripe Live Secret Key', pattern: /\bsk_live_[0-9a-zA-Z]{24,}\b/ },
  { ruleId: 'secret-gcp-api', label: 'Google API Key', pattern: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  {
    ruleId: 'secret-private-key',
    label: 'Private Key Material',
    pattern: /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/,
  },
];

export const SENSITIVE_FILE_PATTERNS: readonly RegExp[] = [
  /(^|[\\/])\.env(\.local|\.production|\.staging)?$/i,
  /(^|[\\/])id_(rsa|ed25519|ecdsa)$/i,
  /\.(pem|key|p12|pfx)$/i,
];

export const RATE_LIMIT_PATTERNS: readonly RegExp[] = [
  /MAX_TOKEN_BUDGET_EXCEEDED/i,
  /RESOURCE_EXHAUSTED/i,
  /\b429\b.*(rate|quota|limit|too many)/i,
  /(rate\s*limit|quota\s*exceeded|usage\s*limit|5[- ]?hour\s*limit|too\s*many\s*requests)/i,
];

export function evaluateCommandSafety(commandLine: string): SafetyMatch | null {
  for (const rule of DANGEROUS_COMMAND_RULES) {
    if (rule.pattern.test(commandLine)) {
      return {
        severity: rule.severity,
        ruleId: rule.ruleId,
        reason: rule.reason,
        requiredGateType: rule.requiredGateType,
      };
    }
  }
  return null;
}

export function detectSecretsInText(content: string): { ruleId: string; label: string } | null {
  for (const rule of SECRET_PATTERNS) {
    if (rule.pattern.test(content)) {
      return { ruleId: rule.ruleId, label: rule.label };
    }
  }
  return null;
}

export function isSensitiveFilePath(filePath: string): boolean {
  if (/\.env\.example$/i.test(filePath)) return false;
  return SENSITIVE_FILE_PATTERNS.some((re) => re.test(filePath));
}

export function isRateLimitError(text: string | undefined | null): boolean {
  if (!text) return false;
  return RATE_LIMIT_PATTERNS.some((re) => re.test(text));
}

export const TEST_FILE_PATTERNS: readonly RegExp[] = [
  /(^|[\\/])(__tests__|tests)[\\/].+\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|cs)$/i,
  /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs|py)$/i,
  /_test\.(go|py|rs)$/i,
  /(^|[\\/])test_[^\\/]+\.py$/i,
];

export const TEST_WEAKENING_PATTERNS: readonly { ruleId: string; label: string; pattern: RegExp }[] = [
  {
    ruleId: 'test-skip-js',
    label: 'skipped test block (.skip / xit / xdescribe)',
    pattern: /\b(it|test|describe|suite)\.skip\s*\(|\b(xit|xtest|xdescribe)\s*\(/,
  },
  {
    ruleId: 'test-skip-py',
    label: 'skipped Python test (@pytest.mark.skip / unittest.skip)',
    pattern: /@(pytest\.mark\.(skip|skipif|xfail)|unittest\.skip)\b/,
  },
  {
    ruleId: 'test-tautology',
    label: 'trivial always-true assertion',
    pattern: /\b(expect\s*\(\s*true\s*\)\s*\.\s*(toBe|toEqual|toStrictEqual)\s*\(\s*true\s*\)|assert\.(ok|equal)\s*\(\s*true\s*(,\s*true\s*)?\))/,
  },
];

export function isTestFilePath(filePath: string): boolean {
  return TEST_FILE_PATTERNS.some((re) => re.test(filePath));
}

export function detectTestWeakeningPatterns(content: string): { ruleId: string; label: string } | null {
  for (const rule of TEST_WEAKENING_PATTERNS) {
    if (rule.pattern.test(content)) {
      return { ruleId: rule.ruleId, label: rule.label };
    }
  }
  return null;
}

export function isImportedSkillScriptCommand(commandLine: string): boolean {
  return /(skills-registry[\\/]|skills[\\/]ext-[a-z0-9-]+[\\/]scripts[\\/])/i.test(commandLine);
}
