import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface FolderPickerResult {
  selectedPath: string | null;
  cancelled: boolean;
  error?: string;
}

export interface FolderPickerSpec {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

/**
 * Resolves a safe existing starting directory for the native OS folder dialog.
 */
export function resolveInitialPickerDirectory(initialPath?: string): string {
  const candidates: string[] = [];
  if (initialPath && initialPath.trim().length > 0) {
    const resolved = path.resolve(initialPath.trim());
    candidates.push(resolved, path.dirname(resolved));
  }
  candidates.push(
    path.join(os.homedir(), '.gemini', 'antigravity', 'scratch'),
    os.homedir(),
  );
  for (const dir of candidates) {
    try {
      if (dir && fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        return dir;
      }
    } catch {
      // ignore inaccessible directories
    }
  }
  return os.homedir();
}

/**
 * Builds the OS-native folder dialog invocation spec without interpolating user strings into shell code.
 */
export function buildFolderPickerSpec(
  platform: NodeJS.Platform,
  initialDir: string,
  title = 'Select Workspace Folder for Helion Crew Project',
): FolderPickerSpec {
  if (platform === 'win32') {
    const psScript = [
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
      'Add-Type -AssemblyName System.Windows.Forms | Out-Null;',
      'Add-Type -AssemblyName System.Drawing | Out-Null;',
      '[System.Windows.Forms.Application]::EnableVisualStyles();',
      '$owner = New-Object System.Windows.Forms.Form;',
      '$owner.TopMost = $true;',
      '$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen;',
      '$owner.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None;',
      '$owner.Size = New-Object System.Drawing.Size(1, 1);',
      '$owner.Opacity = 0;',
      '$owner.ShowInTaskbar = $false;',
      '$owner.Show();',
      '$owner.Activate();',
      '$dlg = New-Object System.Windows.Forms.FolderBrowserDialog;',
      '$dlg.Description = $env:HELION_PICKER_TITLE;',
      '$dlg.ShowNewFolderButton = $true;',
      'if ($env:HELION_PICKER_INIT_DIR -and (Test-Path -LiteralPath $env:HELION_PICKER_INIT_DIR)) {',
      '  $dlg.SelectedPath = $env:HELION_PICKER_INIT_DIR;',
      '}',
      'try {',
      '  $res = $dlg.ShowDialog($owner);',
      '  if ($res -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.SelectedPath) {',
      '    [Console]::Out.Write($dlg.SelectedPath);',
      '  }',
      '} finally {',
      '  $dlg.Dispose();',
      '  $owner.Close();',
      '  $owner.Dispose();',
      '}',
    ].join(' ');

    return {
      command: 'powershell.exe',
      args: ['-NoProfile', '-NonInteractive', '-STA', '-Command', psScript],
      env: {
        HELION_PICKER_INIT_DIR: initialDir,
        HELION_PICKER_TITLE: title,
      },
    };
  }

  if (platform === 'darwin') {
    const appleScript = [
      'on run argv',
      '  set initDir to item 1 of argv',
      '  set dlgTitle to item 2 of argv',
      '  try',
      '    set chosen to choose folder with prompt dlgTitle default location (POSIX file initDir)',
      '    return POSIX path of chosen',
      '  on error number -128',
      '    return ""',
      '  end try',
      'end run',
    ].join('\n');

    return {
      command: 'osascript',
      args: ['-e', appleScript, initialDir, title],
    };
  }

  return {
    command: 'zenity',
    args: [
      '--file-selection',
      '--directory',
      `--title=${title}`,
      `--filename=${initialDir.endsWith('/') ? initialDir : `${initialDir}/`}`,
    ],
  };
}

/**
 * Opens the native OS folder selection dialog and returns the chosen absolute directory path.
 */
export async function pickWorkspaceFolderNative(options?: {
  initialPath?: string;
  title?: string;
  timeoutMs?: number;
}): Promise<FolderPickerResult> {
  const initialDir = resolveInitialPickerDirectory(options?.initialPath);
  const title = options?.title || 'Select Workspace Folder for Helion Crew Project';
  const timeoutMs = options?.timeoutMs ?? 120_000;
  const spec = buildFolderPickerSpec(process.platform, initialDir, title);

  try {
    const { stdout } = await execFileAsync(spec.command, spec.args, {
      timeout: timeoutMs,
      windowsHide: true,
      env: { ...process.env, ...(spec.env ?? {}) },
      maxBuffer: 256 * 1024,
    });
    const trimmed = String(stdout ?? '').trim();
    if (!trimmed) {
      return { selectedPath: null, cancelled: true };
    }
    return {
      selectedPath: path.resolve(trimmed),
      cancelled: false,
    };
  } catch (err: unknown) {
    const e = err as { code?: number | string; killed?: boolean; message?: string };
    // Linux zenity/kdialog exit code 1 = user clicked Cancel
    if (process.platform === 'linux' && e?.code === 1) {
      return { selectedPath: null, cancelled: true };
    }
    // Linux fallback to kdialog if zenity isn't installed
    if (process.platform === 'linux' && e?.code === 'ENOENT' && spec.command === 'zenity') {
      try {
        const { stdout } = await execFileAsync(
          'kdialog',
          ['--getexistingdirectory', initialDir, '--title', title],
          { timeout: timeoutMs, maxBuffer: 256 * 1024 },
        );
        const trimmed = String(stdout ?? '').trim();
        if (!trimmed) return { selectedPath: null, cancelled: true };
        return { selectedPath: path.resolve(trimmed), cancelled: false };
      } catch (kErr: unknown) {
        const ke = kErr as { code?: number | string; message?: string };
        if (ke?.code === 1) return { selectedPath: null, cancelled: true };
        return {
          selectedPath: null,
          cancelled: false,
          error: 'No native folder picker (zenity/kdialog) found. Type or paste the folder path manually.',
        };
      }
    }
    if (e?.killed) {
      return {
        selectedPath: null,
        cancelled: true,
        error: 'Folder selection timed out.',
      };
    }
    return {
      selectedPath: null,
      cancelled: false,
      error: e?.message || 'Unable to open native folder picker. Type or paste the folder path manually.',
    };
  }
}
