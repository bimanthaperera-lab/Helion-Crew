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
const DEFAULT_FETCH_TIMEOUT_MS = 15_000;
const GITHUB_NAME_RE = /^[A-Za-z0-9_.-]+$/;
const IGNORED_PATH_SEGMENTS = new Set(['.git', 'node_modules']);

function validateGitHubName(value: string, label: 'owner' | 'repo'): string {
  if (
    !value ||
    !GITHUB_NAME_RE.test(value) ||
    value === '.' ||
    value === '..' ||
    value.includes('..')
  ) {
    throw new Error(`Invalid GitHub ${label} "${value}".`);
  }
  return value;
}

function validateGitHubRef(ref: string): string {
  if (
    !ref ||
    /[\s\0\\?#%@:]/.test(ref) ||
    ref.startsWith('/') ||
    ref.endsWith('/') ||
    ref.startsWith('-') ||
    ref.includes('..') ||
    ref.includes('//')
  ) {
    throw new Error(`Invalid GitHub ref "${ref}".`);
  }
  return ref;
}

function validateSubpath(raw: string): string | undefined {
  if (!raw) return undefined;
  if (/[\0\\?#%]/.test(raw)) {
    throw new Error(`Invalid GitHub subpath "${raw}".`);
  }
  const trimmed = raw.replace(/^\/+|\/+$/g, '');
  if (!trimmed) return undefined;
  const segments = trimmed.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') {
      throw new Error(`Invalid GitHub subpath "${raw}": path traversal segments are not allowed.`);
    }
  }
  return segments.join('/');
}

function isIgnoredBlobPath(blobPath: string): boolean {
  const segments = blobPath.split('/');
  return segments.some(
    (seg) => !seg || seg === '.' || seg === '..' || IGNORED_PATH_SEGMENTS.has(seg),
  );
}

