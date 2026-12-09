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
    pattern:
      /\brm\s+(?:-[a-zA-Z]*(?:r[a-zA-Z]*f|f[a-zA-Z]*r)[a-zA-Z]*|--recursive\s+--force|--force\s+--recursive|-r\s+-f|-f\s+-r)\s+['"]?(\/(\*|\.\*?)?|~([\\/]\*?)?|\$HOME([\\/]\*?)?|\$\{HOME\}([\\/]\*?)?|[a-zA-Z]:[\\/]?(\*|Windows)?)['"]?(?=\s|$)/i,
    reason: 'Blocked catastrophic recursive delete command.',
  },
  {
    ruleId: 'cmd-win-format-disk',
    severity: 'deny',
    pattern: /\b(format\s+[a-z]:|diskpart|bcdedit)\b/i,
    reason: 'Blocked destructive Windows disk/filesystem command.',
  },
  {
    ruleId: 'cmd-git-force-push',
    severity: 'deny',
    pattern: /\bgit\s+(?:-\S+\s+)*push\b[^;&|\n]*?(?:\s--force(?=\s|$)|\s-[a-zA-Z0-9]*f[a-zA-Z0-9]*(?=\s|$)|\s\+\S+)/i,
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
    pattern:
      /\b(curl|wget|irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b[^;&\n]*\|\s*(?:sudo\s+|env\s+)?(?:[\\/.\w-]*[\\/])?(sh|bash|zsh|dash|ksh|fish|pwsh(?:\.exe)?|powershell(?:\.exe)?|iex|Invoke-Expression|python[23]?|node|perl|ruby|php)\b/i,
    reason: 'Blocked piping remote network script directly into a shell or interpreter.',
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
    pattern: /\bgit\s+(?:-\S+\s+)*(reset\s+--hard|clean\s+-[a-zA-Z]*f)/i,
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

const SAFE_ENV_TEMPLATE_PATTERN = /(^|[\\/])\.env(\.[^\\/]+)?\.(example|sample|template|dist)$/i;

export const SENSITIVE_FILE_PATTERNS: readonly RegExp[] = [
  /(^|[\\/])\.env(\.[^\\/]+)?$/i,
  /(^|[\\/])id_(rsa|ed25519|ecdsa)$/i,
  /\.(pem|key|p12|pfx)$/i,
];

export const RATE_LIMIT_PATTERNS: readonly RegExp[] = [
  /MAX_TOKEN_BUDGET_EXCEEDED/i,
  /RESOURCE_EXHAUSTED/i,
  /\b429\b.*(rate|quota|limit|too many)/i,
  /(rate\s*limit|quota\s*exceeded|usage\s*limit|5[- ]?hour\s*limit|too\s*many\s*requests)/i,
];

const COMMAND_WRAPPER_BINARIES = new Set(['sudo', 'env', 'command', 'nohup', 'time', 'exec', '&']);

const DOWNLOADER_BINARIES = new Set([
  'curl',
  'wget',
  'irm',
  'iwr',
  'invoke-restmethod',
  'invoke-webrequest',
]);

const PIPE_INTERPRETER_BINARIES = new Set([
  'sh',
  'bash',
  'zsh',
  'dash',
  'ksh',
  'fish',
  'pwsh',
  'pwsh.exe',
  'powershell',
  'powershell.exe',
  'iex',
  'invoke-expression',
  'python',
  'python2',
  'python3',
  'node',
  'perl',
  'ruby',
  'php',
]);

const WIN_DELETE_COMMANDS = new Set([
  'remove-item',
  'ri',
  'del',
  'rd',
  'rmdir',
  'erase',
]);

const POSIX_PROTECTED_SYSTEM_DIRS = new Set([
  '/etc',
  '/usr',
  '/bin',
  '/sbin',
  '/boot',
  '/lib',
  '/lib64',
  '/var',
  '/opt',
  '/sys',
  '/proc',
  '/dev',
  '/root',
  '/system',
  '/library',
  '/applications',
]);

const PLACEHOLDER_SECRET_WORDS =
  /(?:your[-_]|[-_]your\b|example|placeholder|dummy|change[-_]?me|replace[-_]?me|insert[-_]?here|sample|fake[-_]?key|test[-_]?key|redacted|todo|xxxx)/i;

function isWinPathTrailingQuote(str: string, quoteStartIndex: number, backslashIndex: number): boolean {
  const afterQuote = str[backslashIndex + 2];
  if (afterQuote !== undefined && !/[\s;&|}),]/.test(afterQuote)) {
    return false;
  }
  const content = str.slice(quoteStartIndex + 1, backslashIndex + 1);
  return /^[A-Za-z]:[\\/]|^\\\\[^\\]/.test(content);
}

