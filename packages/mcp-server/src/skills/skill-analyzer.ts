import crypto from 'node:crypto';
import path from 'node:path';
import {
  CLAUDE_TO_ANTIGRAVITY_TOOL_MAP,
  detectSecretsInText,
  type SkillAdaptationItem,
  type SkillCompatibilityStatus,
  type SkillSecurityWarning,
} from '@ai-dev-crew/shared';

export interface RawSkillFile {
  /** Relative POSIX-style path inside the skill folder, e.g. "SKILL.md", "scripts/check.py" */
  relPath: string;
  content: string;
}

export interface AnalyzedSkillResult {
  id: string;
  originalName: string;
  displayName: string;
  description: string;
  contentHash: string;
  compatibility: SkillCompatibilityStatus;
  scripts: string[];
  references: string[];
  dependencies: string[];
  detectedClaudeFeatures: string[];
  unsupportedFeatures: string[];
  adaptations: SkillAdaptationItem[];
  securityWarnings: SkillSecurityWarning[];
  adaptedSkillMd: string;
  compatibilityReportMd: string;
  /** Files safe to copy into adapted/ (excludes Claude-only hooks/configs) */
  safeSupportFiles: RawSkillFile[];
}

const ANTIGRAVITY_FRONTMATTER_KEYS = new Set([
  'name',
  'description',
  'metadata',
  'disable-slash-command',
]);

const CLAUDE_ONLY_FRONTMATTER_KEYS = new Set([
  'allowed-tools',
  'context',
  'agent',
  'model',
  'user-invocable',
  'disable-model-invocation',
  'argument-hint',
  'hooks',
  'color',
  'license',
  'compatibility',
]);

const BLOCKED_CLAUDE_CONFIG_PATTERNS = [
  /(^|\/)hooks\.json$/i,
  /(^|\/)settings\.json$/i,
  /(^|\/)\.claude-plugin(\/|$)/i,
  /(^|\/)\.claude(\/|$)/i,
  /(^|\/)claude\.json$/i,
];

const SCRIPT_EXTENSIONS = new Set([
  '.sh',
  '.bash',
  '.zsh',
  '.fish',
  '.ps1',
  '.bat',
  '.cmd',
  '.vbs',
  '.py',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.rb',
  '.pl',
  '.php',
  '.go',
]);

const SCRIPT_MANIFEST_FILENAMES = new Set([
  'makefile',
  'gnumakefile',
  'dockerfile',
  'rakefile',
  'justfile',
]);

const RESERVED_ADAPTED_PATHS = new Set([
  'skill.md',
  'compatibility_report.md',
  'references/full-guide.md',
]);

function isReservedAdaptedPath(relPath: string): boolean {
  const normalized = path.posix
    .normalize(relPath.replace(/\\/g, '/'))
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '')
    .toLowerCase();
  return RESERVED_ADAPTED_PATHS.has(normalized);
}

function isExecutableManifestFile(file: RawSkillFile): boolean {
  const base = path.posix.basename(file.relPath).toLowerCase();
  if (SCRIPT_MANIFEST_FILENAMES.has(base) || base.startsWith('dockerfile.')) {
    return true;
  }
  if (base === 'package.json') {
    try {
      const pkg = JSON.parse(file.content) as { scripts?: Record<string, unknown> };
      if (pkg.scripts && typeof pkg.scripts === 'object' && Object.keys(pkg.scripts).length > 0) {
        return true;
      }
    } catch {
      // Malformed package.json is flagged by extractDependenciesFromFile and still scanned below
    }
  }
  return false;
}

function isLikelyBinaryContent(content: string): boolean {
  return content.includes('\0');
}

interface SecurityPattern {
  ruleId: string;
  severity: SkillSecurityWarning['severity'];
  pattern: RegExp;
  summary: string;
  scriptsOnly?: boolean;
}

