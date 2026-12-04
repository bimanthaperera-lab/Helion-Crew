import { z } from 'zod';

export const SkillCompatibilityStatusSchema = z.enum([
  'compatible',
  'partially_compatible',
  'incompatible',
]);
export type SkillCompatibilityStatus = z.infer<typeof SkillCompatibilityStatusSchema>;

export const SkillSecuritySeveritySchema = z.enum([
  'info',
  'low',
  'medium',
  'high',
  'critical',
]);
export type SkillSecuritySeverity = z.infer<typeof SkillSecuritySeveritySchema>;

export const SkillSecurityWarningSchema = z.object({
  id: z.string(),
  severity: SkillSecuritySeveritySchema,
  file: z.string(),
  line: z.number().int().min(1).nullable(),
  ruleId: z.string(),
  summary: z.string(),
  snippet: z.string().nullable(),
});
export type SkillSecurityWarning = z.infer<typeof SkillSecurityWarningSchema>;

export const SkillAdaptationItemSchema = z.object({
  category: z.enum([
    'frontmatter',
    'tool_mapping',
    'placeholder',
    'hooks_blocked',
    'claude_config_blocked',
    'script_gate',
    'dependency_gate',
    'structure',
  ]),
  original: z.string(),
  adapted: z.string().nullable(),
  status: z.enum(['adapted', 'requires_approval', 'unsupported_preserved']),
  explanation: z.string(),
});
export type SkillAdaptationItem = z.infer<typeof SkillAdaptationItemSchema>;

export const SkillVersionEntrySchema = z.object({
  version: z.string(),
  commitSha: z.string().nullable(),
  timestamp: z.string(),
  note: z.string(),
});
export type SkillVersionEntry = z.infer<typeof SkillVersionEntrySchema>;

export const ImportedSkillRecordSchema = z.object({
  id: z.string(),
  originalName: z.string(),
  displayName: z.string(),
  description: z.string(),
  contentHash: z.string(),
  source: z.object({
    type: z.enum(['github', 'local']),
    repo: z.string().nullable(),
    ref: z.string().nullable(),
    commitSha: z.string().nullable(),
    pathInRepo: z.string().nullable(),
    url: z.string().nullable(),
    license: z.string().nullable(),
    stars: z.number().int().nullable(),
  }),
  version: z.object({
    current: z.string(),
    latestAvailableSha: z.string().nullable(),
    updateAvailable: z.boolean(),
    importedAt: z.string(),
    updatedAt: z.string(),
    history: z.array(SkillVersionEntrySchema),
  }),
  enabled: z.boolean(),
  assignedAgents: z.array(z.string()),
  compatibility: SkillCompatibilityStatusSchema,
  analysis: z.object({
    totalFiles: z.number().int().min(0),
    scripts: z.array(z.string()),
    references: z.array(z.string()),
    dependencies: z.array(z.string()),
    detectedClaudeFeatures: z.array(z.string()),
    unsupportedFeatures: z.array(z.string()),
  }),
  adaptations: z.array(SkillAdaptationItemSchema),
  securityWarnings: z.array(SkillSecurityWarningSchema),
  approvals: z.object({
    scriptExecutionApproved: z.boolean(),
    dependencyInstallApproved: z.boolean(),
    approvalIds: z.array(z.string()),
  }),
  paths: z.object({
    originalDir: z.string(),
    adaptedDir: z.string(),
    activePluginSkillDir: z.string().nullable(),
  }),
  slimming: z
    .object({
      isSlimmed: z.boolean(),
      originalSkillBytes: z.number().int().min(0),
      activeSkillBytes: z.number().int().min(0),
      hasFullGuideRef: z.boolean(),
      autoDisabledByProject: z.boolean().default(false),
    })
    .optional(),
});
export type ImportedSkillRecord = z.infer<typeof ImportedSkillRecordSchema>;

/**
 * Deterministic relevance rules for project-scoped skill auto-pruning so
 * unrelated stack skills (e.g. Postgres/DB migrations on a pure frontend or CLI
 * project) are automatically muted from Antigravity's per-turn `<skills>` block.
 */
const UNIVERSAL_WORKFLOW_SKILLS = new Set([
  'verification-before-completion',
  'test-driven-development',
  'systematic-debugging',
  'security-review',
  'requesting-code-review',
]);

