import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const GUARD_SCRIPT = join(__dirname, '..', 'scripts', 'guard.mjs');
const VERIFY_SCRIPT = join(__dirname, '..', 'scripts', 'verify.mjs');

function runHook(scriptPath, payload) {
  const res = spawnSync(process.execPath, [scriptPath], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    timeout: 15_000,
  });
  assert.equal(res.status, 0, `Hook exited with ${res.status}: ${res.stderr}`);
  return JSON.parse(res.stdout.trim());
}

function makeTempWorkspace(config) {
  const dir = mkdtempSync(join(tmpdir(), 'swarm-conductor-test-'));
  if (config !== undefined) {
    mkdirSync(join(dir, '.conductor'), { recursive: true });
    writeFileSync(join(dir, '.conductor', 'config.json'), JSON.stringify(config), 'utf8');
  }
  return dir;
}

test('guard.mjs allows edits when .conductor/config.json is absent or inactive', () => {
  const wsNoCfg = makeTempWorkspace();
  const wsInactive = makeTempWorkspace({ active: false, readOnly: 'neon|flash' });
  try {
    const r1 = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsNoCfg],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: 'src/app.ts' } },
    });
    assert.equal(r1.decision, 'allow');

    const r2 = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsInactive],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: 'src/app.ts' } },
    });
    assert.equal(r2.decision, 'allow');
  } finally {
    rmSync(wsNoCfg, { recursive: true, force: true });
    rmSync(wsInactive, { recursive: true, force: true });
  }
});

test('guard.mjs denies read-only model edits outside .conductor/ and allows inside .conductor/', () => {
  const ws = makeTempWorkspace({ active: true, readOnly: 'neon|flash' });
  try {
    const denied = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: join(ws, 'src', 'index.ts') } },
    });
    assert.equal(denied.decision, 'deny');
    assert.match(denied.reason, /read-only role/i);

    const allowedControl = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: join(ws, '.conductor', 'plan.md') } },
    });
    assert.equal(allowedControl.decision, 'allow');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('guard.mjs allows Coder model (Helium) to edit repository files', () => {
  const ws = makeTempWorkspace({ active: true, readOnly: 'neon|flash' });
  try {
    const allowed = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-helium-medium',
      toolCall: { args: { Path: join(ws, 'src', 'index.ts') } },
    });
    assert.equal(allowed.decision, 'allow');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('guard.mjs blocks content-injection bypass, path traversal (.conductor/../src/app.ts), and .conductor/stop-count', () => {
  const ws = makeTempWorkspace({ active: true, readOnly: 'neon|flash' });
  try {
    // 1. Content mentioning .conductor/ must not bypass path check
    const contentBypass = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: {
        args: {
          Path: 'src/app.ts',
          Content: '// refers to .conductor/plan.md',
        },
      },
    });
    assert.equal(contentBypass.decision, 'deny');

    // 2. Path traversal escaping .conductor/
    const traversal = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: '.conductor/../src/app.ts' } },
    });
    assert.equal(traversal.decision, 'deny');

    // 3. Direct write to .conductor/stop-count
    const stopCount = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: '.conductor/stop-count' } },
    });
    assert.equal(stopCount.decision, 'deny');
    assert.match(stopCount.reason, /stop-count/i);

    // 4. Relative valid path inside .conductor/ remains allowed
    const validRel = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: '.conductor/plan.md' } },
    });
    assert.equal(validRel.decision, 'allow');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('guard.mjs denies when no path field is present or when multiple paths include one outside .conductor/', () => {
  const ws = makeTempWorkspace({ active: true, readOnly: 'neon|flash' });
  try {
    // (a) Missing target path field
    const noPath = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Content: '// .conductor/plan.md' } },
    });
    assert.equal(noPath.decision, 'deny');

    // (b) Multiple path fields: one inside .conductor/, one outside .conductor/
    const multiPath = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: {
        args: {
          Path: '.conductor/plan.md',
          TargetFile: 'src/app.ts',
        },
      },
    });
    assert.equal(multiPath.decision, 'deny');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('verify.mjs allows stop when all gates pass and clears stop-count', () => {
  const ws = makeTempWorkspace({
    active: true,
    readOnly: 'neon|flash',
    gates: [`"${process.execPath}" -e "process.exit(0)"`],
  });
  try {
    const res = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-helium-medium',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.deepEqual(res, {});
    assert.equal(existsSync(join(ws, '.conductor', 'stop-count')), false);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('verify.mjs retries failing gate up to MAX_RETRIES (2) then stops cleanly', () => {
  const ws = makeTempWorkspace({
    active: true,
    readOnly: 'neon|flash',
    gates: [`"${process.execPath}" -e "console.error('boom'); process.exit(1)"`],
  });
  try {
    const attempt1 = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-helium-medium',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.equal(attempt1.decision, 'continue');
    assert.match(attempt1.reason, /attempt 1\/2/i);

    const attempt2 = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-helium-medium',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.equal(attempt2.decision, 'continue');
    assert.match(attempt2.reason, /attempt 2\/2/i);

    const attempt3 = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-helium-medium',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.deepEqual(attempt3, {});
    assert.equal(existsSync(join(ws, '.conductor', 'stop-count')), false);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('verify.mjs skips verification for read-only Leader model', () => {
  const ws = makeTempWorkspace({
    active: true,
    readOnly: 'neon|flash',
    gates: [`"${process.execPath}" -e "process.exit(1)"`],
  });
  try {
    const res = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.deepEqual(res, {});
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
