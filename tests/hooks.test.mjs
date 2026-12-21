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

test('guard.mjs enforces arbitrary Leader/Coder model names (including regex metacharacters) and logs debug context', () => {
  const ws = makeTempWorkspace({
    active: true,
    leader: 'Claude Opus 5.5 (Medium)',
    coder: 'Claude Sonnet 4.6 (Medium)',
  });
  try {
    const deniedLeader = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'Claude Opus 5.5 (Medium)',
      toolCall: { args: { Path: join(ws, 'src', 'index.ts') } },
    });
    assert.equal(deniedLeader.decision, 'deny');
    assert.match(deniedLeader.reason, /Claude Opus 5\.5 \(Medium\)/);
    assert.match(deniedLeader.reason, /Claude Sonnet 4\.6 \(Medium\)/);

    const allowedLeaderControl = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'Claude Opus 5.5 (Medium)',
      toolCall: { args: { Path: join(ws, '.conductor', 'plan.md') } },
    });
    assert.equal(allowedLeaderControl.decision, 'allow');

    const allowedCoder = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'claude sonnet 4.6 (medium)',
      toolCall: { args: { Path: join(ws, 'src', 'index.ts') } },
    });
    assert.equal(allowedCoder.decision, 'allow');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('guard.mjs denies edits when leader and coder are identical in config', () => {
  const ws = makeTempWorkspace({
    active: true,
    leader: 'custom-model-v1+pro',
    coder: 'CUSTOM-MODEL-V1+PRO',
  });
  try {
    const denied = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'custom-model-v1+pro',
      toolCall: { args: { Path: join(ws, 'src', 'app.ts') } },
    });
    assert.equal(denied.decision, 'deny');
    assert.match(denied.reason, /leader and coder cannot be the same model/i);
    assert.match(denied.reason, /received modelName="custom-model-v1\+pro"/);
    assert.match(denied.reason, /configured coder="CUSTOM-MODEL-V1\+PRO"/);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('guard.mjs fails closed when active and modelName is missing, unrecognized, or role config is absent', () => {
  const wsConfigured = makeTempWorkspace({
    active: true,
    leader: 'alpha-leader',
    coder: 'beta-coder',
  });
  const wsMissingRoles = makeTempWorkspace({ active: true });
  try {
    const missingModel = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsConfigured],
      toolCall: { args: { Path: 'src/app.ts' } },
    });
    assert.equal(missingModel.decision, 'deny');
    assert.match(missingModel.reason, /received modelName="\(missing\)"/);
    assert.match(missingModel.reason, /configured coder="beta-coder"/);

    const unknownModel = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsConfigured],
      modelName: 'gamma-unknown',
      toolCall: { args: { Path: 'src/app.ts' } },
    });
    assert.equal(unknownModel.decision, 'deny');
    assert.match(unknownModel.reason, /received modelName="gamma-unknown"/);
    assert.match(unknownModel.reason, /configured coder="beta-coder"/);

    const missingRoles = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsMissingRoles],
      modelName: 'beta-coder',
      toolCall: { args: { Path: 'src/app.ts' } },
    });
    assert.equal(missingRoles.decision, 'deny');
    assert.match(missingRoles.reason, /received modelName="beta-coder"/);
    assert.match(missingRoles.reason, /configured coder="\(unset\)"/);
  } finally {
    rmSync(wsConfigured, { recursive: true, force: true });
    rmSync(wsMissingRoles, { recursive: true, force: true });
  }
});

test('verify.mjs skips gates for configured arbitrary leader, but still runs for missing or unrecognized modelName', () => {
  const ws = makeTempWorkspace({
    active: true,
    leader: 'Claude Opus 5.5 (Medium)',
    coder: 'Claude Sonnet 4.6 (Medium)',
    gates: [`"${process.execPath}" -e "console.error('gate-fail'); process.exit(1)"`],
  });
  try {
    const skippedLeader = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'Claude Opus 5.5 (Medium)',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.deepEqual(skippedLeader, {});

    const missingModel = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.equal(missingModel.decision, 'continue');
    assert.match(missingModel.reason, /attempt 1\/2/i);

    const unknownModel = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'unrecognized-model-z',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.equal(unknownModel.decision, 'continue');
    assert.match(unknownModel.reason, /attempt 2\/2/i);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
