import React, { useEffect, useState } from 'react';
import type {
  ContextRolloverMode,
  DashboardTheme,
  ModelRoutingPolicy,
  PermissionPreferences,
  PermissionProfile,
  TokenEfficiencyMode,
  TokenOptimizationConfig,
  TokenSavingsSummary,
  WorkflowProfilePreference,
} from '@ai-dev-crew/shared';
import type { QuotaSummaryPayload } from '../types.js';
import {
  IconArrowLeft,
  IconCheck,
  IconChevronDown,
  IconClock,
  IconGauge,
  IconInfo,
  IconLayers,
  IconMinimize,
  IconPalette,
  IconRefresh,
  IconSettings,
  IconShieldCheck,
  IconSliders,
  IconZap,
} from './Icons.js';

export interface SettingsPanelProps {
  theme: DashboardTheme;
  tokenOptimization: TokenOptimizationConfig | undefined;
  tokenSavings: TokenSavingsSummary | undefined;
  permissionPreferences: PermissionPreferences | undefined;
  rolloverMode: ContextRolloverMode | null;
  quota: QuotaSummaryPayload | null;
  hasActiveProject: boolean;
  hasAutoPrunedSkills: boolean;
  busy: boolean;
  onBack: () => void;
  onThemeChange: (theme: DashboardTheme) => void;
  onUpdateTokenSettings: (patch: {
    mode?: TokenEfficiencyMode;
    modelRouting?: ModelRoutingPolicy;
    defaultWorkflowProfile?: WorkflowProfilePreference;
    compactSkillBodies?: boolean;
    autoPruneProjectSkills?: boolean;
    compactMcpResponses?: boolean;
    mergeLightweightPhases?: boolean;
    maxSubagentSummaryWords?: number;
  }) => void;
  onSlimSkills: (skillId?: string, restoreFull?: boolean) => void;
  onSyncProjectSkills: (restoreAll?: boolean) => void;
  onUpdatePermissions: (
    patch: Partial<PermissionPreferences> & { profile?: PermissionProfile },
  ) => void;
  onRolloverChange: (mode: ContextRolloverMode) => void;
  onUpdateQuota: (patch: {
    resetWindowNow?: boolean;
    softWarningMinutes?: number;
    hardStopMinutes?: number;
  }) => void;
}

type SettingsSection = 'all' | 'appearance' | 'tokens' | 'permissions' | 'quota';

