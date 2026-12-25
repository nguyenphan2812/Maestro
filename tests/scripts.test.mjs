import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIFF_AUDIT = join(__dirname, '..', 'skills', 'maestro', 'scripts', 'diff_audit.mjs');
const GATE_RUNNER = join(__dirname, '..', 'skills', 'maestro', 'scripts', 'gate_runner.mjs');
const WORKTREE_HELPER = join(__dirname, '..', 'skills', 'maestro', 'scripts', 'worktree.mjs');

function initTempGitRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'maestro-cli-'));
  spawnSync('git', ['init'], { cwd: dir, encoding: 'utf8' });
  spawnSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir, encoding: 'utf8' });
  spawnSync('git', ['config', 'user.name', 'Test'], { cwd: dir, encoding: 'utf8' });
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src', 'app.ts'), 'export const version = 1;\n', 'utf8');
  spawnSync('git', ['add', '.'], { cwd: dir, encoding: 'utf8' });
  spawnSync('git', ['commit', '-m', 'init'], { cwd: dir, encoding: 'utf8' });
  return dir;
}

test('diff_audit.mjs detects AI code tells and scope drift against .maestro/plan.md', () => {
  const dir = initTempGitRepo();
  try {
    mkdirSync(join(dir, '.maestro'), { recursive: true });
    writeFileSync(
      join(dir, '.maestro', 'plan.md'),
      '# Plan\n\n## 2. File & Reuse Map\n- Edit `src/app.ts`\n',
      'utf8'
    );

    // Edit planned file with AI tells + create unplanned file (scope drift)
    writeFileSync(
      join(dir, 'src', 'app.ts'),
      'export const version = 2 as any;\nconsole.log(version);\ntry { version(); } catch {}\n',
      'utf8'
    );
    writeFileSync(join(dir, 'src', 'unplanned.ts'), 'export const extra = 1;\n', 'utf8');

    const res = spawnSync(process.execPath, [DIFF_AUDIT, '--cwd', dir, '--json'], {
      encoding: 'utf8',
      timeout: 15_000,
    });
    assert.equal(res.status, 0, res.stderr);
    const out = JSON.parse(res.stdout);

    assert.equal(out.ok, true);
    assert.equal(out.summary.planChecked, true);
    assert.equal(out.summary.additions, 4); // 3 added lines in src/app.ts + 1 line in untracked src/unplanned.ts
    assert.deepEqual(out.scopeDrift, ['src/unplanned.ts']);
    const tellIds = out.tells.map((t) => t.id);
    assert.ok(tellIds.includes('ts-any-cast'));
    assert.ok(tellIds.includes('debug-log'));
    assert.ok(tellIds.includes('empty-catch'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('diff_audit.mjs reports clean diff with zero tells and zero scope drift', () => {
  const dir = initTempGitRepo();
  try {
    mkdirSync(join(dir, '.maestro'), { recursive: true });
    writeFileSync(join(dir, '.maestro', 'plan.md'), 'Edit `src/app.ts`\n', 'utf8');
    writeFileSync(join(dir, 'src', 'app.ts'), 'export const version = 2;\n', 'utf8');

    const res = spawnSync(process.execPath, [DIFF_AUDIT, '--cwd', dir, '--json'], {
      encoding: 'utf8',
      timeout: 15_000,
    });
    assert.equal(res.status, 0, res.stderr);
    const out = JSON.parse(res.stdout);

    assert.equal(out.ok, true);
    assert.equal(out.summary.scopeDriftCount, 0);
    assert.equal(out.summary.tellsCount, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('gate_runner.mjs passes when all CLI commands exit 0 and fails with tail on non-zero exit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'maestro-gates-'));
  try {
    const passRes = spawnSync(
      process.execPath,
      [
        GATE_RUNNER,
        '--cwd',
        dir,
        '--cmd',
        `"${process.execPath}" -e "process.exit(0)"`,
        '--json',
      ],
      { encoding: 'utf8', timeout: 15_000 }
    );
    assert.equal(passRes.status, 0, passRes.stderr);
    const passOut = JSON.parse(passRes.stdout);
    assert.equal(passOut.ok, true);
    assert.equal(passOut.passed, 1);
    assert.equal(passOut.failed, 0);

    const failRes = spawnSync(
      process.execPath,
      [
        GATE_RUNNER,
        '--cwd',
        dir,
        '--cmd',
        `"${process.execPath}" -e "console.error('lint failed'); process.exit(2)"`,
        '--json',
      ],
      { encoding: 'utf8', timeout: 15_000 }
    );
    assert.equal(failRes.status, 1);
    const failOut = JSON.parse(failRes.stdout);
    assert.equal(failOut.ok, false);
    assert.equal(failOut.failed, 1);
    assert.equal(failOut.results[0].exitCode, 2);
    assert.match(failOut.results[0].tail, /lint failed/);

    const longFailRes = spawnSync(
      process.execPath,
      [
        GATE_RUNNER,
        '--cwd',
        dir,
        '--cmd',
        `"${process.execPath}" -e "console.error('ROOT_ERROR_LINE\\n' + 'x'.repeat(3000) + '\\nFINAL_SUMMARY_LINE'); process.exit(1)"`,
        '--json',
      ],
      { encoding: 'utf8', timeout: 15_000 }
    );
    assert.equal(longFailRes.status, 1);
    const longFailOut = JSON.parse(longFailRes.stdout);
    assert.match(longFailOut.results[0].tail, /ROOT_ERROR_LINE/);
    assert.match(longFailOut.results[0].tail, /FINAL_SUMMARY_LINE/);
    assert.match(longFailOut.results[0].tail, /chars omitted/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('diff_audit.mjs --task scopes plan, excludes other active task files, and flags claimed overlaps', () => {
  const dir = initTempGitRepo();
  try {
    mkdirSync(join(dir, '.maestro', 'tasks', 'task-a'), { recursive: true });
    writeFileSync(
      join(dir, '.maestro', 'tasks', 'task-a', 'plan.md'),
      '# Plan A\n- Edit `src/app.ts`\n- Edit `src/shared.ts`\n',
      'utf8'
    );
    writeFileSync(
      join(dir, '.maestro', 'config.json'),
      JSON.stringify({
        activeTasks: {
          'task-a': { files: ['src/app.ts', 'src/shared.ts'] },
          'task-b': { files: ['src/other.ts', 'src/shared.ts'] },
        },
      }),
      'utf8'
    );

    writeFileSync(join(dir, 'src', 'app.ts'), 'export const version = 2;\n', 'utf8');
    // File owned by task-b containing a tell should be excluded from task-a tells & scopeDrift
    writeFileSync(join(dir, 'src', 'other.ts'), 'export const x = 1 as any;\n', 'utf8');
    // Unclaimed file should still be flagged as scopeDrift
    writeFileSync(join(dir, 'src', 'rogue.ts'), 'export const r = 1;\n', 'utf8');

    const res = spawnSync(process.execPath, [DIFF_AUDIT, '--cwd', dir, '--task', 'task-a', '--json'], {
      encoding: 'utf8',
      timeout: 15_000,
    });
    assert.equal(res.status, 0, res.stderr);
    const out = JSON.parse(res.stdout);

    assert.equal(out.ok, true);
    assert.equal(out.task, 'task-a');
    assert.deepEqual(out.scopeDrift, ['src/rogue.ts']);
    assert.deepEqual(out.otherTaskFiles, ['src/other.ts']);
    assert.deepEqual(out.claimedOverlaps, ['src/shared.ts']);
    assert.equal(out.summary.tellsCount, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('worktree.mjs creates, lists, and removes an isolated Maestro worktree safely', () => {
  const dir = initTempGitRepo();
  let createdPath = '';
  try {
    writeFileSync(join(dir, '.env.local'), 'SECRET=1\n', 'utf8');

    const createRes = spawnSync(
      process.execPath,
      [WORKTREE_HELPER, 'create', '--cwd', dir, '--slug', 'Feat Login!', '--json'],
      { encoding: 'utf8', timeout: 15_000 }
    );
    assert.equal(createRes.status, 0, createRes.stderr || createRes.stdout);
    const created = JSON.parse(createRes.stdout);
    assert.equal(created.ok, true);
    assert.equal(created.slug, 'feat-login');
    assert.equal(created.branch, 'maestro/feat-login');
    assert.deepEqual(created.copiedEnvFiles, ['.env.local']);
    assert.equal(existsSync(join(created.path, '.env.local')), true);
    createdPath = created.path;

    const listRes = spawnSync(process.execPath, [WORKTREE_HELPER, 'list', '--cwd', dir, '--json'], {
      encoding: 'utf8',
      timeout: 15_000,
    });
    assert.equal(listRes.status, 0, listRes.stderr);
    const listed = JSON.parse(listRes.stdout);
    assert.equal(listed.ok, true);
    assert.equal(listed.count, 2);
    assert.ok(listed.worktrees.some((w) => w.isMaestro && w.branch === 'maestro/feat-login'));

    // Refuses to remove main worktree
    const denyMain = spawnSync(
      process.execPath,
      [WORKTREE_HELPER, 'remove', '--cwd', dir, '--path', dir, '--json'],
      { encoding: 'utf8', timeout: 15_000 }
    );
    assert.equal(denyMain.status, 1);

    // Cleanly removes created worktree and deletes its branch
    // Remove copied untracked .env.local first so worktree is clean without --force
    rmSync(join(createdPath, '.env.local'), { force: true });
    const removeRes = spawnSync(
      process.execPath,
      [WORKTREE_HELPER, 'remove', '--cwd', dir, '--path', createdPath, '--delete-branch', '--json'],
      { encoding: 'utf8', timeout: 15_000 }
    );
    assert.equal(removeRes.status, 0, removeRes.stderr || removeRes.stdout);
    const removed = JSON.parse(removeRes.stdout);
    assert.equal(removed.ok, true);
    assert.equal(removed.deletedBranch, 'maestro/feat-login');
    assert.equal(existsSync(createdPath), false);
    createdPath = '';
  } finally {
    if (createdPath) rmSync(createdPath, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});
