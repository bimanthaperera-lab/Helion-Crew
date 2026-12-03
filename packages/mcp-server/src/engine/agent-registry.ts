import fs from 'node:fs';
import path from 'node:path';
import {
  AGENT_CATALOG,
  TEAM_LABELS,
  resolveAgentId,
  type AgentDefinition,
  type AgentTeam,
  type NativeTool,
} from '@ai-dev-crew/shared';
import { atomicWriteJson, readJsonSafe } from '../store/workspace-store.js';

const VALID_NATIVE_TOOLS = new Set<NativeTool>([
  'read_file',
  'edit_file',
  'write_file',
  'run_command',
  'manage_task',
  'search_web',
]);

interface AgentRegistryFile {
  schemaVersion: 1;
  updatedAt: string;
  agents: AgentDefinition[];
}

export interface CreateCustomAgentInput {
  name: string;
  role: string;
  team?: AgentTeam;
  summary: string;
  tools?: NativeTool[];
  customInstructions?: string;
  instructionsFilePath?: string;
  onDemandSkills?: string[];
  id?: string;
}

export interface UpdateAgentInput {
  agentId: string;
  name?: string;
  role?: string;
  summary?: string;
  team?: AgentTeam;
  tools?: NativeTool[];
  customInstructions?: string;
  instructionsFilePath?: string;
}

