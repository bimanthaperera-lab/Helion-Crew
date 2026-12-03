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
});
export type ImportedSkillRecord = z.infer<typeof ImportedSkillRecordSchema>;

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