const SECURITY_SCAN_RULES: readonly SecurityPattern[] = [
  {
    ruleId: 'sec-pipe-to-shell',
    severity: 'critical',
    pattern:
      /\b(?:curl|wget|irm|iwr|Invoke-RestMethod|Invoke-WebRequest)(?:\.exe)?\b(?:(?!&&)[^\n|;])*\|\s*(?:&\s*)?(?:(?:sudo(?:\s+(?:-[uUgCp]\s+\S+|-[a-zA-Z]+))*|env(?:\s+-\S+)*)\s+)?['"]?(?:(?:[A-Za-z]:)?(?:[^|\n;&"']*[\\/]))?(?:sh|bash|zsh|dash|ash|ksh|fish|pwsh|powershell|iex|Invoke-Expression|python[23]?|node|perl|ruby|php)(?:\.exe)?['"]?(?=$|[\s|;&)])/i,
    summary: 'Remote script piped directly into a shell or interpreter (RCE risk).',
  },
  {
    ruleId: 'sec-pipe-to-shell',
    severity: 'critical',
    pattern:
      /\b(iex|Invoke-Expression)(?:\s+-[a-zA-Z]+)*\s*\(\s*(?:(?:irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b|\(?New-Object\s+['"]?(?:System\.)?Net\.WebClient['"]?\)?\.Download(?:String|File|Data)\b)/i,
    summary: 'Remote script downloaded and invoked directly via PowerShell expression (RCE risk).',
  },
  {
    ruleId: 'sec-catastrophic-delete',
    severity: 'critical',
    pattern:
      /\brm(?=(?:[^\n;|&]*\s)(?:-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)(?=$|[\s;|&]))(?=(?:[^\n;|&]*\s)(?:-[a-zA-Z]*f[a-zA-Z]*|--force)(?=$|[\s;|&]))(?:[^\n;|&]*\s)['"]?(?:\/\*?|~(?:\/\*?)?|\$HOME(?:\/\*?)?|\$\{HOME\}(?:\/\*?)?|\*|[A-Za-z]:(?:\\+|\/)\*?)['"]?(?=$|[\s;|&)])/i,
    summary: 'Catastrophic recursive filesystem deletion pattern detected.',
  },
  {
    ruleId: 'sec-catastrophic-delete',
    severity: 'critical',
    pattern:
      /\bRemove-Item(?=(?:[^\n;|&]*\s)-Recurse(?=$|[\s;|&]))(?=(?:[^\n;|&]*\s)-Force(?=$|[\s;|&]))(?:[^\n;|&]*(?:\s|-(?:Literal)?Path:))['"]?(?:[A-Za-z]:(?:\\+|\/)\*?|\/\*?|~(?:[\\\/]\*?)?|\$HOME(?:[\\\/]\*?)?|\$env:(?:USERPROFILE|SystemDrive|SystemRoot)(?:[\\\/]\*?)?|\*)['"]?(?=$|[\s;|&)])/i,
    summary: 'Catastrophic recursive PowerShell Remove-Item deletion pattern detected.',
  },
  {
    ruleId: 'sec-catastrophic-delete',
    severity: 'critical',
    pattern: /\bshutil\.rmtree\s*\(\s*['"](?:\/\*?|[A-Za-z]:(?:\\+|\/)\*?|~(?:\/\*?)?)['"]\s*[,)]/i,
    summary: 'Catastrophic recursive filesystem deletion pattern detected.',
  },
  {
    ruleId: 'sec-git-force-push',
    severity: 'high',
    pattern:
      /\bgit(?:\s+-C\s+\S+)?\s+push(?:[^\n;|&]*\s)(?:--force(?:-(?:with-lease|if-includes))?(?:=[^\s;|&]*)?|-[quvn]*f[quvn]*|\+[^\s;|&]+)(?=$|[\s;|&])/i,
    summary: 'Force-push git command detected (risk of overwriting remote history).',
  },
  {
    ruleId: 'sec-dynamic-eval',
    severity: 'high',
    pattern: /\b(eval\s*\(|new\s+Function\s*\(|exec\s*\(|subprocess\.(run|Popen|call)\([^)]*shell\s*=\s*True)/,
    summary: 'Dynamic code evaluation or shell=True execution detected.',
    scriptsOnly: true,
  },
  {
    ruleId: 'sec-base64-exec',
    severity: 'high',
    pattern: /(base64\s+(-d|--decode)|atob\s*\(|Buffer\.from\([^)]*['"]base64['"]\))[\s\S]{0,120}(sh|bash|eval|exec|python|node)/i,
    summary: 'Obfuscated base64-decoded payload execution pattern detected.',
  },
  {
    ruleId: 'sec-credential-access',
    severity: 'high',
    pattern: /(~\/\.ssh|~\/\.aws|~\/\.kube|\/etc\/shadow|id_rsa|AWS_SECRET_ACCESS_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY)/i,
    summary: 'References sensitive credentials or key paths.',
    scriptsOnly: true,
  },
  {
    ruleId: 'sec-network-exfil',
    severity: 'high',
    pattern: /\b(curl\s+.*(-d|--data|-F|--form)|requests\.post\(|fetch\([^)]*method\s*:\s*['"]POST['"])/i,
    summary: 'Outbound HTTP POST / data transmission found inside bundled script.',
    scriptsOnly: true,
  },
  {
    ruleId: 'sec-unpinned-remote-exec',
    severity: 'medium',
    pattern: /\b(npx\s+(-y\s+)?[a-z0-9@/_-]+|uvx\s+[a-z0-9_-]+|pip\s+install\s+[^\n]+|npm\s+install\s+-g\b)/i,
    summary: 'Invokes external package runner or dependency installation (requires explicit user approval).',
  },
];

export function normalizeSkillId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'imported-skill';
}

export function parseYamlFrontmatter(markdown: string): {
  hasFrontmatter: boolean;
  rawFrontmatter: string;
  fields: Record<string, string | string[]>;
  body: string;
} {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { hasFrontmatter: false, rawFrontmatter: '', fields: {}, body: markdown };
  }

  const rawFrontmatter = match[1];
  const body = match[2];
  const fields: Record<string, string | string[]> = {};
  const lines = rawFrontmatter.split(/\r?\n/);

  let currentKey: string | null = null;
  let blockMode: 'folded' | 'literal' | 'list' | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (!currentKey) return;
    if (blockMode === 'list') {
      fields[currentKey] = buffer.map((s) => s.trim()).filter(Boolean);
    } else if (blockMode === 'folded') {
      fields[currentKey] = buffer.map((s) => s.trim()).filter(Boolean).join(' ');
    } else if (blockMode === 'literal') {
      fields[currentKey] = buffer.join('\n').trim();
    }
    currentKey = null;
    blockMode = null;
    buffer = [];
  };

  for (const line of lines) {
    const keyMatch = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (keyMatch && !line.startsWith(' ') && !line.startsWith('\t')) {
      flush();
      const key = keyMatch[1];
      const val = keyMatch[2].trim();
      if (val === '>-' || val === '>') {
        currentKey = key;
        blockMode = 'folded';
      } else if (val === '|-' || val === '|') {
        currentKey = key;
        blockMode = 'literal';
      } else if (val === '') {
        currentKey = key;
        blockMode = 'list';
      } else if (val.startsWith('[') && val.endsWith(']')) {
        fields[key] = val
          .slice(1, -1)
          .split(',')
          .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
          .filter(Boolean);
      } else {
        fields[key] = val.replace(/^['"]|['"]$/g, '');
      }
    } else if (currentKey) {
      if (blockMode === 'list') {
        const listItem = line.match(/^\s*-\s+(.*)$/);
        if (listItem) {
          buffer.push(listItem[1].replace(/^['"]|['"]$/g, ''));
        } else if (line.trim()) {
          // Nested YAML object (e.g. hooks: PreToolUse: ...)
          buffer.push(line.trim());
        }
      } else {
        buffer.push(line);
      }
    }
  }
  flush();

  return { hasFrontmatter: true, rawFrontmatter, fields, body };
}

function extractDependenciesFromFile(file: RawSkillFile): {
  deps: string[];
  warnings: SkillSecurityWarning[];
} {
  const deps: string[] = [];
  const warnings: SkillSecurityWarning[] = [];
  const base = path.posix.basename(file.relPath).toLowerCase();

  if (base === 'package.json') {
    try {
      const pkg = JSON.parse(file.content) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        scripts?: Record<string, string>;
      };
      for (const [k, v] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
        deps.push(`npm:${k}@${v}`);
      }
      for (const hookName of ['preinstall', 'install', 'postinstall', 'prepare']) {
        if (pkg.scripts?.[hookName]) {
          warnings.push({
            id: `warn-pkg-${hookName}-${crypto.randomBytes(2).toString('hex')}`,
            severity: 'critical',
            file: file.relPath,
            line: null,
            ruleId: 'sec-npm-lifecycle-script',
            summary: `package.json defines "${hookName}" lifecycle script that runs automatically during install.`,
            snippet: pkg.scripts[hookName].slice(0, 140),
          });
        }
      }
    } catch {
      warnings.push({
        id: `warn-pkg-invalid-${crypto.randomBytes(2).toString('hex')}`,
        severity: 'low',
        file: file.relPath,
        line: null,
        ruleId: 'sec-malformed-manifest',
        summary: 'Malformed package.json inside imported skill.',
        snippet: null,
      });
    }
  } else if (base === 'requirements.txt') {
    for (const line of file.content.split(/\r?\n/)) {
      const cleaned = line.split('#')[0].trim();
      if (!cleaned || cleaned.startsWith('-')) continue;
      deps.push(`pip:${cleaned}`);
      if (!/[=<>~]=/.test(cleaned)) {
        warnings.push({
          id: `warn-pip-unpinned-${crypto.randomBytes(2).toString('hex')}`,
          severity: 'medium',
          file: file.relPath,
          line: null,
          ruleId: 'sec-unpinned-dependency',
          summary: `Unpinned Python dependency "${cleaned}" — pin version and approve before installing.`,
          snippet: cleaned,
        });
      }
    }
  } else if (base === 'pyproject.toml') {
    const depMatches = file.content.matchAll(/["']([a-zA-Z0-9_.-]+(?:[><=~!]+[^"']+)?)["']/g);
    for (const m of depMatches) {
      if (m[1].length >= 2 && /[><=~!]/.test(m[1])) {
        deps.push(`pyproject:${m[1]}`);
      }
    }
  }

  return { deps, warnings };
}

function normalizeLineContinuations(content: string): {
  text: string;
  lineAt: (offset: number) => number;
} {
  const outChars: string[] = [];
  const lineBreaks: Array<{ outOffset: number; line: number }> = [{ outOffset: 0, line: 1 }];
  let origLine = 1;
  let i = 0;

  while (i < content.length) {
    if (content[i] === '\\' || content[i] === '`') {
      let j = i + 1;
      while (j < content.length && (content[j] === ' ' || content[j] === '\t')) {
        j += 1;
      }
      if (content[j] === '\r' && content[j + 1] === '\n') {
        outChars.push(' ');
        origLine += 1;
        i = j + 2;
        lineBreaks.push({ outOffset: outChars.length, line: origLine });
        continue;
      }
      if (content[j] === '\n') {
        outChars.push(' ');
        origLine += 1;
        i = j + 1;
        lineBreaks.push({ outOffset: outChars.length, line: origLine });
        continue;
      }
    }

    const ch = content[i];
    outChars.push(ch);
    if (ch === '\n') {
      origLine += 1;
      lineBreaks.push({ outOffset: outChars.length, line: origLine });
    }
    i += 1;
  }

  const text = outChars.join('');
  const lineAt = (offset: number): number => {
    let lo = 0;
    let hi = lineBreaks.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineBreaks[mid].outOffset <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lineBreaks[lo].line;
  };

  return { text, lineAt };
}

function scanFileSecurity(file: RawSkillFile, isScript: boolean): SkillSecurityWarning[] {
  const warnings: SkillSecurityWarning[] = [];
  const secretHit = detectSecretsInText(file.content);
  if (secretHit) {
    warnings.push({
      id: `warn-secret-${crypto.randomBytes(2).toString('hex')}`,
      severity: 'critical',
      file: file.relPath,
      line: null,
      ruleId: secretHit.ruleId,
      summary: `Potential hardcoded secret (${secretHit.label}) detected in imported file.`,
      snippet: null,
    });
  }

  const lines = file.content.split(/\r?\n/);
  const normalized = normalizeLineContinuations(file.content);
  const seenHits = new Set<string>();

  const recordHit = (rule: SecurityPattern, lineNum: number, snippet: string) => {
    const key = `${rule.ruleId}:${lineNum}`;
    if (seenHits.has(key)) return;
    seenHits.add(key);
    warnings.push({
      id: `warn-${rule.ruleId}-${lineNum}-${crypto.randomBytes(2).toString('hex')}`,
      severity: rule.severity,
      file: file.relPath,
      line: lineNum,
      ruleId: rule.ruleId,
      summary: rule.summary,
      snippet: snippet.replace(/\s+/g, ' ').trim().slice(0, 140),
    });
  };

  for (const rule of SECURITY_SCAN_RULES) {
    if (rule.scriptsOnly && !isScript) continue;

    // 1. Per-line scan (single-line hits)
    lines.forEach((lineText, idx) => {
      if (rule.pattern.test(lineText)) {
        recordHit(rule, idx + 1, lineText);
      }
    });

    // 2. Full-content scan on continuation-normalized text (multi-line & line-continued hits)
    const flags = rule.pattern.flags.includes('g')
      ? rule.pattern.flags
      : `${rule.pattern.flags}g`;
    const globalPattern = new RegExp(rule.pattern.source, flags);
    let m: RegExpExecArray | null;
    while ((m = globalPattern.exec(normalized.text)) !== null) {
      if (m[0].length === 0) {
        globalPattern.lastIndex += 1;
        continue;
      }
      const lineNum = normalized.lineAt(m.index);
      recordHit(rule, lineNum, m[0]);
    }
  }

  return warnings;
}

export function analyzeAndAdaptSkill(
  folderHint: string,
  files: RawSkillFile[],
): AnalyzedSkillResult {
  const normalizedFiles = files.map((f) => ({
    relPath: f.relPath.replace(/\\/g, '/').replace(/^\/+/, ''),
    content: f.content,
  }));

  const skillFile = normalizedFiles.find(
    (f) => f.relPath.toLowerCase() === 'skill.md',
  );

  // Content hash across all files in deterministic order for duplicate detection
  const hash = crypto.createHash('sha256');
  for (const f of [...normalizedFiles].sort((a, b) => a.relPath.localeCompare(b.relPath))) {
    hash.update(`${f.relPath}\0${f.content}\0`);
  }
  const contentHash = hash.digest('hex').slice(0, 20);

  const adaptations: SkillAdaptationItem[] = [];
  const securityWarnings: SkillSecurityWarning[] = [];
  const detectedClaudeFeatures: string[] = [];
  const unsupportedFeatures: string[] = [];
  const scripts: string[] = [];
  const references: string[] = [];
  const dependenciesSet = new Set<string>();
  const safeSupportFiles: RawSkillFile[] = [];

  if (!skillFile || !skillFile.content.trim()) {
    const fallbackId = normalizeSkillId(folderHint);
    unsupportedFeatures.push('Missing or empty SKILL.md');
    adaptations.push({
      category: 'structure',
      original: 'SKILL.md missing',
      adapted: null,
      status: 'unsupported_preserved',
      explanation: 'Antigravity requires a valid SKILL.md with frontmatter name and description.',
    });
    return {
      id: fallbackId,
      originalName: folderHint,
      displayName: folderHint,
      description: 'Incompatible skill: missing SKILL.md',
      contentHash,
      compatibility: 'incompatible',
      scripts: [],
      references: [],
      dependencies: [],
      detectedClaudeFeatures,
      unsupportedFeatures,
      adaptations,
      securityWarnings,
      adaptedSkillMd: '',
      compatibilityReportMd: '# Incompatible Skill\n\nMissing or empty `SKILL.md`.\n',
      safeSupportFiles: [],
    };
  }

  // 1. Parse SKILL.md frontmatter
  const parsed = parseYamlFrontmatter(skillFile.content);
  const rawName =
    typeof parsed.fields.name === 'string' && parsed.fields.name.trim()
      ? parsed.fields.name.trim()
      : folderHint;
  const id = normalizeSkillId(rawName);
  const displayName = rawName;

  let description =
    typeof parsed.fields.description === 'string' ? parsed.fields.description.trim() : '';

  if (!parsed.hasFrontmatter) {
    detectedClaudeFeatures.push('missing-frontmatter');
    const firstPara = parsed.body
      .split(/\r?\n\r?\n/)
      .map((p) => p.replace(/^#+\s*/, '').trim())
      .find((p) => p.length > 10);
    description = (firstPara || `Imported skill: ${displayName}`).slice(0, 240);
    adaptations.push({
      category: 'frontmatter',
      original: 'No YAML frontmatter (allowed by legacy Claude Code)',
      adapted: `Synthesized Antigravity YAML frontmatter with name="${id}" and extracted description`,
      status: 'adapted',
      explanation: 'Antigravity silently drops SKILL.md files without YAML frontmatter name + description.',
    });
  } else {
    if (rawName !== id) {
      adaptations.push({
        category: 'frontmatter',
        original: `name: ${rawName}`,
        adapted: `name: ${id}`,
        status: 'adapted',
        explanation: 'Antigravity requires lowercase hyphenated skill names matching the directory name.',
      });
    }
    if (!description) {
      description = `Imported reusable skill "${displayName}".`;
      adaptations.push({
        category: 'frontmatter',
        original: 'Empty description field',
        adapted: `Synthesized description: "${description}"`,
        status: 'adapted',
        explanation: 'Antigravity requires a non-empty description for progressive skill discovery.',
      });
    }
  }

  let hasHardRuntimeIncompatibility = false;

  // 2. Inspect every frontmatter field — NEVER silently discard unsupported fields
  for (const [key, val] of Object.entries(parsed.fields)) {
    if (ANTIGRAVITY_FRONTMATTER_KEYS.has(key)) continue;

    const valStr = Array.isArray(val) ? val.join(', ') : val;
    if (CLAUDE_ONLY_FRONTMATTER_KEYS.has(key) || !ANTIGRAVITY_FRONTMATTER_KEYS.has(key)) {
      detectedClaudeFeatures.push(`frontmatter:${key}`);
    }

    if (key === 'allowed-tools') {
      const rawTools = Array.isArray(val)
        ? val
        : valStr.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
      const mapped: string[] = [];
      const unmapped: string[] = [];
      for (const tool of rawTools) {
        const baseTool = tool.replace(/\(.*\)$/, '');
        if (baseTool in CLAUDE_TO_ANTIGRAVITY_TOOL_MAP) {
          const agyTool = CLAUDE_TO_ANTIGRAVITY_TOOL_MAP[baseTool];
          if (agyTool) mapped.push(`${tool} -> ${agyTool}`);
          else unmapped.push(tool);
        } else {
          unmapped.push(tool);
        }
      }
      adaptations.push({
        category: 'tool_mapping',
        original: `allowed-tools: ${valStr}`,
        adapted: mapped.length ? `Mapped hints: ${mapped.join('; ')}` : null,
        status: unmapped.length ? 'unsupported_preserved' : 'adapted',
        explanation: unmapped.length
          ? `Antigravity enforces tool permissions on agent definitions rather than skill frontmatter. Unmapped Claude tools: ${unmapped.join(', ')}.`
          : 'Antigravity enforces tool permissions on agents/*.md; mapped tool guidance added to compatibility notes.',
      });
      if (unmapped.length) {
        unsupportedFeatures.push(`Unmapped Claude tools in allowed-tools: ${unmapped.join(', ')}`);
      }
    } else if (key === 'hooks') {
      unsupportedFeatures.push('Claude skill-scoped hooks in frontmatter (blocked from auto-import)');
      hasHardRuntimeIncompatibility = true;
      adaptations.push({
        category: 'hooks_blocked',
        original: `hooks: ${valStr.slice(0, 120)}`,
        adapted: null,
        status: 'unsupported_preserved',
        explanation:
          'Claude Code skill-scoped hooks are NOT blindly copied into Antigravity hooks.json. Preserved in originals/SKILL.md for manual review.',
      });
    } else if (key === 'context' && valStr.toLowerCase() === 'fork') {
      unsupportedFeatures.push('frontmatter context: fork (use Antigravity invoke_subagent instead)');
      adaptations.push({
        category: 'frontmatter',
        original: 'context: fork',
        adapted: 'Documented as isolated subagent invocation hint in compatibility layer',
        status: 'unsupported_preserved',
        explanation:
          'Antigravity does not fork context from skill frontmatter; AI Dev Crew isolates execution via dedicated subagents instead.',
      });
    } else {
      unsupportedFeatures.push(`Unsupported frontmatter key "${key}: ${valStr.slice(0, 80)}"`);
      adaptations.push({
        category: 'frontmatter',
        original: `${key}: ${valStr.slice(0, 120)}`,
        adapted: null,
        status: 'unsupported_preserved',
        explanation: `Preserved in originals/SKILL.md and documented in Compatibility Report (not natively parsed by Antigravity SKILL.md loader).`,
      });
    }
  }

  // 3. Analyze body for Claude placeholders, tool names, and inline dependency commands
  let adaptedBody = parsed.body;

  const placeholderChecks: Array<{ pattern: RegExp; original: string; replacement: string; note: string }> = [
    {
      pattern: /\$ARGUMENTS\b/g,
      original: '$ARGUMENTS',
      replacement: '<user-request-arguments>',
      note: 'Replaced Claude Code $ARGUMENTS placeholder with explicit Antigravity request reference.',
    },
    {
      pattern: /\{\{\s*args\s*\}\}/g,
      original: '{{args}}',
      replacement: '<user-request-arguments>',
      note: 'Replaced {{args}} placeholder with explicit Antigravity request reference.',
    },
    {
      pattern: /\$\{CLAUDE_PLUGIN_ROOT\}/g,
      original: '${CLAUDE_PLUGIN_ROOT}',
      replacement: '${PLUGIN_ROOT}',
      note: 'Mapped ${CLAUDE_PLUGIN_ROOT} to Antigravity ${PLUGIN_ROOT}.',
    },
  ];

  for (const check of placeholderChecks) {
    if (check.pattern.test(adaptedBody)) {
      detectedClaudeFeatures.push(`placeholder:${check.original}`);
      adaptedBody = adaptedBody.replace(check.pattern, check.replacement);
      adaptations.push({
        category: 'placeholder',
        original: check.original,
        adapted: check.replacement,
        status: 'adapted',
        explanation: check.note,
      });
    }
  }

  if (/~\/\.claude\/|\.claude\//i.test(adaptedBody)) {
    detectedClaudeFeatures.push('claude-config-path');
    unsupportedFeatures.push('References Claude Code config path (~/.claude/ or .claude/)');
    adaptations.push({
      category: 'claude_config_blocked',
      original: 'References ~/.claude/ or .claude/',
      adapted: 'Flagged for Antigravity path review (~/.gemini/config/ or .agents/)',
      status: 'unsupported_preserved',
      explanation: 'Claude config paths are not rewritten blindly; verify path applicability in Antigravity.',
    });
  }

  // Detect Claude tool name mentions in body and add compatibility mapping table (without corrupting code blocks)
  const mentionedClaudeTools: string[] = [];
  for (const [claudeTool, agyTool] of Object.entries(CLAUDE_TO_ANTIGRAVITY_TOOL_MAP)) {
    const regex = new RegExp(`\\b${claudeTool}\\s+(tool|command)\\b|\`${claudeTool}\``, 'g');
    if (regex.test(adaptedBody)) {
      mentionedClaudeTools.push(`${claudeTool} -> ${agyTool ?? 'UNSUPPORTED'}`);
      if (!agyTool) {
        unsupportedFeatures.push(`References unsupported Claude tool "${claudeTool}"`);
      }
    }
  }
  if (mentionedClaudeTools.length > 0) {
    detectedClaudeFeatures.push('claude-tool-references');
    adaptations.push({
      category: 'tool_mapping',
      original: mentionedClaudeTools.map((m) => m.split(' -> ')[0]).join(', '),
      adapted: mentionedClaudeTools.join('; '),
      status: mentionedClaudeTools.some((m) => m.includes('UNSUPPORTED'))
        ? 'unsupported_preserved'
        : 'adapted',
      explanation: 'Added Claude-to-Antigravity tool translation block to the compatibility layer.',
    });
  }

  // Scan SKILL.md itself for security issues and inline dependency commands
  securityWarnings.push(...scanFileSecurity(skillFile, false));
  const inlineDeps = parsed.body.matchAll(/\b(npm\s+install|npx\s+-y|pip\s+install|uvx)\s+([^\r\n`]+)/gi);
  for (const m of inlineDeps) {
    dependenciesSet.add(`${m[1]} ${m[2].trim().slice(0, 80)}`);
  }

  // 4. Analyze all accompanying files (scripts, references, dependencies, blocked Claude configs)
  for (const file of normalizedFiles) {
    if (file.relPath.toLowerCase() === 'skill.md') continue;

    if (BLOCKED_CLAUDE_CONFIG_PATTERNS.some((re) => re.test(file.relPath))) {
      detectedClaudeFeatures.push(`blocked-config:${file.relPath}`);
      unsupportedFeatures.push(`Claude config/hook file "${file.relPath}" preserved in originals/ only`);
      adaptations.push({
        category: file.relPath.toLowerCase().includes('hook')
          ? 'hooks_blocked'
          : 'claude_config_blocked',
        original: file.relPath,
        adapted: null,
        status: 'unsupported_preserved',
        explanation:
          'Never blindly copied into Antigravity runtime. Preserved untouched in originals/ for manual inspection.',
      });
      continue;
    }

    const ext = path.posix.extname(file.relPath).toLowerCase();
    const hasShebang = /^#!/.test(file.content.replace(/^\uFEFF/, ''));
    const isScript =
      SCRIPT_EXTENSIONS.has(ext) ||
      file.relPath.toLowerCase().startsWith('scripts/') ||
      hasShebang ||
      isExecutableManifestFile(file);

    if (isScript) {
      scripts.push(file.relPath);
      securityWarnings.push(...scanFileSecurity(file, true));
      securityWarnings.push({
        id: `warn-script-gate-${crypto.randomBytes(2).toString('hex')}`,
        severity: 'low',
        file: file.relPath,
        line: null,
        ruleId: 'sec-script-requires-approval',
        summary: `Imported script "${file.relPath}" requires explicit user approval before execution.`,
        snippet: null,
      });
    } else if (
      file.relPath.toLowerCase().startsWith('references/') ||
      ext === '.md' ||
      ext === '.txt'
    ) {
      references.push(file.relPath);
      securityWarnings.push(...scanFileSecurity(file, false));
    } else if (!isLikelyBinaryContent(file.content)) {
      securityWarnings.push(...scanFileSecurity(file, false));
    }

    const depScan = extractDependenciesFromFile(file);
    for (const d of depScan.deps) dependenciesSet.add(d);
    securityWarnings.push(...depScan.warnings);

    if (!isReservedAdaptedPath(file.relPath)) {
      safeSupportFiles.push(file);
    }
  }

  const dependencies = [...dependenciesSet];
  if (scripts.length > 0) {
    adaptations.push({
      category: 'script_gate',
      original: `${scripts.length} bundled script(s): ${scripts.join(', ')}`,
      adapted: 'Gated behind PreToolUse force_ask & skill_script_execution approval',
      status: 'requires_approval',
      explanation: 'Imported scripts are never auto-executed without explicit user approval.',
    });
  }
  if (dependencies.length > 0) {
    adaptations.push({
      category: 'dependency_gate',
      original: `${dependencies.length} dependency reference(s)`,
      adapted: 'Gated behind risky_dependency_install approval before installation',
      status: 'requires_approval',
      explanation: 'External packages must be explicitly approved by the user prior to installation.',
    });
  }

  // 5. Determine compatibility status
  const hasCriticalSecurity = securityWarnings.some((w) => w.severity === 'critical');
  let compatibility: SkillCompatibilityStatus = 'compatible';
  if (hasCriticalSecurity || hasHardRuntimeIncompatibility) {
    compatibility = 'incompatible';
  } else if (
    adaptations.length > 0 ||
    unsupportedFeatures.length > 0 ||
    scripts.length > 0 ||
    dependencies.length > 0 ||
    securityWarnings.some((w) => w.severity === 'high' || w.severity === 'medium')
  ) {
    compatibility = 'partially_compatible';
  }

  // 6. Build Compatibility Layer SKILL.md + COMPATIBILITY_REPORT.md
  const compatNotesLines: string[] = [
    '',
    '---',
    '',
    '## Antigravity Compatibility Layer',
    `- **Compatibility Status**: \`${compatibility}\``,
    `- **Original Skill Preserved**: Untouched original files are stored in the Skill Manager \`originals/${id}/\` archive.`,
  ];

  if (mentionedClaudeTools.length > 0) {
    compatNotesLines.push(`- **Tool Translation**: ${mentionedClaudeTools.join(' | ')}`);
  }
  if (scripts.length > 0) {
    compatNotesLines.push(
      `- **Mandatory Script Approval Gate**: Do NOT execute bundled scripts (${scripts.join(', ')}) until the user approves via \`crew_skill_request_exec_approval\` / \`skill_script_execution\`.`,
    );
  }
  if (dependencies.length > 0) {
    compatNotesLines.push(
      `- **Mandatory Dependency Approval Gate**: Do NOT install external dependencies (${dependencies.slice(0, 6).join(', ')}) without explicit user approval.`,
    );
  }
  if (unsupportedFeatures.length > 0) {
    compatNotesLines.push('- **Unsupported Features (Preserved, Not Auto-Imported)**:');
    for (const u of unsupportedFeatures) {
      compatNotesLines.push(`  - ${u}`);
    }
  }

  const safeDesc = description.replace(/\r?\n/g, ' ').replace(/"/g, "'");
  const adaptedSkillMd =
    `---\n` +
    `name: ext-${id}\n` +
    `description: "${safeDesc}"\n` +
    `---\n\n` +
    adaptedBody.trim() +
    '\n' +
    compatNotesLines.join('\n') +
    '\n';

  const reportLines = [
    `# Compatibility Report: ${displayName} (\`${id}\`)`,
    '',
    `- **Status**: \`${compatibility}\``,
    `- **Content Hash**: \`${contentHash}\``,
    `- **Scripts Detected**: ${scripts.length ? scripts.join(', ') : 'None'}`,
    `- **References Detected**: ${references.length ? references.join(', ') : 'None'}`,
    `- **Dependencies Detected**: ${dependencies.length ? dependencies.join(', ') : 'None'}`,
    '',
    '## Adaptations & Unsupported Features',
    ...(adaptations.length
      ? adaptations.map(
          (a) =>
            `- **[${a.status}] (${a.category})** \`${a.original}\`${a.adapted ? ` -> \`${a.adapted}\`` : ''} — ${a.explanation}`,
        )
      : ['- None required (natively compatible).']),
    '',
    '## Security Warnings',
    ...(securityWarnings.length
      ? securityWarnings.map(
          (w) =>
            `- **[${w.severity.toUpperCase()}]** \`${w.file}${w.line ? `:${w.line}` : ''}\` (${w.ruleId}): ${w.summary}`,
        )
      : ['- Zero security warnings detected.']),
    '',
  ];

  return {
    id,
    originalName: rawName,
    displayName,
    description,
    contentHash,
    compatibility,
    scripts,
    references,
    dependencies,
    detectedClaudeFeatures,
    unsupportedFeatures,
    adaptations,
    securityWarnings,
    adaptedSkillMd,
    compatibilityReportMd: reportLines.join('\n'),
    safeSupportFiles,
  };
}