function readInstructionsFile(filePath: string): string {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Instructions markdown file not found: ${resolved}`);
  }
  const raw = fs.readFileSync(resolved, 'utf8');
  // Strip optional YAML frontmatter so we don't nest double frontmatter blocks
  const stripped = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();
  return stripped || raw.trim();
}

function slugifyAgentId(raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/^crew-/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  if (!clean) throw new Error('Agent name must contain at least one letter or digit.');
  return `crew-${clean}`;
}

function buildAgentMarkdown(def: AgentDefinition): string {
  const safeDesc = `${def.name} (${def.role}) — ${def.summary}`.replace(/\r?\n/g, ' ').replace(/"/g, "'");
  const toolsList = def.tools.join(', ');
  const extraBody = def.customInstructions?.trim()
    ? `\n# Custom Specialist Instructions\n${def.customInstructions.trim()}\n`
    : '';

  return [
    '---',
    `name: ${def.id}`,
    `description: "${safeDesc}"`,
    'subagent: true',
    'mainAgent: false',
    `tools: [${toolsList}]`,
    '---',
    '',
    '# Identity',
    `You are **${def.name}**, ${def.role} on the **AI Software Development Crew**, reporting to **Atlas**.`,
    '',
    '# Responsibilities',
    `- ${def.summary}`,
    '- Write concise, verified deliverables matching project architecture, acceptance criteria, and security rules.',
    '- Save working notes via `crew_save_note` and update task progress via `crew_update_task`.',
    extraBody.trimEnd(),
    '',
    '# Input Specification',
    '- `taskId`, `workspacePath`, relevant `docs/` specs, and task acceptance criteria.',
    '',
    '# Output Specification',
    '- Return a concise structured summary: `status`, `filesChanged`, `verification`, `handoffNotes`.',
    '',
    '# Communication Protocol',
    '- Operate in your own isolated context window. Post blockers or cross-team handoffs via `crew_post_message`.',
    '',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export class AgentRegistryStore {
  readonly filePath: string;
  readonly pluginAgentsDir: string | null;

  constructor(dataDir: string, pluginRoot?: string | null) {
    this.filePath = path.join(path.resolve(dataDir), 'agents-registry.json');
    this.pluginAgentsDir = pluginRoot ? path.join(path.resolve(pluginRoot), 'agents') : null;
  }

  private loadFile(): AgentRegistryFile {
    const existing = readJsonSafe<AgentRegistryFile | null>(this.filePath, null);
    if (existing && Array.isArray(existing.agents) && existing.agents.length > 0) {
      // Ensure all 10 built-in core agents exist even if upgrading from older state
      const byId = new Map(existing.agents.map((a) => [a.id, a]));
      for (const core of AGENT_CATALOG) {
        if (!byId.has(core.id)) {
          existing.agents.push({ ...core, tools: [...core.tools], defaultPhases: [...core.defaultPhases], onDemandSkills: [...core.onDemandSkills] });
        }
      }
      return existing;
    }

    const seeded: AgentRegistryFile = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      agents: AGENT_CATALOG.map((a) => ({
        ...a,
        tools: [...a.tools],
        defaultPhases: [...a.defaultPhases],
        onDemandSkills: [...a.onDemandSkills],
      })),
    };
    return seeded;
  }

  private saveFile(data: AgentRegistryFile): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    data.updatedAt = new Date().toISOString();
    atomicWriteJson(this.filePath, data);
  }

  private syncAgentMarkdown(def: AgentDefinition, isRenameOnly = false): void {
    if (!this.pluginAgentsDir) return;
    try {
      fs.mkdirSync(this.pluginAgentsDir, { recursive: true });
      const mdPath = path.join(this.pluginAgentsDir, `${def.id}.md`);

      if (isRenameOnly && !def.isCustom && fs.existsSync(mdPath)) {
        // Preserve rich built-in specialist prompt while cleanly updating Name, Role, description, and optional custom instructions
        let content = fs.readFileSync(mdPath, 'utf8');
        content = content.replace(
          /^You are \*\*[^*]+\*\*, [^\r\n]+$/m,
          `You are **${def.name}**, ${def.role} on the **AI Software Development Crew**, reporting to **Atlas**.`,
        );
        const safeDesc = `${def.name} (${def.role}) — ${def.summary}`.replace(/\r?\n/g, ' ').replace(/"/g, "'");
        content = content.replace(
          /^description:[\s\S]*?(?=\r?\nsubagent:)/m,
          `description: "${safeDesc}"`,
        );
        // Replace or append # Custom Specialist Instructions block cleanly
        content = content.replace(/\r?\n# Custom Specialist Instructions\r?\n[\s\S]*$/, '').trimEnd();
        if (def.customInstructions?.trim()) {
          content += `\n\n# Custom Specialist Instructions\n${def.customInstructions.trim()}\n`;
        } else {
          content += '\n';
        }
        fs.writeFileSync(mdPath, content, 'utf8');
        return;
      }

      fs.writeFileSync(mdPath, buildAgentMarkdown(def), 'utf8');
    } catch {
      // Never crash registry updates if plugin directory is read-only
    }
  }

  listAgents(): AgentDefinition[] {
    return this.loadFile().agents;
  }

  hasAgent(id: string): boolean {
    const resolved = resolveAgentId(id);
    return this.listAgents().some((a) => a.id === resolved || a.id === id);
  }

  getAgent(id: string): AgentDefinition | undefined {
    const resolved = resolveAgentId(id);
    const agents = this.listAgents();
    return agents.find((a) => a.id === id) ?? agents.find((a) => a.id === resolved);
  }

  createAgent(input: CreateCustomAgentInput): AgentDefinition {
    const name = input.name.trim();
    const role = input.role.trim();
    const summary = input.summary.trim();
    if (!name) throw new Error('Agent name is required.');
    if (!role) throw new Error('Agent role is required.');
    if (!summary) throw new Error('Agent summary/responsibilities are required.');

    const reg = this.loadFile();
    const id = input.id ? slugifyAgentId(input.id) : slugifyAgentId(name);
    if (reg.agents.some((a) => a.id === id)) {
      throw new Error(`An agent with ID "${id}" already exists. Choose a different name or ID.`);
    }

    const team: AgentTeam = input.team && input.team in TEAM_LABELS ? input.team : 'custom';
    const tools: NativeTool[] =
      input.tools && input.tools.length > 0
        ? [...new Set(input.tools.filter((t) => VALID_NATIVE_TOOLS.has(t)))]
        : ['read_file', 'edit_file', 'write_file', 'run_command'];

    const resolvedInstructions = input.instructionsFilePath
      ? readInstructionsFile(input.instructionsFilePath)
      : input.customInstructions?.trim() || undefined;

    const def: AgentDefinition = {
      id,
      name,
      role,
      team,
      teamLabel: TEAM_LABELS[team],
      tools,
      defaultPhases: [6],
      onDemandSkills: input.onDemandSkills ?? [],
      summary,
      isCustom: true,
      customInstructions: resolvedInstructions,
    };

    reg.agents.push(def);
    this.saveFile(reg);
    this.syncAgentMarkdown(def, false);
    return def;
  }

  updateAgent(input: UpdateAgentInput): AgentDefinition {
    const reg = this.loadFile();
    const resolved = resolveAgentId(input.agentId);
    const target = reg.agents.find((a) => a.id === input.agentId || a.id === resolved);
    if (!target) {
      throw new Error(`Agent not found: ${input.agentId}`);
    }

    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (!trimmed) throw new Error('Agent name cannot be empty.');
      target.name = trimmed;
    }
    if (input.role !== undefined) {
      const trimmed = input.role.trim();
      if (!trimmed) throw new Error('Agent role cannot be empty.');
      target.role = trimmed;
    }
    if (input.summary !== undefined && input.summary.trim()) {
      target.summary = input.summary.trim();
    }
    if (input.team !== undefined && input.team in TEAM_LABELS) {
      target.team = input.team;
      target.teamLabel = TEAM_LABELS[input.team];
    }
    if (input.tools !== undefined && input.tools.length > 0) {
      target.tools = [...new Set(input.tools.filter((t) => VALID_NATIVE_TOOLS.has(t)))];
    }
    if (input.instructionsFilePath) {
      target.customInstructions = readInstructionsFile(input.instructionsFilePath);
    } else if (input.customInstructions !== undefined) {
      target.customInstructions = input.customInstructions.trim() || undefined;
    }

    this.saveFile(reg);
    this.syncAgentMarkdown(target, true);
    return target;
  }

  deleteAgent(agentId: string): boolean {
    const reg = this.loadFile();
    const idx = reg.agents.findIndex((a) => a.id === agentId);
    if (idx < 0) return false;
    const target = reg.agents[idx];
    if (!target.isCustom) {
      throw new Error(
        `Core agent "${target.name}" (${target.id}) cannot be deleted—you can rename it or leave it inactive instead.`,
      );
    }
    reg.agents.splice(idx, 1);
    this.saveFile(reg);

    if (this.pluginAgentsDir) {
      try {
        const mdPath = path.join(this.pluginAgentsDir, `${target.id}.md`);
        if (fs.existsSync(mdPath)) fs.rmSync(mdPath, { force: true });
      } catch {
        // ignore cleanup errors
      }
    }
    return true;
  }
}