function splitCommandPipelines(commandLine: string): string[] {
  const pipelines: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let quoteStart = -1;

  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];

    if (quote) {
      if (quote === '"' && ch === '\\' && (next === '"' || next === '\\')) {
        if (next === '"' && isWinPathTrailingQuote(commandLine, quoteStart, i)) {
          // Preserve Windows path ending in `\` like "C:\" or "C:\Windows\" where `\` is a path separator
          current += ch;
          continue;
        }
        current += ch + next;
        i++;
        continue;
      }
      current += ch;
      if (ch === quote) {
        quote = null;
        quoteStart = -1;
      }
      continue;
    }

    // Outside quotes: `\"` or `\'` is an escaped quote character, not opening a quoted string
    if (ch === '\\' && (next === '"' || next === "'")) {
      current += ch + next;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      quoteStart = i;
      current += ch;
      continue;
    }

    if (ch === ';' || ch === '\n' || ch === '\r') {
      if (current.trim()) pipelines.push(current.trim());
      current = '';
      continue;
    }

    if ((ch === '&' && next === '&') || (ch === '|' && next === '|')) {
      if (current.trim()) pipelines.push(current.trim());
      current = '';
      i++;
      continue;
    }

    // Single `&` command separator (cmd.exe / POSIX backgrounding), preserving redirections (`2>&1`, `&>`) and PowerShell `| &`
    if (ch === '&' && next !== '&' && next !== '>' && current.trim().length > 0 && !/[<>|]$/.test(current.trim())) {
      pipelines.push(current.trim());
      current = '';
      continue;
    }

    current += ch;
  }

  if (current.trim()) pipelines.push(current.trim());
  return pipelines;
}

function splitPipelineStages(pipeline: string): string[] {
  const stages: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let quoteStart = -1;

  for (let i = 0; i < pipeline.length; i++) {
    const ch = pipeline[i];
    const next = pipeline[i + 1];

    if (quote) {
      if (quote === '"' && ch === '\\' && (next === '"' || next === '\\')) {
        if (next === '"' && isWinPathTrailingQuote(pipeline, quoteStart, i)) {
          current += ch;
          continue;
        }
        current += ch + next;
        i++;
        continue;
      }
      current += ch;
      if (ch === quote) {
        quote = null;
        quoteStart = -1;
      }
      continue;
    }

    if (ch === '\\' && (next === '"' || next === "'")) {
      current += ch + next;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      quoteStart = i;
      current += ch;
      continue;
    }

    if (ch === '|') {
      if (current.trim()) stages.push(current.trim());
      current = '';
      continue;
    }

    current += ch;
  }

  if (current.trim()) stages.push(current.trim());
  return stages;
}

function tokenizeSimpleCommand(segment: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let quoteStart = -1;
  let hasToken = false;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    const next = segment[i + 1];

    if (quote) {
      if (quote === '"' && ch === '\\' && (next === '"' || next === '\\')) {
        if (next === '"' && isWinPathTrailingQuote(segment, quoteStart, i)) {
          current += ch;
          hasToken = true;
          continue;
        }
        current += next;
        hasToken = true;
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
        quoteStart = -1;
      } else {
        current += ch;
      }
      hasToken = true;
      continue;
    }

    if (ch === '\\' && (next === '"' || next === "'")) {
      current += next;
      hasToken = true;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      quoteStart = i;
      hasToken = true;
      continue;
    }

    if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = '';
        hasToken = false;
      }
      continue;
    }

    current += ch;
    hasToken = true;
  }

  if (hasToken) tokens.push(current);
  return tokens;
}