export function parseGitHubRepoSpec(input: string): ParsedGitHubSpec {
  const trimmed = input.trim();
  if (!trimmed || /[\0\\]/.test(trimmed)) {
    throw new Error(
      `Invalid GitHub repository specifier "${input}". Use "owner/repo" or "https://github.com/owner/repo(/tree/branch/skills/name)".`,
    );
  }

  // Full URL: https://github.com/owner/repo(/tree/ref/path | /blob/ref/path/SKILL.md)
  if (/^https?:\/\//i.test(trimmed)) {
    // Inspect raw path segments BEFORE `new URL(...)` normalizes away `..` / `.` segments
    const rawPathMatch = trimmed.match(/^https?:\/\/[^/?#]+(\/[^?#]*)?/i);
    const rawPath = rawPathMatch?.[1] ?? '';
    if (rawPath.includes('%')) {
      throw new Error(`Invalid GitHub repository URL "${input}": percent-encoded paths are not allowed.`);
    }
    const rawSegments = rawPath.split('/').filter((s) => s.length > 0);
    if (rawSegments.some((s) => s === '.' || s === '..')) {
      throw new Error(
        `Invalid GitHub repository URL "${input}": path traversal segments are not allowed.`,
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      throw new Error(`Invalid GitHub repository URL "${input}".`);
    }

    const host = parsedUrl.hostname.toLowerCase();
    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      (host !== 'github.com' && host !== 'www.github.com') ||
      parsedUrl.port !== '' ||
      parsedUrl.username !== '' ||
      parsedUrl.password !== ''
    ) {
      throw new Error(
        `Invalid GitHub repository URL "${input}". Only github.com URLs without credentials are supported.`,
      );
    }
    if (parsedUrl.search || parsedUrl.hash) {
      throw new Error(
        `Invalid GitHub repository URL "${input}": query strings and fragments are not allowed.`,
      );
    }

    const segments = parsedUrl.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
    if (segments.length < 2) {
      throw new Error(
        `Invalid GitHub repository URL "${input}". Expected https://github.com/owner/repo.`,
      );
    }

    const owner = validateGitHubName(segments[0], 'owner');
    const rawRepo = segments.length === 2 ? segments[1].replace(/\.git$/i, '') : segments[1];
    const repo = validateGitHubName(rawRepo, 'repo');

    if (segments.length === 2) {
      return { owner, repo, ref: undefined, subpath: undefined };
    }

    const mode = segments[2].toLowerCase();
    if ((mode === 'tree' || mode === 'blob') && segments.length >= 4) {
      const ref = validateGitHubRef(segments[3]);
      const rest = segments.slice(4);
      if (rest.length > 0 && rest[rest.length - 1].toLowerCase() === 'skill.md') {
        rest.pop();
      }
      const subpath = rest.length > 0 ? validateSubpath(rest.join('/')) : undefined;
      return { owner, repo, ref, subpath };
    }

    throw new Error(
      `Invalid GitHub repository specifier "${input}". Use "owner/repo" or "https://github.com/owner/repo(/tree/branch/skills/name)".`,
    );
  }

  // Shorthand: owner/repo(@ref)(:subpath)
  if (!trimmed.includes('://') && !/[?#%]/.test(trimmed)) {
    const withoutTrailingSlash = trimmed.replace(/\/+$/, '');
    const shortMatch = withoutTrailingSlash.match(
      /^([^/\s@:]+)\/([^/\s@:]+)(?:@([^:\s]+))?(?::(.+))?$/,
    );
    if (shortMatch) {
      const owner = validateGitHubName(shortMatch[1], 'owner');
      const repo = validateGitHubName(shortMatch[2].replace(/\.git$/i, ''), 'repo');
      const ref = shortMatch[3] ? validateGitHubRef(shortMatch[3]) : undefined;
      let rawSubpath = shortMatch[4];
      if (rawSubpath) {
        const stripped = rawSubpath.replace(/^\/+|\/+$/g, '');
        if (stripped.toLowerCase() === 'skill.md') {
          rawSubpath = '';
        } else if (stripped.toLowerCase().endsWith('/skill.md')) {
          rawSubpath = stripped.slice(0, -'/skill.md'.length);
        }
      }
      const subpath = rawSubpath ? validateSubpath(rawSubpath) : undefined;
      return { owner, repo, ref, subpath };
    }
  }

  throw new Error(
    `Invalid GitHub repository specifier "${input}". Use "owner/repo" or "https://github.com/owner/repo(/tree/branch/skills/name)".`,
  );
}

function getGitHubToken(): string | null {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  return token && token.trim() ? token.trim() : null;
}

function githubHeaders(accept = 'application/vnd.github+json'): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    'User-Agent': 'ai-dev-crew-skill-manager/1.0',
  };
  const token = getGitHubToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function githubRawHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'ai-dev-crew-skill-manager/1.0',
  };
  const token = getGitHubToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchJson<T>(url: string, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS): Promise<T> {
  const res = await fetch(url, {
    headers: githubHeaders(),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`GitHub API request failed (${res.status} ${res.statusText}): ${url}`);
  }
  return (await res.json()) as T;
}

async function fetchRawFileContent(
  owner: string,
  repo: string,
  commitSha: string,
  blobPath: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<string | null> {
  const encodedPath = blobPath.split('/').map(encodeURIComponent).join('/');
  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(commitSha)}/${encodedPath}`;
  const rawRes = await fetch(rawUrl, {
    headers: githubRawHeaders(),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (rawRes.ok) {
    return await rawRes.text();
  }

  // Fallback for private repos / fine-grained tokens via GitHub Contents API raw media type
  if (
    getGitHubToken() &&
    (rawRes.status === 401 || rawRes.status === 403 || rawRes.status === 404)
  ) {
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(commitSha)}`;
    const apiRes = await fetch(apiUrl, {
      headers: githubHeaders('application/vnd.github.raw+json'),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (apiRes.ok) {
      return await apiRes.text();
    }
  }

  return null;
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

export async function getGitHubHeadInfo(
  spec: ParsedGitHubSpec,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<{
  repoFullName: string;
  ref: string;
  commitSha: string;
  stars: number | null;
  license: string | null;
}> {
  const owner = validateGitHubName(spec.owner, 'owner');
  const repo = validateGitHubName(spec.repo, 'repo');
  const requestedRef = spec.ref ? validateGitHubRef(spec.ref) : undefined;

  const info = await fetchJson<RepoInfo>(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    timeoutMs,
  );
  const ref = requestedRef || info.default_branch || 'main';
  const commit = await fetchJson<{ sha: string }>(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(ref)}`,
    timeoutMs,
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
    timeoutMs?: number;
  },
): Promise<DiscoveredGitHubSkill[]> {
  const spec = parseGitHubRepoSpec(repoUrl);
  if (options?.ref) spec.ref = validateGitHubRef(options.ref);
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;

  const head = await getGitHubHeadInfo(spec, timeoutMs);
  const treeRes = await fetchJson<{ tree: TreeEntry[]; truncated?: boolean }>(
    `https://api.github.com/repos/${encodeURIComponent(spec.owner)}/${encodeURIComponent(spec.repo)}/git/trees/${encodeURIComponent(head.commitSha)}?recursive=1`,
    timeoutMs,
  );

  const blobs = (treeRes.tree || []).filter(
    (e) => e.type === 'blob' && !isIgnoredBlobPath(e.path),
  );

  // Find every directory containing a SKILL.md
  const allSkillDirs = [
    ...new Set(
      blobs
        .filter((b) => path.posix.basename(b.path).toLowerCase() === 'skill.md')
        .map((b) => {
          const dir = path.posix.dirname(b.path);
          return dir === '.' ? '' : dir;
        }),
    ),
  ];

  let skillDirs = [...allSkillDirs];

  // Apply URL subpath filter if provided
  if (spec.subpath) {
    const prefix = spec.subpath.replace(/^\/+|\/+$/g, '');
    skillDirs = skillDirs.filter((d) => d === prefix || d.startsWith(`${prefix}/`));
  }

  // Apply explicit skillPaths / names filter if provided
  if (options?.skillPaths && options.skillPaths.length > 0) {
    const wanted = new Set(
      options.skillPaths.map((s) => {
        const cleaned = s.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
        return cleaned === '.' || cleaned === './' ? '' : cleaned;
      }),
    );
    skillDirs = skillDirs.filter((d) => {
      const normalizedDir = d.toLowerCase();
      if (wanted.has(normalizedDir)) return true;
      const folder = path.posix.basename(d || spec.repo).toLowerCase();
      return wanted.has(folder);
    });
  }

  const limit = options?.maxSkills ?? 15;
  skillDirs = skillDirs.slice(0, limit);

  if (skillDirs.length === 0) {
    throw new Error(
      `No SKILL.md files found in ${head.repoFullName}@${head.ref}${spec.subpath ? ` under "${spec.subpath}"` : ''}.`,
    );
  }

  const results: DiscoveredGitHubSkill[] = [];
  for (const dir of skillDirs) {
    const prefix = dir ? `${dir}/` : '';
    const nestedSkillPrefixes = allSkillDirs
      .filter((other) => {
        if (other === dir || other === '') return false;
        return dir === '' ? true : other.startsWith(prefix);
      })
      .map((other) => `${other}/`);

    const matchingBlobs = blobs
      .filter((b) => {
        if (dir !== '' && !b.path.startsWith(prefix)) return false;
        if (nestedSkillPrefixes.some((nested) => b.path.startsWith(nested))) return false;
        return (b.size ?? 0) <= MAX_FILE_BYTES;
      })
      .sort((a, b) => {
        const aRel = (dir ? a.path.slice(prefix.length) : a.path).toLowerCase();
        const bRel = (dir ? b.path.slice(prefix.length) : b.path).toLowerCase();
        if (aRel === 'skill.md' && bRel !== 'skill.md') return -1;
        if (bRel === 'skill.md' && aRel !== 'skill.md') return 1;
        return aRel.localeCompare(bRel);
      })
      .slice(0, MAX_FILES_PER_SKILL);

    const files: RawSkillFile[] = [];
    for (const blob of matchingBlobs) {
      const content = await fetchRawFileContent(
        spec.owner,
        spec.repo,
        head.commitSha,
        blob.path,
        timeoutMs,
      );
      if (content === null) continue;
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