const THEME_CARDS: Array<{
  id: DashboardTheme;
  name: string;
  desc: string;
  swatches: string[];
}> = [
  {
    id: 'helion-midnight',
    name: 'Helion Midnight',
    desc: 'Obsidian navy with electric accents',
    swatches: ['#080D1B', '#101A30', '#087BFF', '#00D9FF', '#8B5CF6'],
  },
  {
    id: 'helion-light',
    name: 'Helion Daylight',
    desc: 'Crisp studio light theme',
    swatches: ['#F3F6FC', '#FFFFFF', '#087BFF', '#0094B8', '#7C3AED'],
  },
  {
    id: 'graphite-slate',
    name: 'Graphite Slate',
    desc: 'Cool dark slate with emerald highlights',
    swatches: ['#0B1019', '#121A28', '#38BDF8', '#34D399', '#A78BFA'],
  },
  {
    id: 'host',
    name: 'Antigravity Host',
    desc: 'Syncs with your active IDE theme',
    swatches: ['#1E293B', '#334155', '#087BFF', '#00D68F', '#FFAA36'],
  },
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  theme,
  tokenOptimization,
  tokenSavings,
  permissionPreferences,
  rolloverMode,
  quota,
  hasActiveProject,
  hasAutoPrunedSkills,
  busy,
  onBack,
  onThemeChange,
  onUpdateTokenSettings,
  onSlimSkills,
  onSyncProjectSkills,
  onUpdatePermissions,
  onRolloverChange,
  onUpdateQuota,
}) => {
  const [sectionFilter, setSectionFilter] = useState<SettingsSection>('all');
  const [advancedControlsOpen, setAdvancedControlsOpen] = useState<boolean>(false);
  const [softWarnInput, setSoftWarnInput] = useState<number>(
    quota?.state.softWarningMinutes ?? 255,
  );
  const [hardStopInput, setHardStopInput] = useState<number>(
    quota?.state.hardStopMinutes ?? 280,
  );

  useEffect(() => {
    if (quota?.state) {
      setSoftWarnInput(quota.state.softWarningMinutes);
      setHardStopInput(quota.state.hardStopMinutes);
    }
  }, [quota?.state.softWarningMinutes, quota?.state.hardStopMinutes]);

  const showSection = (key: Exclude<SettingsSection, 'all'>) =>
    sectionFilter === 'all' || sectionFilter === key;

  return (
    <div className="settings-page tab-panel">
      {/* Settings Top Bar */}
      <div className="card settings-header">
        <div className="settings-header-left">
          <button type="button" className="btn-with-icon" onClick={onBack}>
            <IconArrowLeft size={14} />
            <span>Back to Dashboard</span>
          </button>
          <div>
            <div className="settings-title">
              <IconSettings size={15} className="accent-icon" />
              <span>Helion Crew Settings</span>
            </div>
            <div className="brand-sub">
              Configure appearance, token optimization, model routing, safety gates, and quota limits
            </div>
          </div>
        </div>

        <div className="settings-nav-pills">
          {(
            [
              ['all', 'All Settings'],
              ['appearance', 'Appearance'],
              ['tokens', 'Tokens & Models'],
              ['permissions', 'Permissions'],
              ['quota', 'Context & Quota'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`filter-pill ${sectionFilter === key ? 'active' : ''}`}
              onClick={() => setSectionFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Section 1: Appearance & Theme */}
      {showSection('appearance') && (
        <div className="card settings-section">
          <div className="settings-section-head">
            <div className="card-title-icon">
              <IconPalette size={15} className="violet-icon" />
              <h2 className="settings-section-title">Appearance &amp; Theme</h2>
            </div>
            <span className="brand-sub">Saved locally and synced to plugin preferences</span>
          </div>

          <div className="theme-swatch-grid">
            {THEME_CARDS.map((card) => {
              const active = theme === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  className={`theme-swatch-card ${active ? 'active' : ''}`}
                  onClick={() => onThemeChange(card.id)}
                >
                  <div className="theme-swatch-top">
                    <span className="theme-swatch-name">{card.name}</span>
                    {active && (
                      <span className="badge completed">
                        <IconCheck size={11} strokeWidth={2.4} />
                        Active
                      </span>
                    )}
                  </div>
                  <div className="theme-swatch-desc">{card.desc}</div>
                  <div className="theme-swatch-dots">
                    {card.swatches.map((hex, i) => (
                      <span
                        key={`${card.id}-${i}`}
                        className="swatch-dot"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Section 2: Token Optimizer & Model Routing */}
      {showSection('tokens') && (
        <div className="card settings-section">
          <div className="settings-section-head">
            <div className="card-title-icon">
              <IconZap size={15} className="violet-icon" />
              <h2 className="settings-section-title">Token Optimizer &amp; Model Routing</h2>
            </div>
            {tokenOptimization && (
              <span className="badge violet">
                {tokenOptimization.mode} · {tokenOptimization.modelRouting}
              </span>
            )}
          </div>

          {/* Live Token Optimizer Summary Strip (Moved into Settings) */}
          {tokenSavings && (
            <div className="settings-subpanel token-strip">
              <div className="token-strip-inner">
                <div className="token-strip-info">
                  <div className="token-strip-badges">
                    <span className="kpi-label">Live token footprint (estimated)</span>
                    <span className="badge completed">
                      -{tokenSavings.turnOverheadSavedPercent}% per-turn overhead
                    </span>
                    <span className="badge idle">
                      Skills: {tokenSavings.activeSkillsCount}/{tokenSavings.totalSkillsCount} active
                      {tokenSavings.skillsBytesSavedPercent > 0
                        ? ` · -${tokenSavings.skillsBytesSavedPercent}% KB`
                        : ''}
                    </span>
                    <span className="badge violet">
                      {tokenSavings.modelRouting === 'task_adaptive'
                        ? `Task-Adaptive (${tokenSavings.hydrogenTasksCount} Hydrogen · ${tokenSavings.frontierTasksCount} Neon/Carbon/Claude 5.5)`
                        : 'User Selected Model Only (inherit)'}
                    </span>
                  </div>
                  <div className="brand-sub" style={{ marginTop: 5 }}>
                    Per-turn prompt baseline: ~{tokenSavings.activeTurnOverheadTokens} est. tokens
                    (down from ~{tokenSavings.baselineTurnOverheadTokens}) ·{' '}
                    {tokenSavings.slimmedSkillsCount} slimmed skill(s) ·{' '}
                    {tokenSavings.autoPrunedSkillsCount} stack-pruned skill(s)
                  </div>
                </div>
                <div className="token-strip-actions">
                  <button
                    type="button"
                    className="btn-primary btn-with-icon"
                    disabled={busy}
                    onClick={() => onSlimSkills(undefined, false)}
                  >
                    <IconMinimize size={13} />
                    <span>Slim All Skills (&le;3 KB)</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onSlimSkills(undefined, true)}
                  >
                    Restore Full Guides
                  </button>
                  {hasActiveProject && (
                    <button
                      type="button"
                      className="btn-with-icon"
                      disabled={busy}
                      onClick={() => onSyncProjectSkills(false)}
                    >
                      <IconLayers size={13} />
                      <span>Sync Stack Skills</span>
                    </button>
                  )}
                  {hasAutoPrunedSkills && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSyncProjectSkills(true)}
                    >
                      Restore Auto-Pruned
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tokenOptimization && (
            <>
              <div className="settings-group-label">Token efficiency preset</div>
              <div className="preset-card-grid">
                {(
                  [
                    [
                      'balanced',
                      'Balanced (Recommended)',
                      'Cuts token usage on routine tasks while keeping frontier models for complex code.',
                    ],
                    [
                      'economy',
                      'Economy (Max Save)',
                      'Maximum token savings using fast models and compressed context.',
                    ],
                    [
                      'max_quality',
                      'Max Quality',
                      'No compression or auto-switching; always uses your selected model.',
                    ],
                  ] as const
                ).map(([modeKey, title, desc]) => {
                  const active = tokenOptimization.mode === modeKey;
                  return (
                    <button
                      key={modeKey}
                      type="button"
                      disabled={busy}
                      className={`preset-card ${active ? 'active' : ''}`}
                      onClick={() => onUpdateTokenSettings({ mode: modeKey })}
                    >
                      <div className="preset-card-head">
                        <strong>{title}</strong>
                        {active && <span className="badge completed">Selected</span>}
                      </div>
                      <div className="brand-sub">{desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="settings-group-label">Per-task model routing preference</div>
              <div className="preset-card-grid two-col">
                {(
                  [
                    [
                      'task_adaptive',
                      'Task-Adaptive (Hydrogen + Selected Frontier)',
                      'Routes simple tasks to fast models and complex tasks to frontier models.',
                    ],
                    [
                      'user_selected',
                      'User Selected Model Only (inherit)',
                      'Locks all tasks and subagents to your selected model with zero auto-switching.',
                    ],
                  ] as const
                ).map(([policyKey, title, desc]) => {
                  const active = tokenOptimization.modelRouting === policyKey;
                  return (
                    <button
                      key={policyKey}
                      type="button"
                      disabled={busy || tokenOptimization.mode === 'max_quality'}
                      className={`preset-card ${active ? 'active' : ''}`}
                      onClick={() => onUpdateTokenSettings({ modelRouting: policyKey })}
                    >
                      <div className="preset-card-head">
                        <strong>{title}</strong>
                        {active && <span className="badge violet">Active</span>}
                      </div>
                      <div className="brand-sub">{desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="settings-group-label">Default project workflow sizing (avoid 9-phase overhead on small projects)</div>
              <div className="preset-card-grid">
                {(
                  [
                    [
                      'auto',
                      'Auto-Detect (Recommended)',
                      'Matches pipeline depth to each project automatically (2, 3, 6, or 9 stages).',
                    ],
                    [
                      'micro',
                      'Express (2 Phases)',
                      'Jumps directly to Build (P6) and Verify/Review (P7) for quick scripts & fixes.',
                    ],
                    [
                      'small',
                      'Lean (3 Phases)',
                      '1-page spec (P2), Test-First Build (P6), and QA/Security Gate (P7).',
                    ],
                    [
                      'standard',
                      'Standard (6 Stages)',
                      'Balanced full-stack workflow with merged P1+2, P8+9, and P5 folded into P3.',
                    ],
                    [
                      'enterprise',
                      'Enterprise (Full 9 Phases)',
                      'Full 9-phase governance with dedicated docs and P3–P8 adversarial reviews.',
                    ],
                  ] as const
                ).map(([wfKey, title, desc]) => {
                  const currentPref = tokenOptimization.defaultWorkflowProfile ?? 'auto';
                  const active = currentPref === wfKey;
                  return (
                    <button
                      key={wfKey}
                      type="button"
                      disabled={busy}
                      className={`preset-card ${active ? 'active' : ''}`}
                      onClick={() => onUpdateTokenSettings({ defaultWorkflowProfile: wfKey })}
                    >
                      <div className="preset-card-head">
                        <strong>{title}</strong>
                        {active && <span className="badge completed">Selected</span>}
                      </div>
                      <div className="brand-sub">{desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="settings-accordion">
                <button
                  type="button"
                  className="settings-accordion-trigger"
                  aria-expanded={advancedControlsOpen}
                  onClick={() => setAdvancedControlsOpen((open) => !open)}
                >
                  <span className="settings-accordion-title">
                    <IconSliders size={13} className="accent-icon" />
                    <span>Advanced optimization controls</span>
                  </span>
                  <span className="settings-accordion-meta">
                    <span className="brand-sub">
                      {[
                        tokenOptimization.compactSkillBodies,
                        tokenOptimization.autoPruneProjectSkills,
                        tokenOptimization.compactMcpResponses,
                        tokenOptimization.mergeLightweightPhases,
                      ].filter(Boolean).length}
                      /4 enabled · {tokenOptimization.maxSubagentSummaryWords}w cap
                    </span>
                    <IconChevronDown
                      size={14}
                      className={`settings-accordion-chevron ${advancedControlsOpen ? 'open' : ''}`}
                    />
                  </span>
                </button>

                {advancedControlsOpen && (
                  <div className="settings-accordion-body">
                    <div className="settings-toggle-grid">
                      {(
                        [
                          [
                            'compactSkillBodies',
                            'Compact skill files',
                            'Compacts SKILL.md bodies to <=3 KB with full-guide reference',
                          ],
                          [
                            'autoPruneProjectSkills',
                            'Auto-prune unrelated stack skills',
                            'Prunes unrelated stack skills on team selection',
                          ],
                          [
                            'compactMcpResponses',
                            'Compact MCP tool responses',
                            'Compacts model-facing MCP tool responses',
                          ],
                          [
                            'mergeLightweightPhases',
                            'Merge lightweight phases',
                            'Fast-Track merges lightweight phases (P1+P2, P8+P9)',
                          ],
                        ] as const
                      ).map(([field, label, tooltip]) => (
                        <label key={field} className="settings-check-item settings-check-with-tip">
                          <span className="settings-check-left">
                            <input
                              type="checkbox"
                              checked={tokenOptimization[field]}
                              disabled={busy}
                              onChange={(e) =>
                                onUpdateTokenSettings({ [field]: e.target.checked })
                              }
                            />
                            <span>{label}</span>
                          </span>
                          <span
                            className="info-tooltip-trigger"
                            title={tooltip}
                            data-tooltip={tooltip}
                            aria-label={tooltip}
                            tabIndex={0}
                            onClick={(e) => e.preventDefault()}
                          >
                            <IconInfo size={13} />
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="settings-inline-row">
                      <span className="brand-sub">Max subagent summary word cap:</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {[140, 180, 300].map((cap) => (
                          <button
                            key={cap}
                            type="button"
                            disabled={busy}
                            className={`filter-pill ${tokenOptimization.maxSubagentSummaryWords === cap ? 'active' : ''}`}
                            onClick={() =>
                              onUpdateTokenSettings({ maxSubagentSummaryWords: cap })
                            }
                          >
                            {cap} words
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Section 3: Safety & Permission Gates */}
      {showSection('permissions') && permissionPreferences && (
        <div className="card settings-section">
          <div className="settings-section-head">
            <div className="card-title-icon">
              <IconShieldCheck size={15} className="accent-icon" />
              <h2 className="settings-section-title">Safety &amp; Permission Gates</h2>
            </div>
            <span className="badge idle">Profile: {permissionPreferences.profile}</span>
          </div>

          <div className="brand-sub" style={{ marginBottom: 10 }}>
            Choose when the crew pauses for explicit user approval. Catastrophic commands (`rm -rf /`,
            `git push --force`, `DROP DATABASE`, `curl | sh`) and hardcoded secret writes remain
            permanently blocked in all profiles.
          </div>

          <div className="preset-card-grid">
            {(
              [
                [
                  'essential',
                  'Essential Only (Recommended)',
                  'No nagging on normal edits or phase boundaries; pauses only for production deploys, secrets, destructive Git, risky deps, and imported scripts.',
                ],
                [
                  'autonomous',
                  'Autonomous (Deploy-Only)',
                  'Smooth end-to-end execution across Phases 1–9; pauses strictly for production deploys, destructive Git, and sensitive secret files.',
                ],
                [
                  'strict',
                  'Strict Checkpoints',
                  'Pauses for explicit approval at every major phase transition and existing file overwrite.',
                ],
              ] as const
            ).map(([profileKey, title, desc]) => {
              const active = permissionPreferences.profile === profileKey;
              return (
                <button
                  key={profileKey}
                  type="button"
                  disabled={busy}
                  className={`preset-card ${active ? 'active' : ''}`}
                  onClick={() => onUpdatePermissions({ profile: profileKey })}
                >
                  <div className="preset-card-head">
                    <strong>{title}</strong>
                    {active && <span className="badge completed">Selected</span>}
                  </div>
                  <div className="brand-sub">{desc}</div>
                </button>
              );
            })}
          </div>

          <div className="settings-group-label">Per-category approval switches</div>
          <div className="settings-toggle-grid">
            {(
              [
                ['confirmProductionDeploy', 'Production Deployments'],
                ['confirmSensitiveFiles', 'Sensitive Files (.env, .key)'],
                ['confirmDestructiveGit', 'Destructive Git (reset --hard)'],
                ['confirmImportedSkillScripts', 'Imported Skill Scripts'],
                ['confirmRiskyDependencies', 'Risky Global Installs'],
                ['confirmPhaseCheckpoints', 'Every Phase Transition'],
                ['confirmFileOverwrites', 'Existing File Overwrites'],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="settings-check-item">
                <input
                  type="checkbox"
                  checked={permissionPreferences[field]}
                  disabled={busy}
                  onChange={(e) => onUpdatePermissions({ [field]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Section 4: Context Rollover & 5-Hour Quota Guard */}
      {showSection('quota') && (
        <div className="card settings-section">
          <div className="settings-section-head">
            <div className="card-title-icon">
              <IconClock size={15} className="accent-icon" />
              <h2 className="settings-section-title">Context Rollover &amp; 5-Hour Quota Guard</h2>
            </div>
            {quota && (
              <span className={`badge ${quota.state.status}`}>
                {quota.elapsedMinutes}/{quota.state.windowDurationMinutes}m · {quota.state.status}
              </span>
            )}
          </div>

          <div className="settings-two-col">
            <div className="settings-subpanel">
              <div className="card-title-icon" style={{ marginBottom: 6 }}>
                <IconGauge size={14} />
                <strong>Context window rollover policy</strong>
              </div>
              <div className="brand-sub" style={{ marginBottom: 10 }}>
                Decides how Atlas handles critical context load (&gt;=82% estimated) after saving a
                verified checkpoint.
              </div>
              {rolloverMode ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={busy}
                    className={rolloverMode === 'pause_and_prompt' ? 'btn-primary' : ''}
                    onClick={() => onRolloverChange('pause_and_prompt')}
                  >
                    Pause + /compact
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={rolloverMode === 'auto_new_conversation' ? 'btn-primary' : ''}
                    onClick={() => onRolloverChange('auto_new_conversation')}
                  >
                    Auto New Chat
                  </button>
                </div>
              ) : (
                <div className="brand-sub">
                  Initialize or select a project workspace to configure its context rollover policy.
                </div>
              )}
            </div>

            <div className="settings-subpanel">
              <div className="card-title-icon" style={{ marginBottom: 6 }}>
                <IconClock size={14} />
                <strong>5-hour rolling window thresholds</strong>
              </div>
              <div className="brand-sub" style={{ marginBottom: 10 }}>
                Automatically saves a checkpoint and halts cleanly before hitting Antigravity&apos;s
                5-hour usage window limit.
              </div>
              <div className="quota-threshold-row">
                <label className="quota-input-field">
                  <span className="brand-sub">Soft Warning (min)</span>
                  <input
                    type="number"
                    min={30}
                    max={290}
                    value={softWarnInput}
                    disabled={busy}
                    onChange={(e) => setSoftWarnInput(Number(e.target.value))}
                  />
                </label>
                <label className="quota-input-field">
                  <span className="brand-sub">Hard Auto-Stop (min)</span>
                  <input
                    type="number"
                    min={30}
                    max={295}
                    value={hardStopInput}
                    disabled={busy}
                    onChange={(e) => setHardStopInput(Number(e.target.value))}
                  />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    busy ||
                    softWarnInput < 30 ||
                    hardStopInput < softWarnInput ||
                    hardStopInput > 295
                  }
                  onClick={() =>
                    onUpdateQuota({
                      softWarningMinutes: softWarnInput,
                      hardStopMinutes: hardStopInput,
                    })
                  }
                >
                  Save Thresholds
                </button>
                <button
                  type="button"
                  className="btn-with-icon"
                  disabled={busy}
                  onClick={() => onUpdateQuota({ resetWindowNow: true })}
                >
                  <IconRefresh size={13} />
                  <span>Sync / Reset 5h Window</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
