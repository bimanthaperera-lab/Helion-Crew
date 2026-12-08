import fs from 'node:fs';
import path from 'node:path';
import type { RepoReconSummary } from '@ai-dev-crew/shared';

const IGNORED_DIRS = new Set([
  '.git',
  '.ai-dev-crew',
  'node_modules',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  '.turbo',
  '.cache',
]);

const MANIFEST_FILES = new Set([
  'package.json',
  'pyproject.toml',
  'requirements.txt',
  'go.mod',
  'cargo.toml',
  'pom.xml',
  'build.gradle',
  'composer.json',
  'gemfile',
  'tsconfig.json',
  'dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
]);

const KNOWN_SOURCE_DIRS = new Set([
  'src',
  'app',
  'lib',
  'packages',
  'server',
  'client',
  'api',
  'backend',
  'frontend',
  'cmd',
  'internal',
  'pkg',
]);

const KNOWN_TEST_DIRS = new Set(['tests', 'test', '__tests__', 'spec', 'e2e']);

const CODE_FILE_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.go',
  '.rs',
  '.java',
  '.kt',
  '.cs',
  '.rb',
  '.php',
  '.swift',
  '.dart',
  '.vue',
  '.svelte',
]);

function readPackageJsonSignals(pkgPath: string, stacks: Set<string>, testSignals: Set<string>): void {
  try {
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      scripts?: Record<string, string>;
    };
    const deps = new Set([
      ...Object.keys(parsed.dependencies ?? {}),
      ...Object.keys(parsed.devDependencies ?? {}),
    ].map((k) => k.toLowerCase()));

    stacks.add('node');
    if (deps.has('typescript')) stacks.add('typescript');
    if (deps.has('react')) stacks.add('react');
    if (deps.has('next')) stacks.add('nextjs');
    if (deps.has('vue')) stacks.add('vue');
    if (deps.has('express')) stacks.add('express');
    if (deps.has('fastify')) stacks.add('fastify');
    if (deps.has('@nestjs/core')) stacks.add('nestjs');
    if (deps.has('prisma') || deps.has('@prisma/client')) stacks.add('prisma');
    if (deps.has('drizzle-orm')) stacks.add('drizzle');
    if (deps.has('tailwindcss')) stacks.add('tailwind');
    if (deps.has('vite')) stacks.add('vite');

    if (deps.has('vitest')) testSignals.add('vitest');
    if (deps.has('jest')) testSignals.add('jest');
    if (deps.has('@playwright/test') || deps.has('playwright')) testSignals.add('playwright');
    if (deps.has('cypress')) testSignals.add('cypress');
    if (parsed.scripts?.test && !/no test specified/i.test(parsed.scripts.test)) {
      testSignals.add('npm-test-script');
    }
  } catch {
    // Ignore malformed package.json
  }
}

/**
 * Lightweight, read-only brownfield detector that inspects top-level and 1-level
 * workspace structure so Atlas knows whether to run Phase 0 (Repo Recon) before planning.
 */
export function scanWorkspaceForBrownfield(workspacePath: string): RepoReconSummary {
  const now = new Date().toISOString();
  const detectedManifests = new Set<string>();
  const detectedStacks = new Set<string>();
  const sourceDirs = new Set<string>();
  const testSignals = new Set<string>();
  let existingFilesCount = 0;

  if (workspacePath && fs.existsSync(workspacePath)) {
    let topEntries: fs.Dirent[] = [];
    try {
      topEntries = fs.readdirSync(workspacePath, { withFileTypes: true });
    } catch {
      topEntries = [];
    }

    for (const entry of topEntries) {
      const name = entry.name;
      const lower = name.toLowerCase();
      if (IGNORED_DIRS.has(lower)) continue;

      const fullPath = path.join(workspacePath, name);
      if (entry.isFile()) {
        if (MANIFEST_FILES.has(lower)) {
          detectedManifests.add(name);
          if (lower === 'package.json') {
            readPackageJsonSignals(fullPath, detectedStacks, testSignals);
          } else if (lower === 'tsconfig.json') {
            detectedStacks.add('typescript');
          } else if (lower === 'pyproject.toml' || lower === 'requirements.txt') {
            detectedStacks.add('python');
          } else if (lower === 'go.mod') {
            detectedStacks.add('go');
          } else if (lower === 'cargo.toml') {
            detectedStacks.add('rust');
          } else if (lower === 'dockerfile' || lower.startsWith('docker-compose')) {
            detectedStacks.add('docker');
          }
        }
        if (/^(vitest|jest|playwright|cypress)\.config\./i.test(lower) || lower === 'pytest.ini') {
          testSignals.add(name);
        }
        const ext = path.extname(lower);
        if (CODE_FILE_EXTS.has(ext) || MANIFEST_FILES.has(lower)) {
          existingFilesCount += 1;
        }
      } else if (entry.isDirectory()) {
        if (KNOWN_SOURCE_DIRS.has(lower)) {
          sourceDirs.add(name);
        }
        if (KNOWN_TEST_DIRS.has(lower)) {
          testSignals.add(name);
        }
        if (lower === 'prisma' && fs.existsSync(path.join(fullPath, 'schema.prisma'))) {
          detectedManifests.add('prisma/schema.prisma');
          detectedStacks.add('prisma');
        }
        // Inspect 1 level inside non-ignored directories to count existing source files
        try {
          const children = fs.readdirSync(fullPath, { withFileTypes: true });
          for (const child of children) {
            if (IGNORED_DIRS.has(child.name.toLowerCase())) continue;
            if (child.isFile()) {
              const ext = path.extname(child.name.toLowerCase());
              if (CODE_FILE_EXTS.has(ext)) existingFilesCount += 1;
              if (/\.(test|spec)\./i.test(child.name)) testSignals.add(`${name}/${child.name}`);
            } else if (child.isDirectory() && KNOWN_SOURCE_DIRS.has(lower)) {
              // Count code files inside src/<subdir> (depth 2 for standard layouts like src/routes/)
              try {
                const grandChildren = fs.readdirSync(path.join(fullPath, child.name), {
                  withFileTypes: true,
                });
                for (const gc of grandChildren) {
                  if (gc.isFile() && CODE_FILE_EXTS.has(path.extname(gc.name.toLowerCase()))) {
                    existingFilesCount += 1;
                  }
                }
              } catch {
                // ignore unreadable subdir
              }
            }
          }
        } catch {
          // ignore unreadable dir
        }
      }
    }
  }

  const isBrownfield = detectedManifests.size > 0 || existingFilesCount >= 2;
  const reconDocPath =
    isBrownfield && fs.existsSync(path.join(workspacePath, 'docs', '00-repo-recon.md'))
      ? 'docs/00-repo-recon.md'
      : null;

  return {
    projectMode: isBrownfield ? 'brownfield' : 'greenfield',
    detectedManifests: [...detectedManifests].sort(),
    detectedStacks: [...detectedStacks].sort(),
    sourceDirs: [...sourceDirs].sort(),
    testSignals: [...testSignals].sort().slice(0, 10),
    existingFilesCount,
    reconDocPath,
    reconCompleted: !isBrownfield || Boolean(reconDocPath),
    conventionsNotes: null,
    blastRadiusNotes: null,
    scannedAt: now,
  };
}
