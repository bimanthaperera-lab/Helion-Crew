export type AgentTeam =
  | 'management_analysis'
  | 'design'
  | 'development'
  | 'quality_ops'
  | 'custom';

export type NativeTool =
  | 'read_file'
  | 'edit_file'
  | 'write_file'
  | 'run_command'
  | 'manage_task'
  | 'search_web';

export interface AgentDefinition {
  id: string;
  name: string;
  role: string;
  team: AgentTeam;
  teamLabel: string;
  tools: NativeTool[];
  defaultPhases: number[];
  onDemandSkills: string[];
  summary: string;
  isCoordinator?: boolean;
  isCustom?: boolean;
  customInstructions?: string;
}

export const TEAM_LABELS: Record<AgentTeam, string> = {
  management_analysis: 'Management, Requirements & Architecture',
  design: 'UI/UX & Prototyping',
  development: 'Core Engineering',
  quality_ops: 'QA, Security & DevOps',
  custom: 'Custom Specialists',
};

export const AGENT_CATALOG: readonly AgentDefinition[] = [
  {
    id: 'crew-atlas',
    name: 'Atlas',
    role: 'Project Manager',
    team: 'management_analysis',
    teamLabel: TEAM_LABELS.management_analysis,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task', 'search_web'],
    defaultPhases: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    onDemandSkills: ['technical-documentation'],
    summary:
      'Central coordinator managing roadmaps, task delegation, progress monitoring, approval audits, persistent memory/checkpoints, and final documentation.',
    isCoordinator: true,
  },
  {
    id: 'crew-sherlock',
    name: 'Sherlock',
    role: 'Requirements Analyst',
    team: 'management_analysis',
    teamLabel: TEAM_LABELS.management_analysis,
    tools: ['read_file', 'write_file', 'search_web'],
    defaultPhases: [1, 2],
    onDemandSkills: [],
    summary:
      'Business analysis, domain/market research, SRS authoring, product vision, MVP scoping, user stories, and testable acceptance criteria.',
  },
  {
    id: 'crew-architect',
    name: 'Architect',
    role: 'System Architect',
    team: 'management_analysis',
    teamLabel: TEAM_LABELS.management_analysis,
    tools: ['read_file', 'write_file', 'search_web'],
    defaultPhases: [3, 5],
    onDemandSkills: ['mobile-development', 'technical-documentation'],
    summary:
      'Tech stack selection, feasibility research, modular architecture, API contracts, Mermaid diagrams, conflict resolution, and DAG task planning.',
  },
  {
    id: 'crew-pixel',
    name: 'Pixel',
    role: 'UI/UX and Prototype Designer',
    team: 'design',
    teamLabel: TEAM_LABELS.design,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command'],
    defaultPhases: [4],
    onDemandSkills: ['interactive-prototyping'],
    summary:
      'User flows, wireframes, WCAG AA accessibility, visual design systems/tokens, dark/light themes, and interactive clickable prototypes.',
  },
  {
    id: 'crew-data',
    name: 'Data',
    role: 'Database Engineer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command'],
    defaultPhases: [3, 6],
    onDemandSkills: ['performance-auditing'],
    summary:
      'Database design, Mermaid ER diagrams, schemas, constraints, indexes, reversible migrations, repositories, and query optimization.',
  },
  {
    id: 'crew-api',
    name: 'API',
    role: 'Backend Developer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task', 'search_web'],
    defaultPhases: [6],
    onDemandSkills: ['third-party-integrations', 'performance-auditing'],
    summary:
      'Backend services, REST/GraphQL/RPC APIs, auth/RBAC, business logic, third-party API/webhook integrations, and backend tests.',
  },
  {
    id: 'crew-frontend',
    name: 'Frontend',
    role: 'Frontend Developer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [6],
    onDemandSkills: ['mobile-development', 'interactive-prototyping', 'performance-auditing'],
    summary:
      'Responsive web UI components, routing, state management, typed API integration, frontend tests, and on-demand mobile apps.',
  },
  {
    id: 'crew-tester',
    name: 'Tester',
    role: 'QA and Debugging Engineer',
    team: 'quality_ops',
    teamLabel: TEAM_LABELS.quality_ops,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [6, 7],
    onDemandSkills: [],
    summary:
      'Strict test-first TDD unit & integration test authoring from locked Phase 3 contracts before coding, E2E suites, deterministic root-cause debugging, surgical fixes, and regression tests.',
  },
  {
    id: 'crew-reviewer',
    name: 'Code Reviewer',
    role: 'Adversarial Code Reviewer',
    team: 'quality_ops',
    teamLabel: TEAM_LABELS.quality_ops,
    tools: ['read_file', 'run_command'],
    defaultPhases: [3, 4, 5, 6, 7, 8],
    onDemandSkills: ['performance-auditing'],
    summary:
      'Phase-by-phase adversarial code review hunting spec gaps, unhandled async/null/race bugs, security holes, over-engineering, 3-edge-case break tests, and strict PASS/REJECT gating with exact line numbers and fix instructions.',
  },
  {
    id: 'crew-security',
    name: 'Security',
    role: 'Security Engineer',
    team: 'quality_ops',
    teamLabel: TEAM_LABELS.quality_ops,
    tools: ['read_file', 'search_web', 'run_command'],
    defaultPhases: [3, 7, 8],
    onDemandSkills: ['performance-auditing', 'third-party-integrations'],
    summary:
      'Threat modeling, OWASP/dependency/supply-chain vulnerability audits, secret hygiene verification, and performance reviews.',
  },
  {
    id: 'crew-devops',
    name: 'DevOps',
    role: 'DevOps Engineer',
    team: 'quality_ops',
    teamLabel: TEAM_LABELS.quality_ops,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [6, 8],
    onDemandSkills: ['technical-documentation'],
    summary:
      'Git checkpoint hygiene, environment setup, Docker, CI/CD pipelines, infrastructure configs, and approval-gated production deployments.',
  },
] as const;

/**
 * Maps retired v1 (24-agent) IDs to their consolidated v2 (11-core-agent) successors
 * so existing workspace checkpoints, tasks, and skill assignments stay 100% compatible.
 */
export const LEGACY_AGENT_ALIAS_MAP: Record<string, string> = {
  'crew-nova': 'crew-sherlock',
  'crew-orion': 'crew-architect',
  'crew-sentinel': 'crew-atlas',
  'crew-diagram': 'crew-architect',
  'crew-artist': 'crew-pixel',
  'crew-prototype': 'crew-pixel',
  'crew-mobile': 'crew-frontend',
  'crew-integrator': 'crew-api',
  'crew-debugger': 'crew-tester',
  'crew-code-reviewer': 'crew-reviewer',
  'crew-auditor': 'crew-security',
  'crew-performance': 'crew-security',
  'crew-researcher': 'crew-sherlock',
  'crew-writer': 'crew-atlas',
  'crew-memory': 'crew-atlas',
};

export const AGENT_ID_SET = new Set(AGENT_CATALOG.map((a) => a.id));

export function resolveAgentId(id: string): string {
  if (AGENT_ID_SET.has(id)) return id;
  return LEGACY_AGENT_ALIAS_MAP[id] ?? id;
}

export function getAgentDefinition(id: string): AgentDefinition | undefined {
  const resolved = resolveAgentId(id);
  return AGENT_CATALOG.find((a) => a.id === resolved);
}
