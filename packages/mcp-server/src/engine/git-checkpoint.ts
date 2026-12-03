import { execFileSync } from 'node:child_process';

export function getGitHeadSha(workspacePath: string): string | null {
  try {
    const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: workspacePath,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
    return sha || null;
  } catch {
    return null;
  }
}

export function getGitDirtyFiles(workspacePath: string): string[] {
  try {
    const out = execFileSync('git', ['status', '--porcelain'], {
      cwd: workspacePath,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    });
    return out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}
