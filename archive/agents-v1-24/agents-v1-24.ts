export type AgentTeam =
  | 'management'
  | 'analysis_architecture'
  | 'design'
  | 'development'
  | 'quality_assurance'
  | 'research_docs';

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
  summary: string;
  isCoordinator?: boolean;
}

export const TEAM_LABELS: Record<AgentTeam, string> = {
  management: 'Management Team',
  analysis_architecture: 'Analysis & Architecture Team',
  design: 'Design Team',
  development: 'Development Team',
  quality_assurance: 'Quality Assurance Team',
  research_docs: 'Research & Documentation Team',
};

export const AGENT_CATALOG: readonly AgentDefinition[] = [
  // Management Team (1-4)
  {
    id: 'crew-atlas',
    name: 'Atlas',
    role: 'Chief Project Manager',
    team: 'management',
    teamLabel: TEAM_LABELS.management,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task', 'search_web'],
    defaultPhases: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    summary: 'Central coordinator managing roadmap, dynamic agent selection, delegation, approvals, verification, and checkpoints.',
    isCoordinator: true,
  },
  {
    id: 'crew-nova',
    name: 'Nova',
    role: 'Product Owner',
    team: 'management',
    teamLabel: TEAM_LABELS.management,
    tools: ['read_file', 'write_file', 'search_web'],
    defaultPhases: [1, 2],
    summary: 'Defines product vision, user stories, prioritization, MVP boundaries, and acceptance criteria.',
  },
  {
    id: 'crew-orion',
    name: 'Orion',
    role: 'Project Planner',
    team: 'management',
    teamLabel: TEAM_LABELS.management,
    tools: ['read_file', 'write_file'],
    defaultPhases: [5],
    summary: 'Breaks architecture and requirements into dependency-ordered tasks, parallel batches, and milestones.',
  },
  {
    id: 'crew-sentinel',
    name: 'Sentinel',
    role: 'Approval Manager',
    team: 'management',
    teamLabel: TEAM_LABELS.management,
    tools: ['read_file'],
    defaultPhases: [2, 3, 4, 8],
    summary: 'Prepares approval risk assessments, validates gate compliance, and ensures rejections are never bypassed.',
  },

  // Analysis & Architecture Team (5-8)
  {
    id: 'crew-sherlock',
    name: 'Sherlock',
    role: 'Business Analyst',
    team: 'analysis_architecture',
    teamLabel: TEAM_LABELS.analysis_architecture,
    tools: ['read_file', 'write_file', 'search_web'],
    defaultPhases: [1, 2],
    summary: 'Analyzes user ideas, uncovers real business problems, domain rules, and functional/non-functional requirements.',
  },
  {
    id: 'crew-architect',
    name: 'Architect',
    role: 'System Architect',
    team: 'analysis_architecture',
    teamLabel: TEAM_LABELS.analysis_architecture,
    tools: ['read_file', 'write_file', 'search_web'],
    defaultPhases: [3],
    summary: 'Selects tech stack, designs scalable system architecture, module boundaries, API contracts, and resolves technical conflicts.',
  },
  {
    id: 'crew-diagram',
    name: 'Diagram',
    role: 'Technical Analyst',
    team: 'analysis_architecture',
    teamLabel: TEAM_LABELS.analysis_architecture,
    tools: ['read_file', 'write_file'],
    defaultPhases: [3, 9],
    summary: 'Creates clear Mermaid architecture diagrams, ERDs, sequence diagrams, and data-flow models.',
  },
  {
    id: 'crew-security',
    name: 'Security',
    role: 'Security Engineer',
    team: 'analysis_architecture',
    teamLabel: TEAM_LABELS.analysis_architecture,
    tools: ['read_file', 'search_web', 'run_command'],
    defaultPhases: [3, 7, 8],
    summary: 'Performs threat modeling, auth/RBAC design, secret hygiene checks, dependency audits, and security reviews.',
  },

  // Design Team (9-11)
  {
    id: 'crew-pixel',
    name: 'Pixel',
    role: 'UI/UX Designer',
    team: 'design',
    teamLabel: TEAM_LABELS.design,
    tools: ['read_file', 'write_file'],
    defaultPhases: [4],
    summary: 'Designs user flows, information architecture, wireframes, responsive layouts, and accessibility specifications.',
  },
  {
    id: 'crew-artist',
    name: 'Artist',
    role: 'Visual Designer',
    team: 'design',
    teamLabel: TEAM_LABELS.design,
    tools: ['read_file', 'write_file'],
    defaultPhases: [4],
    summary: 'Establishes cohesive design tokens, typography, color palettes, iconography, and visual identity guidelines.',
  },
  {
    id: 'crew-prototype',
    name: 'Prototype',
    role: 'Prototype Engineer',
    team: 'design',
    teamLabel: TEAM_LABELS.design,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command'],
    defaultPhases: [4],
    summary: 'Builds interactive clickable UI prototypes and component sandboxes to validate UX before full implementation.',
  },

  // Development Team (12-17)
  {
    id: 'crew-data',
    name: 'Data',
    role: 'Database Engineer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command'],
    defaultPhases: [3, 6],
    summary: 'Designs normalized schemas, indexes, migrations, data-access layers, and seed scripts.',
  },
  {
    id: 'crew-api',
    name: 'API',
    role: 'Backend Developer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [6],
    summary: 'Implements backend APIs, business logic, authentication, validation, error handling, and server tests.',
  },
  {
    id: 'crew-frontend',
    name: 'Frontend',
    role: 'Frontend Developer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [6],
    summary: 'Builds responsive web interfaces, client state management, API integration, and frontend tests.',
  },
  {
    id: 'crew-mobile',
    name: 'Mobile',
    role: 'Mobile Developer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [6],
    summary: 'Develops cross-platform or native mobile applications with offline support and device APIs.',
  },
  {
    id: 'crew-integrator',
    name: 'Integrator',
    role: 'Integration Engineer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'search_web'],
    defaultPhases: [6],
    summary: 'Integrates external APIs, webhooks, OAuth providers, payment gateways, and messaging services safely.',
  },
  {
    id: 'crew-devops',
    name: 'DevOps',
    role: 'DevOps Engineer',
    team: 'development',
    teamLabel: TEAM_LABELS.development,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [6, 8],
    summary: 'Configures Docker, CI/CD pipelines, environment validation, infrastructure configs, and deployment checklists.',
  },

  // Quality Assurance Team (18-21)
  {
    id: 'crew-tester',
    name: 'Tester',
    role: 'QA Engineer',
    team: 'quality_assurance',
    teamLabel: TEAM_LABELS.quality_assurance,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [7],
    summary: 'Authors and runs unit, integration, end-to-end, and functional test suites verifying acceptance criteria.',
  },
  {
    id: 'crew-debugger',
    name: 'Debugger',
    role: 'Debugging Specialist',
    team: 'quality_assurance',
    teamLabel: TEAM_LABELS.quality_assurance,
    tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'],
    defaultPhases: [6, 7],
    summary: 'Performs root-cause diagnosis and surgical fixes for build failures, test regressions, and runtime bugs.',
  },
  {
    id: 'crew-auditor',
    name: 'Auditor',
    role: 'Code Reviewer',
    team: 'quality_assurance',
    teamLabel: TEAM_LABELS.quality_assurance,
    tools: ['read_file', 'run_command'],
    defaultPhases: [7],
    summary: 'Audits diffs for correctness, maintainability, coding standards, type safety, and architectural alignment.',
  },
  {
    id: 'crew-performance',
    name: 'Performance',
    role: 'Performance Engineer',
    team: 'quality_assurance',
    teamLabel: TEAM_LABELS.quality_assurance,
    tools: ['read_file', 'run_command'],
    defaultPhases: [7],
    summary: 'Profiles bundle size, database queries, API latency, and memory usage to eliminate bottlenecks.',
  },

  // Research & Documentation Team (22-24)
  {
    id: 'crew-researcher',
    name: 'Researcher',
    role: 'Technical Researcher',
    team: 'research_docs',
    teamLabel: TEAM_LABELS.research_docs,
    tools: ['read_file', 'write_file', 'search_web'],
    defaultPhases: [1, 3, 6],
    summary: 'Evaluates libraries, API documentation, standards, and technical feasibility with evidence-backed briefs.',
  },
  {
    id: 'crew-writer',
    name: 'Writer',
    role: 'Documentation Engineer',
    team: 'research_docs',
    teamLabel: TEAM_LABELS.research_docs,
    tools: ['read_file', 'edit_file', 'write_file'],
    defaultPhases: [9],
    summary: 'Produces technical documentation, README setup guides, API references, and project completion reports.',
  },
  {
    id: 'crew-memory',
    name: 'Memory',
    role: 'Knowledge Manager',
    team: 'research_docs',
    teamLabel: TEAM_LABELS.research_docs,
    tools: ['read_file', 'write_file'],
    defaultPhases: [2, 3, 5, 7, 9],
    summary: 'Maintains persistent project memory, decision logs, compressed context summaries, and verified handoff checkpoints.',
  },
] as const;

export const AGENT_ID_SET = new Set(AGENT_CATALOG.map((a) => a.id));

export function getAgentDefinition(id: string): AgentDefinition | undefined {
  return AGENT_CATALOG.find((a) => a.id === id);
}
