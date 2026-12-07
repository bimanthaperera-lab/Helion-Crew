import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  WORKFLOW_PROFILES,
  type WorkflowProfilePreference,
} from '@ai-dev-crew/shared';
import {
  IconCheck,
  IconCheckCircle,
  IconFolderKanban,
  IconPlus,
  IconSparkles,
  IconX,
} from './Icons.js';

export interface StartNewProjectPayload {
  name: string;
  idea: string;
  projectType: string;
  workflowProfile: WorkflowProfilePreference;
  workspacePath?: string;
}

export interface ManualLaunchHandoff {
  projectName: string;
  workspacePath: string;
  kickoffPrompt: string;
}

interface Props {
  busy: boolean;
  canMessage: boolean;
  defaultProjectsRoot?: string;
  defaultWorkflowProfile?: WorkflowProfilePreference;
  handoff: ManualLaunchHandoff | null;
  onBrowseFolder: (initialPath?: string) => Promise<string | null>;
  onStart: (payload: StartNewProjectPayload) => void;
  onClose: () => void;
}

const PROJECT_TYPES: Array<{ value: string; label: string }> = [
  { value: 'fullstack-web', label: 'Full-Stack Web App' },
  { value: 'frontend-web', label: 'Frontend Web App' },
  { value: 'backend-api', label: 'Backend API / Service' },
  { value: 'mobile-app', label: 'Mobile App (iOS / Android)' },
  { value: 'landing-page', label: 'Landing Page / Marketing Site' },
  { value: 'cli-tool', label: 'CLI Tool / Automation' },
  { value: 'library', label: 'Package / Library' },
];

function previewSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'my-new-project';
}