function extractEmbeddedCommands(commandLine: string): string[] {
  const embedded: string[] = [];
  let quote: '"' | "'" | null = null;
  let quoteStart = -1;

  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];

    if (quote === "'") {
      if (ch === "'") {
        quote = null;
        quoteStart = -1;
      }
      continue;
    }

    if (quote === '"') {
      if (ch === '\\' && next !== undefined) {
        if (next === '"' && isWinPathTrailingQuote(commandLine, quoteStart, i)) {
          continue;
        }
        i++;
        continue;
      }
      if (ch === '"') {
        quote = null;
        quoteStart = -1;
        continue;
      }
    } else {
      if (ch === '\\' && (next === '"' || next === "'" || next === '`' || next === '$')) {
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        quoteStart = i;
        continue;
      }
    }

    // Command substitution: $(...) — executed unquoted and inside double quotes
    if (ch === '$' && next === '(') {
      let depth = 1;
      let innerQuote: '"' | "'" | null = null;
      let innerQuoteStart = -1;
      let j = i + 2;
      for (; j < commandLine.length && depth > 0; j++) {
        const c = commandLine[j];
        const cn = commandLine[j + 1];
        if (innerQuote === "'") {
          if (c === "'") {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (innerQuote === '"') {
          if (c === '\\' && (cn === '"' || cn === '\\')) {
            if (!(cn === '"' && isWinPathTrailingQuote(commandLine, innerQuoteStart, j))) {
              j++;
              continue;
            }
          }
          if (c === '"') {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (c === '\\' && (cn === '"' || cn === "'")) {
          j++;
          continue;
        }
        if (c === '"' || c === "'") {
          innerQuote = c;
          innerQuoteStart = j;
          continue;
        }
        if (c === '(') depth++;
        else if (c === ')') depth--;
      }
      if (depth === 0) {
        const inner = commandLine.slice(i + 2, j - 1).trim();
        if (inner) embedded.push(inner);
        i = j - 1;
        continue;
      }
    }

    // Backtick command substitution: `...` — executed unquoted and inside double quotes
    if (ch === '`') {
      let j = i + 1;
      for (; j < commandLine.length; j++) {
        if (commandLine[j] === '\\' && commandLine[j + 1] === '`') {
          j++;
          continue;
        }
        if (commandLine[j] === '`') break;
      }
      if (j < commandLine.length) {
        const inner = commandLine.slice(i + 1, j).trim();
        if (inner) embedded.push(inner);
        i = j;
        continue;
      }
    }

    // Unquoted subshell group (...) or brace group { ...; }
    if (quote === null && ch === '(') {
      let depth = 1;
      let innerQuote: '"' | "'" | null = null;
      let innerQuoteStart = -1;
      let j = i + 1;
      for (; j < commandLine.length && depth > 0; j++) {
        const c = commandLine[j];
        const cn = commandLine[j + 1];
        if (innerQuote === "'") {
          if (c === "'") {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (innerQuote === '"') {
          if (c === '\\' && (cn === '"' || cn === '\\')) {
            if (!(cn === '"' && isWinPathTrailingQuote(commandLine, innerQuoteStart, j))) {
              j++;
              continue;
            }
          }
          if (c === '"') {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (c === '\\' && (cn === '"' || cn === "'")) {
          j++;
          continue;
        }
        if (c === '"' || c === "'") {
          innerQuote = c;
          innerQuoteStart = j;
          continue;
        }
        if (c === '(') depth++;
        else if (c === ')') depth--;
      }
      if (depth === 0) {
        const inner = commandLine.slice(i + 1, j - 1).trim();
        if (inner) embedded.push(inner);
        i = j - 1;
        continue;
      }
    }

    if (quote === null && ch === '{' && (next === ' ' || next === '\t' || next === '\n')) {
      let depth = 1;
      let innerQuote: '"' | "'" | null = null;
      let innerQuoteStart = -1;
      let j = i + 1;
      for (; j < commandLine.length && depth > 0; j++) {
        const c = commandLine[j];
        const cn = commandLine[j + 1];
        if (innerQuote === "'") {
          if (c === "'") {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (innerQuote === '"') {
          if (c === '\\' && (cn === '"' || cn === '\\')) {
            if (!(cn === '"' && isWinPathTrailingQuote(commandLine, innerQuoteStart, j))) {
              j++;
              continue;
            }
          }
          if (c === '"') {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (c === '\\' && (cn === '"' || cn === "'")) {
          j++;
          continue;
        }
        if (c === '"' || c === "'") {
          innerQuote = c;
          innerQuoteStart = j;
          continue;
        }
        // Preserve variable expansions like ${HOME} inside brace blocks
        if (c === '$' && cn === '{') {
          let k = j + 2;
          while (k < commandLine.length && commandLine[k] !== '}') k++;
          if (k < commandLine.length) {
            j = k;
            continue;
          }
        }
        if (c === '{') depth++;
        else if (c === '}') depth--;
      }
      if (depth === 0) {
        const inner = commandLine.slice(i + 1, j - 1).trim();
        if (inner) embedded.push(inner);
        i = j - 1;
        continue;
      }
    }
  }

  return embedded;
}

function normalizeBinaryName(token: string): string {
  const cleaned = token.replace(/^['"]|['"]$/g, '').trim();
  const base = cleaned.split(/[\\/]/).pop() ?? cleaned;
  return base.toLowerCase().replace(/\.(?:exe|cmd|bat|ps1)$/i, '');
}

const WIN_EXECUTABLE_EXT_RE = /\.(?:exe|cmd|bat|ps1)$/i;

function unwrapCommandTokens(tokens: string[]): { cmd: string; args: string[] } | null {
  let idx = 0;
  while (idx < tokens.length) {
    const rawTok = tokens[idx];
    // Skip standalone PowerShell call operator `&`
    if (rawTok === '&') {
      idx++;
      continue;
    }
    const tok = rawTok.length > 1 && rawTok.startsWith('&') ? rawTok.slice(1) : rawTok;
    // Skip POSIX inline env assignments like FOO=bar
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tok)) {
      idx++;
      continue;
    }

    // Handle unquoted Windows executable paths containing spaces, e.g. `C:\Program Files\Git\bin\git.exe`
    if (/^[a-zA-Z]:[\\/]/.test(tok) && !WIN_EXECUTABLE_EXT_RE.test(tok)) {
      let endIdx = -1;
      for (let j = idx + 1; j < tokens.length; j++) {
        if (tokens[j].startsWith('-')) break;
        if (WIN_EXECUTABLE_EXT_RE.test(tokens[j])) {
          endIdx = j;
          break;
        }
      }
      if (endIdx !== -1) {
        const fullPath = tokens.slice(idx, endIdx + 1).join(' ');
        return { cmd: normalizeBinaryName(fullPath), args: tokens.slice(endIdx + 1) };
      }
    }

    const base = normalizeBinaryName(tok);
    if (COMMAND_WRAPPER_BINARIES.has(base)) {
      idx++;
      // Skip wrapper flags such as `sudo -u root` or `env -i`
      while (idx < tokens.length && tokens[idx].startsWith('-')) {
        const flag = tokens[idx];
        idx++;
        if (base === 'sudo' && (flag === '-u' || flag === '-g' || flag === '-C' || flag === '-p')) {
          idx++;
        }
      }
      continue;
    }
    return { cmd: base, args: tokens.slice(idx + 1) };
  }
  return null;
}

function normalizePosixPath(input: string): string {
  const parts: string[] = [];
  for (const seg of input.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return '/' + parts.join('/');
}

function normalizeWindowsDrivePath(target: string): string | null {
  const match = /^([a-zA-Z]):(.*)$/.exec(target);
  if (!match) return null;
  const drive = match[1].toLowerCase();
  const restWithoutWildcard = match[2].replace(/(?:[/\\]+(?:\*+(?:\.\*+)?|\.\*+))+$/, '');
  const parts: string[] = [];
  for (const seg of restWithoutWildcard.split(/[/\\]+/)) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return `${drive}:/${parts.join('/')}`;
}

function isCatastrophicDeleteTarget(rawTarget: string): boolean {
  const target = rawTarget.replace(/^['"]|['"]$/g, '').trim();
  if (!target) return false;

  // Bare wildcard (*, **, *.*, .*, .**)
  if (/^\.?(\*+(?:\.\*+)?)$/.test(target)) return true;

  // Root slashes: /, /*, /**, /*.*, /.*, //, \, \*, \**, \*.*
  if (/^[/\\]+(\*+(?:\.\*+)?|\.\*+)?$/.test(target)) return true;

  // Home directories (POSIX & Windows/PowerShell)
  if (/^~([/\\]+(\*+(?:\.\*+)?|\.\*+)?)?$/.test(target)) return true;
  if (/^(\$HOME|\$\{HOME\}|%USERPROFILE%|\$env:USERPROFILE|\$env:HOME)([/\\]+(\*+(?:\.\*+)?|\.\*+)?)?$/i.test(target)) {
    return true;
  }

  // Windows system env roots
  if (/^(%SystemRoot%|%WINDIR%|%SystemDrive%|\$env:SystemRoot|\$env:WINDIR|\$env:SystemDrive)([/\\]+(\*+(?:\.\*+)?|\.\*+)?)?$/i.test(target)) {
    return true;
  }

  // Windows drive paths (normalize `..` and `.` segments, plus globstars like `C:\**`)
  const winNormalized = normalizeWindowsDrivePath(target);
  if (winNormalized !== null) {
    // Drive root (e.g. C:\, C:/, C:\*, C:\**, C:\temp\..)
    if (/^[a-z]:\/$/.test(winNormalized)) return true;

    // Windows OS/critical directories (allow deep project subpaths like C:\Users\dev\dist)
    if (
      /^[a-z]:\/(windows|windows\/system32|program files|program files \(x86\)|programdata|users)$/i.test(
        winNormalized,
      )
    ) {
      return true;
    }
    return false;
  }

  // POSIX paths (normalize `..` segments and strip trailing `/*`, `/**`, `/*.*`, `/.*`)
  if (target.startsWith('/')) {
    const baseTarget = target.replace(/(?:\/+(?:\*+(?:\.\*+)?|\.\*+))+$/, '') || '/';
    const posixNormalized = normalizePosixPath(baseTarget);
    const lower = posixNormalized.toLowerCase();

    if (lower === '/') return true;

    // Explicit safe temp paths: /tmp/... and /var/tmp/...
    if (
      lower === '/tmp' ||
      lower.startsWith('/tmp/') ||
      lower === '/var/tmp' ||
      lower.startsWith('/var/tmp/')
    ) {
      return false;
    }

    // Direct protected system directory or immediate wildcard (e.g., /etc, /etc/, /etc/*, /etc/**, /var, /opt)
    if (POSIX_PROTECTED_SYSTEM_DIRS.has(lower)) {
      return true;
    }
  }

  return false;
}

function isPowerShellRecurseFlag(lower: string): boolean {
  return lower === '-r' || (lower.startsWith('-rec') && '-recurse'.startsWith(lower));
}

function evaluateRmCommand(args: string[]): SafetyMatch | null {
  let hasRecursive = false;
  let endOfFlags = false;
  const targets: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!endOfFlags && arg === '--') {
      endOfFlags = true;
      continue;
    }

    if (!endOfFlags && arg.startsWith('-')) {
      const lower = arg.toLowerCase();
      if (lower === '--recursive' || isPowerShellRecurseFlag(lower)) {
        hasRecursive = true;
      } else if (lower === '-path' || lower === '-literalpath') {
        if (i + 1 < args.length) {
          targets.push(...args[++i].split(','));
        }
      } else if (lower.startsWith('-path:') || lower.startsWith('-literalpath:')) {
        const val = arg.slice(arg.indexOf(':') + 1);
        if (val) targets.push(...val.split(','));
      } else if (/^-[a-zA-Z]+$/.test(arg) && /[rR]/.test(arg)) {
        hasRecursive = true;
      }
      continue;
    }

    targets.push(...arg.split(','));
  }

  if (hasRecursive && targets.some((t) => isCatastrophicDeleteTarget(t))) {
    return {
      severity: 'deny',
      ruleId: 'cmd-rm-rf-root',
      reason: 'Blocked catastrophic recursive delete command.',
    };
  }

  return null;
}

function evaluateWinDeleteCommand(args: string[]): SafetyMatch | null {
  let hasRecursive = false;
  const targets: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const lower = arg.toLowerCase();

    if (isPowerShellRecurseFlag(lower) || lower === '/s' || /^\/(?:[a-z]+\/)*s(?:\/[a-z]+)*$/i.test(lower)) {
      hasRecursive = true;
      continue;
    }
    if (lower === '-path' || lower === '-literalpath') {
      if (i + 1 < args.length) {
        targets.push(...args[++i].split(','));
      }
      continue;
    }
    if (lower.startsWith('-path:') || lower.startsWith('-literalpath:')) {
      const val = arg.slice(arg.indexOf(':') + 1);
      if (val) targets.push(...val.split(','));
      continue;
    }
    // Skip other flags (-Force, -Confirm, /q, /f, /s/q, etc.)
    if (arg.startsWith('-') || /^\/[a-zA-Z](?:\/[a-zA-Z])*$/.test(arg)) {
      continue;
    }

    targets.push(...arg.split(','));
  }

  if (hasRecursive && targets.some((t) => isCatastrophicDeleteTarget(t))) {
    return {
      severity: 'deny',
      ruleId: 'cmd-win-format-disk',
      reason: 'Blocked destructive Windows disk/filesystem command.',
    };
  }

  return null;
}

function evaluateGitPushCommand(args: string[]): SafetyMatch | null {
  // Find subcommand after global git flags (e.g. `git -C repo push ...`)
  let idx = 0;
  const globalFlagsWithValue = new Set(['-c', '-C', '--git-dir', '--work-tree', '--namespace']);
  while (idx < args.length && args[idx].startsWith('-')) {
    const flag = args[idx];
    idx++;
    if (globalFlagsWithValue.has(flag)) {
      idx++;
    }
  }

  if (args[idx]?.toLowerCase() !== 'push') return null;

  const pushArgs = args.slice(idx + 1);
  const pushFlagsWithValue = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec']);
  let endOfFlags = false;

  for (let i = 0; i < pushArgs.length; i++) {
    const tok = pushArgs[i];
    if (!endOfFlags && tok === '--') {
      endOfFlags = true;
      continue;
    }

    if (!endOfFlags && tok.startsWith('-')) {
      const lower = tok.toLowerCase();
      // Allow --force-with-lease / --force-if-includes; deny --force and -f / combined short flags containing f
      if (lower === '--force') {
        return {
          severity: 'deny',
          ruleId: 'cmd-git-force-push',
          reason: 'Blocked git force push to prevent remote history loss.',
        };
      }
      if (/^-[a-zA-Z0-9]*f[a-zA-Z0-9]*$/.test(tok)) {
        return {
          severity: 'deny',
          ruleId: 'cmd-git-force-push',
          reason: 'Blocked git force push to prevent remote history loss.',
        };
      }
      if (pushFlagsWithValue.has(lower)) {
        i++;
      }
      continue;
    }

    // Positional refspec with '+' force prefix (e.g. `+main`, `+HEAD:main`)
    if (/^\+\S+/.test(tok)) {
      return {
        severity: 'deny',
        ruleId: 'cmd-git-force-push',
        reason: 'Blocked git force push to prevent remote history loss.',
      };
    }
  }

  return null;
}

function evaluatePipelineDownloadExec(stages: string[]): SafetyMatch | null {
  if (stages.length < 2) return null;

  let downloaderIdx = -1;
  for (let i = 0; i < stages.length; i++) {
    const unwrapped = unwrapCommandTokens(tokenizeSimpleCommand(stages[i]));
    if (!unwrapped) continue;
    if (downloaderIdx === -1 && DOWNLOADER_BINARIES.has(unwrapped.cmd)) {
      downloaderIdx = i;
      continue;
    }
    if (downloaderIdx !== -1 && PIPE_INTERPRETER_BINARIES.has(unwrapped.cmd)) {
      return {
        severity: 'deny',
        ruleId: 'cmd-curl-pipe-shell',
        reason: 'Blocked piping remote network script directly into a shell or interpreter.',
      };
    }
  }

  return null;
}

function evaluateSimpleCommandDeny(segment: string): SafetyMatch | null {
  const tokens = tokenizeSimpleCommand(segment);
  const unwrapped = unwrapCommandTokens(tokens);

  if (unwrapped) {
    if (unwrapped.cmd === 'rm') {
      const rmHit = evaluateRmCommand(unwrapped.args);
      if (rmHit) return rmHit;
    } else if (WIN_DELETE_COMMANDS.has(unwrapped.cmd)) {
      const winDelHit = evaluateWinDeleteCommand(unwrapped.args);
      if (winDelHit) return winDelHit;
    } else if (unwrapped.cmd === 'git') {
      const gitHit = evaluateGitPushCommand(unwrapped.args);
      if (gitHit) return gitHit;
    }
  }

  // PowerShell inline download-and-execute:
  // `iex (irm ...)`, `Invoke-Expression -Command (Invoke-WebRequest ...)`,
  // `iex (New-Object Net.WebClient).DownloadString(...)`, `iex (New-Object 'System.Net.WebClient').DownloadString(...)`
  if (
    /\b(?:iex|Invoke-Expression)(?:\s+(?:-[a-zA-Z]+\s+)*|\s*\().*(?:New-Object\s+['"]?(?:System\.)?Net\.WebClient['"]?\s*\)\s*\.\s*Download(?:String|File|Data)\b|\b(?:irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b)/i.test(
      segment,
    )
  ) {
    return {
      severity: 'deny',
      ruleId: 'cmd-curl-pipe-shell',
      reason: 'Blocked piping remote network script directly into a shell or interpreter.',
    };
  }

  // Format disk / diskpart / bcdedit
  if (/\b(format\s+[a-z]:|diskpart|bcdedit)\b/i.test(segment)) {
    return {
      severity: 'deny',
      ruleId: 'cmd-win-format-disk',
      reason: 'Blocked destructive Windows disk/filesystem command.',
    };
  }

  // SQL DROP DATABASE / DROP SCHEMA
  if (/\bDROP\s+(DATABASE|SCHEMA)\b/i.test(segment)) {
    return {
      severity: 'deny',
      ruleId: 'cmd-drop-database',
      reason: 'Blocked destructive SQL DROP DATABASE/SCHEMA statement.',
    };
  }

  return null;
}

function evaluateSimpleCommandForceAsk(segment: string): SafetyMatch | null {
  for (const rule of DANGEROUS_COMMAND_RULES) {
    if (rule.severity !== 'force_ask') continue;
    if (rule.pattern.test(segment)) {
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

const MAX_SUBSHELL_DEPTH = 16;

function stripRedundantOuterParens(input: string): string {
  let cur = input.trim();
  while (true) {
    const isParen = cur.startsWith('(') && cur.endsWith(')');
    const isBrace =
      cur.startsWith('{') &&
      cur.endsWith('}') &&
      cur.length >= 2 &&
      (cur[1] === ' ' || cur[1] === '\t' || cur[1] === '\n');
    if (!isParen && !isBrace) break;

    const openCh = isParen ? '(' : '{';
    const closeCh = isParen ? ')' : '}';
    let depth = 0;
    let quote: '"' | "'" | null = null;
    let quoteStart = -1;
    let wrapsEntire = true;
    for (let i = 0; i < cur.length; i++) {
      const ch = cur[i];
      const next = cur[i + 1];
      if (quote) {
        if (quote === '"' && ch === '\\' && (next === '"' || next === '\\')) {
          if (next === '"' && isWinPathTrailingQuote(cur, quoteStart, i)) continue;
          i++;
          continue;
        }
        if (ch === quote) {
          quote = null;
          quoteStart = -1;
        }
        continue;
      }
      if (ch === '\\' && (next === '"' || next === "'")) {
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        quoteStart = i;
        continue;
      }
      if (isBrace && ch === '$' && next === '{') {
        let k = i + 2;
        while (k < cur.length && cur[k] !== '}') k++;
        if (k < cur.length) {
          i = k;
          continue;
        }
      }
      if (ch === openCh) depth++;
      else if (ch === closeCh) {
        depth--;
        if (depth === 0 && i < cur.length - 1) {
          wrapsEntire = false;
          break;
        }
      }
    }
    if (wrapsEntire && depth === 0) {
      cur = cur.slice(1, -1).trim();
    } else {
      break;
    }
  }
  return cur;
}

function evaluateCommandSafetyInternal(
  rawCommandLine: string,
  depth: number,
  collectForceAsk: SafetyMatch[],
): SafetyMatch | null {
  const commandLine = stripRedundantOuterParens(rawCommandLine);
  if (!commandLine) return null;

  const pipelines = splitCommandPipelines(commandLine);
  const allSimpleCommands: string[] = [];

  // Pass 1: evaluate ALL hard-deny rules across every pipeline & command FIRST
  // (ensures e.g. `vercel --prod && rm -rf /` is NEVER downgraded to force_ask)
  for (const pipeline of pipelines) {
    const stages = splitPipelineStages(pipeline);
    const pipeHit = evaluatePipelineDownloadExec(stages);
    if (pipeHit) return pipeHit;

    for (const stage of stages) {
      allSimpleCommands.push(stage);
      const denyHit = evaluateSimpleCommandDeny(stage);
      if (denyHit) return denyHit;
    }
  }

  // Recursively evaluate embedded subshells / command substitutions (`(...)`, `$(...)`, `` `...` ``, `{ ... }`)
  // BEFORE returning any force_ask so an embedded hard-deny can never be downgraded
  if (depth < MAX_SUBSHELL_DEPTH) {
    const embedded = extractEmbeddedCommands(commandLine);
    for (const inner of embedded) {
      const innerDeny = evaluateCommandSafetyInternal(inner, depth + 1, collectForceAsk);
      if (innerDeny) return innerDeny;
    }
  } else if (depth === MAX_SUBSHELL_DEPTH) {
    // Fail-closed depth overflow: flatten remaining subshell/substitution/brace wrappers (preserving `${VAR}`) and scan once more
    const flattened = commandLine
      .replace(/\$\(|[`()]/g, ';')
      .replace(/(?:^|(?<=[\s;&|]))\{(?=\s)|(?<=[\s;])\}(?=$|[\s;&|])/g, ';');
    if (flattened !== commandLine) {
      const overflowDeny = evaluateCommandSafetyInternal(flattened, depth + 1, collectForceAsk);
      if (overflowDeny) return overflowDeny;
    }
  }

  // Pass 2: collect force_ask matches scoped per simple command
  for (const cmd of allSimpleCommands) {
    const askHit = evaluateSimpleCommandForceAsk(cmd);
    if (askHit) {
      collectForceAsk.push(askHit);
    }
  }

  return null;
}

export function evaluateCommandSafety(commandLine: string): SafetyMatch | null {
  if (!commandLine || !commandLine.trim()) return null;

  const forceAskMatches: SafetyMatch[] = [];
  const denyMatch = evaluateCommandSafetyInternal(commandLine, 0, forceAskMatches);
  if (denyMatch) return denyMatch;

  return forceAskMatches[0] ?? null;
}

function isPlaceholderSecretToken(token: string, content: string, matchIndex: number): boolean {
  // Placeholder keywords (covers official doc examples such as ...EXAMPLE, your-key, CHANGE_ME, dummy, xxxx)
  if (PLACEHOLDER_SECRET_WORDS.test(token)) return true;

  // 8+ identical repeated alphanumeric characters inside the token (e.g. 00000000, AAAAAAAA)
  if (/([A-Za-z0-9])\1{7,}/.test(token)) return true;

  // Wrapped in angle brackets such as <sk-...>
  const before = matchIndex > 0 ? content[matchIndex - 1] : '';
  const after = content[matchIndex + token.length] ?? '';
  if (before === '<' && after === '>') return true;

  return false;
}

export function detectSecretsInText(content: string): { ruleId: string; label: string } | null {
  if (!content) return null;

  for (const rule of SECRET_PATTERNS) {
    const flags = rule.pattern.flags.includes('g') ? rule.pattern.flags : `${rule.pattern.flags}g`;
    const globalRe = new RegExp(rule.pattern.source, flags);

    for (const match of content.matchAll(globalRe)) {
      const token = match[0];
      const idx = match.index ?? 0;
      if (rule.ruleId !== 'secret-private-key' && isPlaceholderSecretToken(token, content, idx)) {
        continue;
      }
      return { ruleId: rule.ruleId, label: rule.label };
    }
  }
  return null;
}

export function isSensitiveFilePath(filePath: string): boolean {
  if (SAFE_ENV_TEMPLATE_PATTERN.test(filePath)) return false;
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
    pattern: /\b(it|test|describe|suite|context)\.skip\s*\(|\b(xit|xtest|xdescribe)\s*\(/,
  },
  {
    ruleId: 'test-only-js',
    label: 'focused test block (.only / fit / fdescribe)',
    pattern: /\b(it|test|describe|suite|context)\.only\s*\(|\b(fit|ftest|fdescribe)\s*\(/,
  },
  {
    ruleId: 'test-todo-js',
    label: 'unimplemented test placeholder (.todo)',
    pattern: /\b(it|test|describe|suite)\.todo\s*\(/,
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
  return /(skills-registry|skills[\\/]ext-[a-z0-9_-]+)/i.test(commandLine);
}

/**
 * Normalize an owned-file path or glob pattern for deterministic cross-platform
 * lock comparison (POSIX forward slashes, workspace-relative when inside workspace,
 * lowercase, no leading `./` or redundant trailing `/`).
 */
export function normalizeOwnedFilePath(rawPath: string, workspacePath?: string): string {
  if (!rawPath) return '';
  let norm = rawPath.trim().replace(/\\/g, '/').replace(/\/+/g, '/');
  if (workspacePath) {
    const wsNorm = workspacePath.trim().replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/, '');
    if (wsNorm && norm.toLowerCase().startsWith(`${wsNorm.toLowerCase()}/`)) {
      norm = norm.slice(wsNorm.length + 1);
    } else if (wsNorm && norm.toLowerCase() === wsNorm.toLowerCase()) {
      norm = '';
    }
  }
  while (norm.startsWith('./')) {
    norm = norm.slice(2);
  }
  if (norm.length > 1 && norm.endsWith('/')) {
    norm = norm.replace(/\/+$/, '');
  }
  return norm.toLowerCase();
}

function stripTrailingGlobWildcards(normalizedPattern: string): { prefix: string; isGlob: boolean } {
  const m = normalizedPattern.match(/^(.*?)(?:\/\*\*|\/\*|\*\*|\*)$/);
  if (!m) {
    return { prefix: normalizedPattern, isGlob: false };
  }
  const prefix = m[1].replace(/\/+$/, '');
  return { prefix, isGlob: true };
}

/**
 * Returns true if two owned-file patterns or paths overlap (exact match,
 * glob wildcard prefix like `src/api/*` or `src/api/**`, or directory containment).
 */
export function doOwnedFilePatternsOverlap(
  patternA: string,
  patternB: string,
  workspacePath?: string,
): boolean {
  const a = normalizeOwnedFilePath(patternA, workspacePath);
  const b = normalizeOwnedFilePath(patternB, workspacePath);
  if (!a || !b) return false;
  if (a === b) return true;

  const parsedA = stripTrailingGlobWildcards(a);
  const parsedB = stripTrailingGlobWildcards(b);

  // Wildcard matching the entire workspace (`*` or `**`)
  if ((parsedA.isGlob && parsedA.prefix === '') || (parsedB.isGlob && parsedB.prefix === '')) {
    return true;
  }

  // Exact prefix match when at least one side is a glob/directory scope
  if (parsedA.prefix === parsedB.prefix) {
    return parsedA.isGlob || parsedB.isGlob;
  }

  // Containment check respecting `/` path segment boundaries (so `src/api` != `src/api-client/index.ts`)
  if (parsedA.prefix && parsedB.prefix.startsWith(`${parsedA.prefix}/`)) {
    return true;
  }
  if (parsedB.prefix && parsedA.prefix.startsWith(`${parsedB.prefix}/`)) {
    return true;
  }

  return false;
}

/**
 * Returns the deduplicated list of conflicting file patterns from `filesB`
 * that overlap any owned file in `filesA`.
 */
export function findOwnedFileConflicts(
  filesA: readonly string[],
  filesB: readonly string[],
  workspacePath?: string,
): string[] {
  if (!filesA.length || !filesB.length) return [];
  const conflicts: string[] = [];
  const seen = new Set<string>();
  for (const b of filesB) {
    const normB = normalizeOwnedFilePath(b, workspacePath);
    if (!normB || seen.has(normB)) continue;
    for (const a of filesA) {
      if (doOwnedFilePatternsOverlap(a, b, workspacePath)) {
        seen.add(normB);
        conflicts.push(normB);
        break;
      }
    }
  }
  return conflicts;
}

export interface ActiveFileLockCandidate {
  taskId: string;
  assignedAgent: string;
  ownedFiles?: readonly string[];
}

export interface MatchedFileLockOwner {
  taskId: string;
  assignedAgent: string;
  matchedPattern: string;
}

/**
 * Find the first active task whose `ownedFiles` locks `targetFilePath`.
 */
export function findFileLockOwner(
  targetFilePath: string,
  activeOwners: readonly ActiveFileLockCandidate[],
  workspacePath?: string,
): MatchedFileLockOwner | null {
  const normTarget = normalizeOwnedFilePath(targetFilePath, workspacePath);
  if (!normTarget) return null;
  for (const owner of activeOwners) {
    const files = owner.ownedFiles ?? [];
    for (const pattern of files) {
      if (doOwnedFilePatternsOverlap(pattern, normTarget, workspacePath)) {
        return {
          taskId: owner.taskId,
          assignedAgent: owner.assignedAgent,
          matchedPattern: normalizeOwnedFilePath(pattern, workspacePath),
        };
      }
    }
  }
  return null;
}

export interface StructuredHandoffInput {
  invariants: readonly string[];
  lockedPaths: readonly string[];
  edgeCases: readonly string[];
  openRisks?: readonly string[];
  nextAction?: string;
}

/**
 * Formats a compact, constraint-preserving structured handoff checklist so subtle
 * business rules and edge cases are never lost in narrative compression.
 */
export function formatStructuredHandoff(handoff: StructuredHandoffInput): string {
  const clean = (items?: readonly string[]): string[] =>
    (items ?? []).map((s) => s.trim()).filter((s) => s.length > 0);
  const invariants = clean(handoff.invariants);
  const lockedPaths = clean(handoff.lockedPaths);
  const edgeCases = clean(handoff.edgeCases);
  const openRisks = clean(handoff.openRisks);
  const lines: string[] = [
    `- **Invariants**: ${invariants.length > 0 ? invariants.join('; ') : 'None declared'}`,
    `- **Locked Paths**: ${lockedPaths.length > 0 ? lockedPaths.join(', ') : 'None declared'}`,
    `- **Edge Cases**: ${edgeCases.length > 0 ? edgeCases.join('; ') : 'None declared'}`,
  ];
  if (openRisks.length > 0) {
    lines.push(`- **Open Risks**: ${openRisks.join('; ')}`);
  }
  if (handoff.nextAction && handoff.nextAction.trim().length > 0) {
    lines.push(`- **Next Action**: ${handoff.nextAction.trim()}`);
  }
  return lines.join('\n');
}

/**
 * Checks whether a handoff message contains the required structured sections
 * (`Invariants`, `Locked Paths`, `Edge Cases`).
 */
export function validateStructuredHandoffText(body: string): {
  isStructured: boolean;
  missingSections: string[];
} {
  const text = body ?? '';
  const checks: readonly { label: string; pattern: RegExp }[] = [
    { label: 'Invariants', pattern: /(?:^|\n)\s*[-*]?\s*(?:\*\*)?invariants(?:\*\*)?\s*:/i },
    { label: 'Locked Paths', pattern: /(?:^|\n)\s*[-*]?\s*(?:\*\*)?locked\s+paths(?:\*\*)?\s*:/i },
    { label: 'Edge Cases', pattern: /(?:^|\n)\s*[-*]?\s*(?:\*\*)?edge\s+cases(?:\*\*)?\s*:/i },
  ];
  const missingSections = checks
    .filter((c) => !c.pattern.test(text))
    .map((c) => c.label);
  return {
    isStructured: missingSections.length === 0,
    missingSections,
  };
}
