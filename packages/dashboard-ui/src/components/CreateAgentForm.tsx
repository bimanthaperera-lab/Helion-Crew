import React, { useState } from 'react';
import { TEAM_LABELS, type AgentTeam, type NativeTool } from '@ai-dev-crew/shared';

const ALL_TOOLS: NativeTool[] = [
  'read_file',
  'edit_file',
  'write_file',
  'run_command',
  'manage_task',
  'search_web',
];

export interface NewAgentPayload {
  name: string;
  role: string;
  team: AgentTeam;
  summary: string;
  tools: NativeTool[];
  customInstructions?: string;
}

interface Props {
  busy: boolean;
  onCreate: (payload: NewAgentPayload) => void;
  onCancel: () => void;
}

export const CreateAgentForm: React.FC<Props> = ({ busy, onCreate, onCancel }) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [team, setTeam] = useState<AgentTeam>('custom');
  const [summary, setSummary] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [tools, setTools] = useState<NativeTool[]>([
    'read_file',
    'edit_file',
    'write_file',
    'run_command',
  ]);

  const toggleTool = (t: NativeTool) => {
    setTools((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const canSubmit = name.trim().length > 0 && role.trim().length > 0 && summary.trim().length > 0;

  return (
    <div className="card" style={{ marginBottom: 14, borderColor: 'var(--accent)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h3 className="team-heading" style={{ margin: 0 }}>
          Create New Custom Agent
        </h3>
        <button onClick={onCancel}>Cancel</button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <input
          placeholder="Agent Name (e.g. Nova, DataViz, MLBot)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          placeholder="Role Title (e.g. AI/ML Engineer, SEO Specialist)"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        />
        <select value={team} onChange={(e) => setTeam(e.target.value as AgentTeam)}>
          {(Object.entries(TEAM_LABELS) as Array<[AgentTeam, string]>).map(([k, label]) => (
            <option key={k} value={k}>
              Team: {label}
            </option>
          ))}
        </select>
      </div>

      <input
        style={{ width: '100%', marginBottom: 8 }}
        placeholder="Core Responsibilities Summary (1–2 sentences)"
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
      />

      <textarea
        rows={3}
        style={{ width: '100%', marginBottom: 8, resize: 'vertical' }}
        placeholder="Optional Custom Instructions / Guidelines for this specialist..."
        value={customInstructions}
        onChange={(e) => setCustomInstructions(e.target.value)}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5 }}>
          <span className="brand-sub">Tools:</span>
          {ALL_TOOLS.map((t) => (
            <label
              key={t}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '3px 7px',
                borderRadius: 6,
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-secondary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={tools.includes(t)}
                onChange={() => toggleTool(t)}
              />
              <span>{t}</span>
            </label>
          ))}
        </div>

        <button
          className="btn-primary"
          disabled={busy || !canSubmit || tools.length === 0}
          onClick={() => {
            onCreate({
              name: name.trim(),
              role: role.trim(),
              team,
              summary: summary.trim(),
              tools,
              customInstructions: customInstructions.trim() || undefined,
            });
          }}
        >
          {busy ? 'Creating...' : 'Create Agent'}
        </button>
      </div>
    </div>
  );
};