export const NewProjectModal: React.FC<Props> = ({
  busy,
  canMessage,
  defaultProjectsRoot,
  defaultWorkflowProfile = 'auto',
  handoff,
  onBrowseFolder,
  onStart,
  onClose,
}) => {
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  const [name, setName] = useState('');
  const [idea, setIdea] = useState('');
  const [projectType, setProjectType] = useState('fullstack-web');
  const [workflowProfile, setWorkflowProfile] =
    useState<WorkflowProfilePreference>(defaultWorkflowProfile);
  const [workspacePath, setWorkspacePath] = useState('');
  const [pickingFolder, setPickingFolder] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !pickingFolder) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, pickingFolder, onClose]);

  const suggestedPath = useMemo(() => {
    const slug = previewSlug(name);
    if (!defaultProjectsRoot) return slug;
    const sep = defaultProjectsRoot.includes('\\') ? '\\' : '/';
    return `${defaultProjectsRoot.replace(/[\\/]+$/, '')}${sep}${slug}`;
  }, [defaultProjectsRoot, name]);

  const canSubmit = !busy && !pickingFolder && name.trim().length > 0 && idea.trim().length > 0;

  const handleBrowse = async () => {
    if (busy || pickingFolder) return;
    setPickingFolder(true);
    try {
      const selected = await onBrowseFolder(workspacePath.trim() || defaultProjectsRoot);
      if (selected) {
        setWorkspacePath(selected);
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onStart({
      name: name.trim(),
      idea: idea.trim(),
      projectType,
      workflowProfile,
      workspacePath: workspacePath.trim() || undefined,
    });
  };

  const handleCopyPrompt = async () => {
    if (!handoff) return;
    try {
      await navigator.clipboard.writeText(handoff.kickoffPrompt);
      setCopied(true);
    } catch {
      if (promptRef.current) {
        promptRef.current.focus();
        promptRef.current.select();
        document.execCommand('copy');
        setCopied(true);
      }
    }
    window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-project-modal-title"
      >
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-title-icon">
              {handoff ? <IconCheckCircle size={17} /> : <IconFolderKanban size={17} />}
            </span>
            <div>
              <h2 id="new-project-modal-title" className="modal-title">
                {handoff ? 'Project Workspace Ready' : 'Start New Project'}
              </h2>
              <p className="modal-subtitle">
                {handoff
                  ? 'Isolated workspace initialized at 0% context — open a new Antigravity chat to begin.'
                  : 'Creates an isolated workspace (0% context) and starts Atlas in a fresh conversation.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-only-btn"
            aria-label="Close modal"
            disabled={busy}
            onClick={onClose}
          >
            <IconX size={15} />
          </button>
        </div>

        {handoff ? (
          <div className="modal-body">
            <div className="new-project-callout success">
              <IconCheckCircle size={15} />
              <span>
                <strong>{handoff.projectName}</strong> is initialized and selected in the Dashboard at{' '}
                <code>{handoff.workspacePath}</code>.
              </span>
            </div>

            <label className="modal-field">
              <span className="modal-field-label">
                Kickoff Prompt — paste into a New Conversation (+) in Antigravity
              </span>
              <textarea
                ref={promptRef}
                readOnly
                rows={6}
                className="modal-textarea modal-mono"
                value={handoff.kickoffPrompt}
              />
            </label>

            <div className="modal-footer">
              <button type="button" onClick={onClose}>
                Done — View Project
              </button>
              <button
                type="button"
                className="btn-primary btn-with-icon"
                onClick={() => void handleCopyPrompt()}
              >
                {copied ? <IconCheck size={14} /> : <IconSparkles size={14} />}
                <span>{copied ? 'Prompt Copied!' : 'Copy Kickoff Prompt'}</span>
              </button>
            </div>
          </div>
        ) : (
          <form className="modal-body" onSubmit={handleSubmit}>
            <div className="modal-grid-2">
              <label className="modal-field">
                <span className="modal-field-label">Project Name *</span>
                <input
                  ref={nameInputRef}
                  type="text"
                  required
                  placeholder="e.g. PulseBill SaaS"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>

              <label className="modal-field">
                <span className="modal-field-label">Project Type</span>
                <select
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value)}
                >
                  {PROJECT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="modal-field">
              <span className="modal-field-label">What do you want the crew to build? *</span>
              <textarea
                rows={3}
                required
                className="modal-textarea"
                placeholder="Describe your app idea, key features, or stack preferences..."
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
              />
            </label>

            <label className="modal-field">
              <span className="modal-field-label">Workflow Sizing</span>
              <select
                value={workflowProfile}
                onChange={(e) =>
                  setWorkflowProfile(e.target.value as WorkflowProfilePreference)
                }
              >
                <option value="auto">Auto — Smart Sizing (Recommended)</option>
                {(['micro', 'small', 'standard', 'enterprise'] as const).map((key) => {
                  const p = WORKFLOW_PROFILES[key];
                  return (
                    <option key={key} value={key}>
                      {p.shortBadge} — {p.label} ({p.estimatedSavingsLabel})
                    </option>
                  );
                })}
              </select>
            </label>

            <div className="modal-field">
              <label htmlFor="new-project-workspace-input" className="modal-field-label">
                Workspace Folder (optional)
              </label>
              <div className="modal-folder-row">
                <input
                  id="new-project-workspace-input"
                  type="text"
                  placeholder={suggestedPath}
                  value={workspacePath}
                  onChange={(e) => setWorkspacePath(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-with-icon modal-browse-btn"
                  disabled={busy || pickingFolder}
                  title="Choose an existing or new folder on your PC"
                  onClick={() => void handleBrowse()}
                >
                  <IconFolderKanban size={14} />
                  <span>{pickingFolder ? 'Choosing...' : 'Browse'}</span>
                </button>
              </div>
            </div>

            <div className="new-project-callout">
              <IconSparkles size={14} />
              <span>
                {canMessage
                  ? 'Clicking Launch creates the workspace at 0% context and starts a brand-new Antigravity conversation with Atlas automatically.'
                  : 'Creates the isolated workspace at 0% context, launches a new conversation via Antigravity when available, or gives you a 1-click kickoff prompt.'}
              </span>
            </div>

            <div className="modal-footer">
              <button type="button" disabled={busy} onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary btn-with-icon"
                disabled={!canSubmit}
              >
                <IconPlus size={14} />
                <span>{busy ? 'Launching...' : 'Launch in New Conversation'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
