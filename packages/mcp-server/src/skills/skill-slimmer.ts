import { parseYamlFrontmatter } from './skill-analyzer.js';

export const DEFAULT_SLIM_MAX_BYTES = 2_950;
export const DEFAULT_DESCRIPTION_MAX_CHARS = 120;

export interface DistilledSkillResult {
  slimmedSkillMd: string;
  fullGuideMd: string;
  conciseDescription: string;
  originalBytes: number;
  slimmedBytes: number;
  wasSlimmed: boolean;
}

/**
 * Compresses a skill's YAML frontmatter description to a clean word/clause
 * boundary (`<= maxChars`) so Antigravity's per-turn `<skills>` catalog stays lean.
 */
export function compressSkillDescription(
  rawDescription: string,
  maxChars = DEFAULT_DESCRIPTION_MAX_CHARS,
): string {
  const clean = rawDescription
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^["']+|["']+$/g, '')
    .trim();

  if (clean.length <= maxChars) {
    return clean;
  }

  // Prefer breaking at the first crisp sentence/clause boundary if long enough
  const slice = clean.slice(0, maxChars - 1);
  const sentenceBreak = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('; '), slice.lastIndexOf(' — '));
  if (sentenceBreak >= Math.floor(maxChars * 0.55)) {
    return slice.slice(0, sentenceBreak).replace(/[.,;:\s-]+$/, '');
  }

  const wordBreak = slice.lastIndexOf(' ');
  const cut = wordBreak > 40 ? slice.slice(0, wordBreak) : slice;
  return `${cut.replace(/[.,;:\s-]+$/, '')}…`;
}

/**
 * Deterministic progressive-disclosure Markdown slimmer:
 * - Preserves headings, checklists, imperative bullet rules, short command snippets,
 *   compact tables, and mandatory Antigravity safety/compatibility gates.
 * - Strips verbose narrative prose and long inline tutorials into `references/full-guide.md`.
 * - Enforces `<= maxBytes` (`<= 3,000 bytes` default) with zero broken code fences.
 */
