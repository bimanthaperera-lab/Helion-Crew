import path from 'node:path';
import type { RawSkillFile } from './skill-analyzer.js';

export interface ParsedGitHubSpec {
  owner: string;
  repo: string;
  ref?: string;
  subpath?: string;
}

export interface DiscoveredGitHubSkill {
  skillDirPath: string;
  folderName: string;
  files: RawSkillFile[];
  commitSha: string;
  ref: string;
  repoFullName: string;
  url: string;
  license: string | null;
  stars: number | null;
}

const MAX_FILES_PER_SKILL = 40;
const MAX_FILE_BYTES = 300_000;

export function parseGitHubRepoSpec(input: string): ParsedGitHubSpec {
  const trimmed = input.trim().replace(/\.git$/i, '').replace(/\/+$/, '');

  // Full URL: https://github.com/owner/repo(/tree/ref/path | /blob/ref/path/SKILL.md)
  const urlMatch = trimmed.match(
    /^https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+)(?:\/(?:tree|blob)\/([^/\s]+)(?:\/(.+))?)?$/i,
  );
  if (urlMatch) {
    let subpath = urlMatch[4]?.replace(/\/SKILL\.md$/i, '');
    if (subpath === 'SKILL.md') subpath = '';
    return {
      owner: urlMatch[1],
      repo: urlMatch[2],
      ref: urlMatch[3],
      subpath: subpath || undefined,
    };
  }

  // Shorthand: owner/repo(@ref)(:subpath)
  const shortMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)(?:@([^:\s]+))?(?::(.+))?$/);
  if (shortMatch) {
    return {
      owner: shortMatch[1],
      repo: shortMatch[2],
      ref: shortMatch[3],
      subpath: shortMatch[4]?.replace(/^\/+|\/+$/g, ''),
    };
  }

  throw new Error(
    `Invalid GitHub repository specifier "${input}". Use "owner/repo" or "https://github.com/owner/repo(/tree/branch/skills/name)".`,
  );
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ai-dev-crew-skill-manager/1.0',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: githubHeaders() });
  if (!res.ok) {
    throw new Error(`GitHub API request failed (${res.status} ${res.statusText}): ${url}`);
  }
  return (await res.json()) as T;
}

interface RepoInfo {
  full_name: string;
  default_branch: string;
  stargazers_count?: number;
  license?: { spdx_id?: string } | null;
}

interface TreeEntry {
  path: string;
  type: 'blob' | 'tree';
  size?: number;
}

export async function getGitHubHeadInfo(spec: ParsedGitHubSpec): Promise<{
  repoFullName: string;
  ref: string;
  commitSha: string;
  stars: number | null;
  license: string | null;
}> {
  const info = await fetchJson<RepoInfo>(
    `https://api.github.com/repos/${spec.owner}/${spec.repo}`,
  );
  const ref = spec.ref || info.default_branch || 'main';
  const commit = await fetchJson<{ sha: string }>(
    `https://api.github.com/repos/${spec.owner}/${spec.repo}/commits/${encodeURIComponent(ref)}`,
  );
  return {
    repoFullName: info.full_name,
    ref,
    commitSha: commit.sha,
    stars: typeof info.stargazers_count === 'number' ? info.stargazers_count : null,
    license: info.license?.spdx_id ?? null,
  };
}

export async function fetchGitHubSkills(
  repoUrl: string,
  options?: {
    ref?: string;
    skillPaths?: string[];
    maxSkills?: number;
  },
): Promise<DiscoveredGitHubSkill[]> {
  const spec = parseGitHubRepoSpec(repoUrl);
  if (options?.ref) spec.ref = options.ref;

  const head = await getGitHubHeadInfo(spec);
  const treeRes = await fetchJson<{ tree: TreeEntry[]; truncated?: boolean }>(
    `https://api.github.com/repos/${spec.owner}/${spec.repo}/git/trees/${head.commitSha}?recursive=1`,
  );

  const blobs = (treeRes.tree || []).filter((e) => e.type === 'blob');

  // Find every directory containing a SKILL.md
  let skillDirs = blobs
    .filter((b) => path.posix.basename(b.path).toLowerCase() === 'skill.md')
    .map((b) => {
      const dir = path.posix.dirname(b.path);
      return dir === '.' ? '' : dir;
    });

  // Apply URL subpath filter if provided
  if (spec.subpath) {
    const prefix = spec.subpath.replace(/^\/+|\/+$/g, '');
    skillDirs = skillDirs.filter((d) => d === prefix || d.startsWith(`${prefix}/`));
  }

  // Apply explicit skillPaths / names filter if provided
  if (options?.skillPaths && options.skillPaths.length > 0) {
    const wanted = new Set(options.skillPaths.map((s) => s.toLowerCase().replace(/^\/+|\/+$/g, '')));
    skillDirs = skillDirs.filter((d) => {
      const folder = path.posix.basename(d || spec.repo).toLowerCase();
      return wanted.has(d.toLowerCase()) || wanted.has(folder);
    });
  }

  const limit = options?.maxSkills ?? 15;
  skillDirs = [...new Set(skillDirs)].slice(0, limit);

  if (skillDirs.length === 0) {
    throw new Error(
      `No SKILL.md files found in ${head.repoFullName}@${head.ref}${spec.subpath ? ` under "${spec.subpath}"` : ''}.`,
    );
  }

  const results: DiscoveredGitHubSkill[] = [];
  for (const dir of skillDirs) {
    const prefix = dir ? `${dir}/` : '';
    const matchingBlobs = blobs
      .filter((b) => (dir === '' ? !b.path.includes('/') : b.path.startsWith(prefix)))
      .filter((b) => (b.size ?? 0) <= MAX_FILE_BYTES)
      .slice(0, MAX_FILES_PER_SKILL);

    const files: RawSkillFile[] = [];
    for (const blob of matchingBlobs) {
      const rawUrl = `https://raw.githubusercontent.com/${spec.owner}/${spec.repo}/${head.commitSha}/${blob.path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
      const res = await fetch(rawUrl, { headers: { 'User-Agent': 'ai-dev-crew-skill-manager/1.0' } });
      if (!res.ok) continue;
      const content = await res.text();
      const relPath = dir ? blob.path.slice(prefix.length) : blob.path;
      files.push({ relPath, content });
    }

    const folderName = dir ? path.posix.basename(dir) : spec.repo;
    results.push({
      skillDirPath: dir || '.',
      folderName,
      files,
      commitSha: head.commitSha,
      ref: head.ref,
      repoFullName: head.repoFullName,
      url: dir
        ? `https://github.com/${head.repoFullName}/tree/${head.ref}/${dir}`
        : `https://github.com/${head.repoFullName}`,
      license: head.license,
      stars: head.stars,
    });
  }

  return results;
}