const FRONTEND_SKILLS = new Set([
  'frontend-design',
  'frontend-patterns',
  'frontend-a11y',
  'ui-ux-pro-max',
]);

const BACKEND_SKILLS = new Set(['api-design', 'backend-patterns']);

const DATABASE_SKILLS = new Set(['postgres-patterns', 'database-migrations']);

const DEVOPS_GIT_SKILLS = new Set(['deployment-patterns', 'git-workflow']);

const PLANNING_SKILLS = new Set([
  'brainstorming',
  'writing-plans',
  'subagent-driven-development',
  'receiving-code-review',
]);

export function isSkillRelevantForProject(params: {
  skillId: string;
  assignedAgents: string[];
  projectType: string;
  activeAgentIds: string[];
  ideaText?: string;
}): boolean {
  const id = params.skillId.replace(/^ext-/, '').toLowerCase();
  const pt = params.projectType.toLowerCase();
  const idea = (params.ideaText || '').toLowerCase();
  const activeSet = new Set(params.activeAgentIds);

  if (UNIVERSAL_WORKFLOW_SKILLS.has(id)) return true;

  const isFrontendProject =
    pt.includes('frontend') ||
    pt.includes('web') ||
    pt.includes('fullstack') ||
    pt.includes('mobile') ||
    pt.includes('ui') ||
    activeSet.has('crew-frontend') ||
    activeSet.has('crew-pixel');

  const isBackendProject =
    pt.includes('backend') ||
    pt.includes('api') ||
    pt.includes('fullstack') ||
    pt.includes('service') ||
    pt.includes('microservice') ||
    activeSet.has('crew-api');

  const isDatabaseProject =
    pt.includes('fullstack') ||
    pt.includes('database') ||
    pt.includes('data') ||
    (pt.includes('backend') && !pt.includes('stateless')) ||
    activeSet.has('crew-data') ||
    /\b(postgres|sql|prisma|drizzle|supabase|mongodb|database|schema)\b/.test(idea);

  if (FRONTEND_SKILLS.has(id)) return isFrontendProject;
  if (BACKEND_SKILLS.has(id)) return isBackendProject;
  if (DATABASE_SKILLS.has(id)) return isDatabaseProject;
  if (DEVOPS_GIT_SKILLS.has(id)) {
    return activeSet.has('crew-devops') || pt.includes('fullstack') || pt.includes('backend');
  }
  if (PLANNING_SKILLS.has(id)) {
    // Keep lightweight planning skills only for fullstack/large multi-agent scopes
    if (id === 'subagent-driven-development' || id === 'brainstorming') {
      return pt.includes('fullstack') || activeSet.size >= 7;
    }
    return true;
  }

  // Custom / unknown user-imported skill: keep enabled if assigned to 'all' or any active agent
  if (params.assignedAgents.length === 0 || params.assignedAgents.includes('all')) {
    return true;
  }
  return params.assignedAgents.some((a) => activeSet.has(a));
}

export interface SkillDuplicateNotice {
  skillId: string;
  duplicateOf: string;
  reason: 'same_id' | 'same_content_hash';
}

export interface SkillManagerReport {
  totalSkills: number;
  enabledCount: number;
  disabledCount: number;
  compatible: ImportedSkillRecord[];
  partiallyCompatible: ImportedSkillRecord[];
  incompatible: ImportedSkillRecord[];
  securityWarnings: Array<{ skillId: string; warning: SkillSecurityWarning }>;
  requiredAdaptations: Array<{ skillId: string; adaptation: SkillAdaptationItem }>;
  duplicatesDetected: SkillDuplicateNotice[];
  registryPath: string;
}

export const CLAUDE_TO_ANTIGRAVITY_TOOL_MAP: Record<string, string | null> = {
  Read: 'read_file',
  Glob: 'read_file / run_command',
  Grep: 'read_file / run_command',
  Edit: 'edit_file',
  MultiEdit: 'edit_file',
  Write: 'write_file',
  Bash: 'run_command',
  WebSearch: 'search_web',
  WebFetch: 'search_web',
  Task: 'invoke_subagent',
  TodoWrite: 'update_steps',
  AskUserQuestion: 'ask_question',
  NotebookEdit: null,
  SlashCommand: null,
  MCPSearch: null,
};
