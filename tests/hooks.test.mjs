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
  const dir = mkdtempSync(join(tmpdir(), 'maestro-test-'));
  if (config !== undefined) {
    mkdirSync(join(dir, '.maestro'), { recursive: true });
    writeFileSync(join(dir, '.maestro', 'config.json'), JSON.stringify(config), 'utf8');
  }
  return dir;
}

test('guard.mjs allows edits when .maestro/config.json is absent or inactive', () => {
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

test('guard.mjs denies read-only model edits outside .maestro/ and allows inside .maestro/', () => {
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
      toolCall: { args: { Path: join(ws, '.maestro', 'plan.md') } },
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

test('guard.mjs blocks content-injection bypass, path traversal (.maestro/../src/app.ts), and .maestro/stop-count', () => {
  const ws = makeTempWorkspace({ active: true, readOnly: 'neon|flash' });
  try {
    // 1. Content mentioning .maestro/ must not bypass path check
    const contentBypass = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: {
        args: {
          Path: 'src/app.ts',
          Content: '// refers to .maestro/plan.md',
        },
      },
    });
    assert.equal(contentBypass.decision, 'deny');

    // 2. Path traversal escaping .maestro/
    const traversal = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: '.maestro/../src/app.ts' } },
    });
    assert.equal(traversal.decision, 'deny');

    // 3. Direct write to .maestro/stop-count
    const stopCount = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: '.maestro/stop-count' } },
    });
    assert.equal(stopCount.decision, 'deny');
    assert.match(stopCount.reason, /stop-count/i);

    // 4. Relative valid path inside .maestro/ remains allowed
    const validRel = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Path: '.maestro/plan.md' } },
    });
    assert.equal(validRel.decision, 'allow');
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('guard.mjs denies when no path field is present or when multiple paths include one outside .maestro/', () => {
  const ws = makeTempWorkspace({ active: true, readOnly: 'neon|flash' });
  try {
    // (a) Missing target path field
    const noPath = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: { args: { Content: '// .maestro/plan.md' } },
    });
    assert.equal(noPath.decision, 'deny');

    // (b) Multiple path fields: one inside .maestro/, one outside .maestro/
    const multiPath = runHook(GUARD_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'gemini-4-neon-medium',
      toolCall: {
        args: {
          Path: '.maestro/plan.md',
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
    assert.equal(existsSync(join(ws, '.maestro', 'stop-count')), false);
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
    assert.equal(existsSync(join(ws, '.maestro', 'stop-count')), false);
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
      toolCall: { args: { Path: join(ws, '.maestro', 'plan.md') } },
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

test('guard.mjs uses ref-counted activeTasks and blocks nested task stop-count edits', () => {
  const wsActive = makeTempWorkspace({
    active: false,
    leader: 'alpha-leader',
    coder: 'beta-coder',
    activeTasks: {
      'feat-a': { gates: [], files: ['src/a.ts'] },
    },
  });
  const wsEmpty = makeTempWorkspace({
    active: true,
    leader: 'alpha-leader',
    coder: 'beta-coder',
    activeTasks: {},
  });
  try {
    // Active because activeTasks has 1 entry
    const deniedRepo = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsActive],
      modelName: 'alpha-leader',
      toolCall: { args: { Path: 'src/a.ts' } },
    });
    assert.equal(deniedRepo.decision, 'deny');

    // Allowed inside .maestro/tasks/<slug>/plan.md
    const allowedTaskPlan = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsActive],
      modelName: 'alpha-leader',
      toolCall: { args: { Path: '.maestro/tasks/feat-a/plan.md' } },
    });
    assert.equal(allowedTaskPlan.decision, 'allow');

    // Denied nested stop-count
    const deniedNestedStop = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsActive],
      modelName: 'alpha-leader',
      toolCall: { args: { Path: '.maestro/tasks/feat-a/stop-count' } },
    });
    assert.equal(deniedNestedStop.decision, 'deny');
    assert.match(deniedNestedStop.reason, /stop-count/i);

    // Inactive when activeTasks is explicitly empty
    const allowedWhenEmpty = runHook(GUARD_SCRIPT, {
      workspacePaths: [wsEmpty],
      modelName: 'alpha-leader',
      toolCall: { args: { Path: 'src/a.ts' } },
    });
    assert.equal(allowedWhenEmpty.decision, 'allow');
  } finally {
    rmSync(wsActive, { recursive: true, force: true });
    rmSync(wsEmpty, { recursive: true, force: true });
  }
});

test('verify.mjs merges gates across activeTasks and skips when activeTasks is empty', () => {
  const ws = makeTempWorkspace({
    leader: 'alpha-leader',
    coder: 'beta-coder',
    activeTasks: {
      'task-a': { gates: [`"${process.execPath}" -e "process.exit(0)"`] },
      'task-b': { gates: [`"${process.execPath}" -e "console.error('task-b-fail'); process.exit(1)"`] },
    },
  });
  const wsEmpty = makeTempWorkspace({
    active: true,
    leader: 'alpha-leader',
    coder: 'beta-coder',
    gates: [`"${process.execPath}" -e "process.exit(1)"`],
    activeTasks: {},
  });
  try {
    const res = runHook(VERIFY_SCRIPT, {
      workspacePaths: [ws],
      modelName: 'beta-coder',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.equal(res.decision, 'continue');
    assert.match(res.reason, /task-b-fail/);

    const skippedEmpty = runHook(VERIFY_SCRIPT, {
      workspacePaths: [wsEmpty],
      modelName: 'beta-coder',
      terminationReason: 'NO_TOOL_CALL',
    });
    assert.deepEqual(skippedEmpty, {});
  } finally {
    rmSync(ws, { recursive: true, force: true });
    rmSync(wsEmpty, { recursive: true, force: true });
  }
});