export function distillSkillMarkdown(
  fullAdaptedMd: string,
  options?: {
    skillNameOverride?: string;
    maxBytes?: number;
    maxDescriptionChars?: number;
    forceSlimThresholdBytes?: number;
  },
): DistilledSkillResult {
  const maxBytes = options?.maxBytes ?? DEFAULT_SLIM_MAX_BYTES;
  const maxDescChars = options?.maxDescriptionChars ?? DEFAULT_DESCRIPTION_MAX_CHARS;
  const thresholdBytes = options?.forceSlimThresholdBytes ?? 3_100;

  const originalBytes = Buffer.byteLength(fullAdaptedMd, 'utf8');
  const parsed = parseYamlFrontmatter(fullAdaptedMd);

  const rawName =
    options?.skillNameOverride ||
    (typeof parsed.fields.name === 'string' ? parsed.fields.name.trim() : '') ||
    'skill';
  const rawDesc =
    typeof parsed.fields.description === 'string'
      ? parsed.fields.description
      : Array.isArray(parsed.fields.description)
        ? parsed.fields.description.join(' ')
        : 'Reusable workflow skill.';

  const conciseDescription = compressSkillDescription(rawDesc, maxDescChars);
  const safeDesc = conciseDescription.replace(/"/g, "'");
  const header = `---\nname: ${rawName}\ndescription: "${safeDesc}"\n---\n\n`;

  // If the skill body is already compact, only normalize frontmatter description if needed
  if (originalBytes <= thresholdBytes) {
    const normalized = `${header}${parsed.body.trim()}\n`;
    const normBytes = Buffer.byteLength(normalized, 'utf8');
    if (normBytes <= maxBytes) {
      return {
        slimmedSkillMd: normalized,
        fullGuideMd: fullAdaptedMd,
        conciseDescription,
        originalBytes,
        slimmedBytes: normBytes,
        wasSlimmed: normBytes < originalBytes,
      };
    }
  }

  // Separate body from trailing "## Antigravity Compatibility Layer" if present
  const compatIdx = parsed.body.indexOf('## Antigravity Compatibility Layer');
  const mainBody = compatIdx >= 0 ? parsed.body.slice(0, compatIdx) : parsed.body;
  const compatSection = compatIdx >= 0 ? parsed.body.slice(compatIdx) : '';

  // Keep mandatory safety/tool gates from the compatibility section in ultra-compact form
  const essentialCompatLines: string[] = [];
  if (compatSection) {
    for (const line of compatSection.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (
        trimmed.startsWith('- **Tool Translation**:') ||
        trimmed.startsWith('- **Mandatory Script Approval Gate**:') ||
        trimmed.startsWith('- **Mandatory Dependency Approval Gate**:')
      ) {
        essentialCompatLines.push(trimmed);
      }
    }
  }

  const footerLines: string[] = ['', '---'];
  if (essentialCompatLines.length > 0) {
    footerLines.push('## Safety & Tool Gates', ...essentialCompatLines);
  }
  footerLines.push(
    '> Extended examples & full reference: read `references/full-guide.md` in this skill folder only when edge-case detail is needed.',
    '',
  );
  const footer = footerLines.join('\n');

  const bodyBudgetBytes = Math.max(
    600,
    maxBytes - Buffer.byteLength(header, 'utf8') - Buffer.byteLength(footer, 'utf8'),
  );

  // Tokenize mainBody into atomic blocks (headings, list items, tables, code blocks, paragraphs)
  const rawLines = mainBody.split(/\r?\n/);
  interface DocBlock {
    kind: 'h1' | 'h2' | 'h3' | 'rule' | 'table' | 'code' | 'para';
    text: string;
    priority: number;
  }

  const blocks: DocBlock[] = [];
  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (!trimmed || trimmed === '---') {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const fenceLines = [line];
      i += 1;
      while (i < rawLines.length) {
        fenceLines.push(rawLines[i]);
        if (rawLines[i].trim().startsWith('```')) {
          i += 1;
          break;
        }
        i += 1;
      }
      // Keep only short high-signal command/rule blocks (<= 6 inner lines)
      if (fenceLines.length <= 8) {
        blocks.push({ kind: 'code', text: fenceLines.join('\n'), priority: 2 });
      }
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|')) {
      const tableLines: string[] = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith('|')) {
        if (tableLines.length < 8) {
          tableLines.push(rawLines[i].trim());
        }
        i += 1;
      }
      if (tableLines.length >= 2) {
        blocks.push({ kind: 'table', text: tableLines.join('\n'), priority: 2 });
      }
      continue;
    }

    // Headings
    if (/^#\s+/.test(trimmed)) {
      blocks.push({ kind: 'h1', text: trimmed, priority: 4 });
      i += 1;
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      blocks.push({ kind: 'h2', text: trimmed, priority: 4 });
      i += 1;
      continue;
    }
    if (/^###\s+/.test(trimmed)) {
      blocks.push({ kind: 'h3', text: trimmed, priority: 3 });
      i += 1;
      continue;
    }

    // Bullets, checklists, numbered steps, or blockquotes
    if (/^([-*]\s+|\d+\.\s+|>\s+)/.test(trimmed)) {
      // Compact overly long single-line essay bullets to <= 200 chars
      const compactLine =
        trimmed.length > 210 ? `${trimmed.slice(0, 205).replace(/\s+\S*$/, '')}…` : trimmed;
      blocks.push({ kind: 'rule', text: compactLine, priority: 4 });
      i += 1;
      continue;
    }

    // Bold callout / key principle line
    if (/^\*\*[^*]+\*\*/.test(trimmed)) {
      const compactBold =
        trimmed.length > 210 ? `${trimmed.slice(0, 205).replace(/\s+\S*$/, '')}…` : trimmed;
      blocks.push({ kind: 'rule', text: compactBold, priority: 3 });
      i += 1;
      continue;
    }

    // Narrative paragraph: keep first concise overview sentence only if near top of doc
    const paraLines = [trimmed];
    i += 1;
    while (
      i < rawLines.length &&
      rawLines[i].trim() &&
      !/^(#|[-*]\s|\d+\.\s|```|\||>|\*\*)/.test(rawLines[i].trim())
    ) {
      paraLines.push(rawLines[i].trim());
      i += 1;
    }
    if (blocks.length <= 3) {
      const joined = paraLines.join(' ');
      const firstSentence = joined.split(/(?<=[.!?])\s+/)[0] ?? joined;
      if (firstSentence.length <= 200) {
        blocks.push({ kind: 'para', text: firstSentence, priority: 3 });
      }
    }
  }

  // Assemble blocks sequentially within bodyBudgetBytes, skipping orphan trailing headings
  const chosen: DocBlock[] = [];
  let usedBytes = 0;

  for (let idx = 0; idx < blocks.length; idx++) {
    const b = blocks[idx];
    // If space is getting tight (< 35% budget remaining), skip low-priority code/tables
    if (usedBytes > bodyBudgetBytes * 0.65 && b.priority < 3) {
      continue;
    }
    const separator = chosen.length === 0 ? '' : b.kind.startsWith('h') ? '\n\n' : '\n';
    const candidateBytes = Buffer.byteLength(separator + b.text, 'utf8');
    if (usedBytes + candidateBytes > bodyBudgetBytes) {
      break;
    }
    chosen.push(b);
    usedBytes += candidateBytes;
  }

  // Strip any trailing headings that ended up with zero content beneath them
  while (
    chosen.length > 1 &&
    (chosen[chosen.length - 1].kind === 'h2' || chosen[chosen.length - 1].kind === 'h3')
  ) {
    chosen.pop();
  }

  let assembledBody = '';
  for (const b of chosen) {
    if (!assembledBody) {
      assembledBody = b.text;
    } else if (b.kind === 'h1' || b.kind === 'h2' || b.kind === 'h3' || b.kind === 'table' || b.kind === 'code') {
      assembledBody += `\n\n${b.text}`;
    } else {
      assembledBody += `\n${b.text}`;
    }
  }

  const slimmedSkillMd = `${header}${assembledBody.trim()}\n${footer}`;
  const slimmedBytes = Buffer.byteLength(slimmedSkillMd, 'utf8');

  return {
    slimmedSkillMd,
    fullGuideMd: fullAdaptedMd,
    conciseDescription,
    originalBytes,
    slimmedBytes,
    wasSlimmed: true,
  };
}
