import React from 'react';

export interface IconProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
}

const baseProps = (size = 15, strokeWidth = 1.8, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className: className ? `ui-icon ${className}` : 'ui-icon',
  'aria-hidden': true as const,
});

export const IconUsers: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

export const IconActivity: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

export const IconShieldCheck: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const IconShieldAlert: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="M12 8v4" />
    <path d="M12 16h.01" />
  </svg>
);

export const IconAlertTriangle: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </svg>
);

export const IconCheckCircle: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const IconCheck: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

export const IconRefresh: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
  </svg>
);

export const IconZap: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);

export const IconCpu: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <rect x="9" y="9" width="6" height="6" />
    <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
  </svg>
);

export const IconClock: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

export const IconGauge: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="m12 14 4-4" />
    <path d="M3.34 19a10 10 0 1 1 17.32 0" />
  </svg>
);

export const IconFolderKanban: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
    <path d="M8 10v4M12 10v2M16 10v6" />
  </svg>
);

export const IconSparkles: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
  </svg>
);

export const IconBookmark: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
  </svg>
);

export const IconTerminal: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <polyline points="4 17 10 11 4 5" />
    <line x1="12" y1="19" x2="20" y2="19" />
  </svg>
);

export const IconPlus: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

export const IconMinimize: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <polyline points="4 14 10 14 10 20" />
    <polyline points="20 10 14 10 14 4" />
    <line x1="14" y1="10" x2="21" y2="3" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </svg>
);

export const IconLayers: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <polygon points="12 2 2 7 12 12 22 7 12 2" />
    <polyline points="2 17 12 22 22 17" />
    <polyline points="2 12 12 17 22 12" />
  </svg>
);

export const IconCompass: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <circle cx="12" cy="12" r="10" />
    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
  </svg>
);

export const IconSearch: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

export const IconPalette: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
    <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
    <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
    <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
  </svg>
);

export const IconDatabase: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <ellipse cx="12" cy="5" rx="9" ry="3" />
    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
  </svg>
);

export const IconServer: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
    <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
    <line x1="6" y1="6" x2="6.01" y2="6" />
    <line x1="6" y1="18" x2="6.01" y2="18" />
  </svg>
);

export const IconLayout: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <line x1="9" y1="21" x2="9" y2="9" />
  </svg>
);

export const IconBug: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="m8 2 1.88 1.88M14.12 3.88 16 2" />
    <path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" />
    <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" />
    <path d="M12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4" />
  </svg>
);

export const IconRocket: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
    <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
    <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
    <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
  </svg>
);

export const IconDownload: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

export const IconChevronLeft: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <polyline points="15 18 9 12 15 6" />
  </svg>
);

export const IconChevronRight: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <polyline points="9 18 15 12 9 6" />
  </svg>
);

export const IconTrash: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

export const IconSliders: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <line x1="4" y1="21" x2="4" y2="14" />
    <line x1="4" y1="10" x2="4" y2="3" />
    <line x1="12" y1="21" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12" y2="3" />
    <line x1="20" y1="21" x2="20" y2="16" />
    <line x1="20" y1="12" x2="20" y2="3" />
    <line x1="1" y1="14" x2="7" y2="14" />
    <line x1="9" y1="8" x2="15" y2="8" />
    <line x1="17" y1="16" x2="23" y2="16" />
  </svg>
);

export const IconX: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const IconSettings: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

export const IconArrowLeft: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

export const IconChevronDown: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

export const IconInfo: React.FC<IconProps> = ({ size, className, strokeWidth }) => (
  <svg {...baseProps(size, strokeWidth, className)}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

/** Returns the specialist's semantic icon by stable agent ID */
export const AgentRoleIcon: React.FC<{ agentId: string; size?: number }> = ({
  agentId,
  size = 15,
}) => {
  switch (agentId) {
    case 'crew-atlas':
      return <IconCompass size={size} />;
    case 'crew-sherlock':
      return <IconSearch size={size} />;
    case 'crew-architect':
      return <IconLayers size={size} />;
    case 'crew-pixel':
      return <IconPalette size={size} />;
    case 'crew-data':
      return <IconDatabase size={size} />;
    case 'crew-api':
      return <IconServer size={size} />;
    case 'crew-frontend':
      return <IconLayout size={size} />;
    case 'crew-tester':
      return <IconBug size={size} />;
    case 'crew-security':
      return <IconShieldCheck size={size} />;
    case 'crew-devops':
      return <IconRocket size={size} />;
    default:
      return <IconCpu size={size} />;
  }
};
