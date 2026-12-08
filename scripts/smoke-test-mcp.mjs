import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const installedDir = process.env.AGY_SMOKE_DIR || path.resolve(__dirname, '..');
const serverPath = path.join(installedDir, 'dist', 'server.mjs');
const dashboardPath = path.join(installedDir, 'dist', 'dashboard.html');
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-dev-crew-smoke-'));

const proc = spawn(
  process.execPath,
  [serverPath, `--data-dir=${tmpDataDir}`, `--dashboard-html=${dashboardPath}`],
  { stdio: ['pipe', 'pipe', 'pipe'] },
);

let stdoutBuf = '';
let stderrBuf = '';
const responses = new Map();
const waiters = new Map();

proc.stdout.setEncoding('utf8');
proc.stdout.on('data', (chunk) => {
  stdoutBuf += chunk;
  const lines = stdoutBuf.split(/\r?\n/);
  stdoutBuf = lines.pop() || '';
  for (const line of lines) {
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined) {
      responses.set(msg.id, msg);
      const resolve = waiters.get(msg.id);
      if (resolve) {
        waiters.delete(msg.id);
        resolve(msg);
      }
    }
  }
});
proc.stderr.setEncoding('utf8');
proc.stderr.on('data', (c) => (stderrBuf += c));

let nextId = 1;
function rpc(method, params = {}) {
  const id = nextId++;
  const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
  proc.stdin.write(payload);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), 8000);
    waiters.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
  });
}

try {
  const initRes = await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'smoke-test', version: '1.0.0' },
  });
  assert.ok(initRes.result?.serverInfo?.name === 'helion-crew');

  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const toolsRes = await rpc('tools/list');
  const tools = toolsRes.result?.tools || [];
  assert.ok(tools.length >= 20, `Expected >=20 tools, got ${tools.length}`);
  assert.ok(
    tools.some((t) => t.name === 'crew_request_contract_change'),
    'crew_request_contract_change tool missing',
  );
  assert.ok(
    tools.some((t) => t.name === 'crew_resolve_contract_change'),
    'crew_resolve_contract_change tool missing',
  );
  assert.ok(
    tools.some((t) => t.name === 'crew_record_test_audit'),
    'crew_record_test_audit tool missing',
  );
  assert.ok(
    tools.some((t) => t.name === 'crew_record_repo_recon'),
    'crew_record_repo_recon tool missing',
  );

  const dashTool = tools.find((t) => t.name === 'crew_open_dashboard');
  assert.ok(dashTool, 'crew_open_dashboard tool missing');
  assert.equal(dashTool._meta?.ui?.resourceUri, 'ui://ai-dev-crew/dashboard.html');
  assert.equal(dashTool._meta?.['com.google.antigravity/ui']?.entrypoints?.length, 2);

  const readRes = await rpc('resources/read', { uri: 'ui://ai-dev-crew/dashboard.html' });
  const content = readRes.result?.contents?.[0];
  assert.equal(content?.mimeType, 'text/html;profile=mcp-app');
  assert.ok((content?.text?.length || 0) > 100_000, 'Bundled dashboard HTML looks unexpectedly small');

  // Verify empty-args entrypoint call works cleanly
  const openRes = await rpc('tools/call', { name: 'crew_open_dashboard', arguments: {} });
  assert.ok(!openRes.result?.isError, 'crew_open_dashboard({}) returned error');
  assert.ok(openRes.result?.structuredContent, 'crew_open_dashboard({}) missing structuredContent');

  console.log(
    `MCP Smoke Test PASSED: ${tools.length} tools verified, dashboard resource ${(content.text.length / 1024).toFixed(1)} KB, empty-args entrypoint OK.`,
  );
} finally {
  proc.kill();
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
  if (stderrBuf.trim()) {
    console.error('Server stderr:', stderrBuf);
  }
}
