import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { homedir, platform } from 'node:os';

const IS_WIN = platform() === 'win32';
const HOME = homedir();
const LOCAL_BIN = join(HOME, '.local', 'bin');

function augmentedEnv() {
  const sep = IS_WIN ? ';' : ':';
  const currentPath = process.env.PATH || process.env.Path || '';
  const extra = [LOCAL_BIN, join(HOME, '.cargo', 'bin')].filter((p) => !currentPath.includes(p));
  const nextPath = extra.length ? `${extra.join(sep)}${sep}${currentPath}` : currentPath;
  return { ...process.env, PATH: nextPath, Path: nextPath };
}

function findCommand(cmd, env) {
  const probe = IS_WIN ? 'where.exe' : 'which';
  const res = spawnSync(probe, [cmd], { encoding: 'utf8', env, windowsHide: true });
  if (res.status === 0 && res.stdout) {
    const first = res.stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    if (first) return first;
  }
  const direct = join(LOCAL_BIN, IS_WIN ? `${cmd}.exe` : cmd);
  return existsSync(direct) ? direct : null;
}

function ensureGitExclude(workspaceRoot, entry) {
  const gitDir = join(workspaceRoot, '.git');
  if (!existsSync(gitDir)) return false;
  const infoDir = join(gitDir, 'info');
  const excludePath = join(infoDir, 'exclude');
  try {
    mkdirSync(infoDir, { recursive: true });
    const existing = existsSync(excludePath) ? readFileSync(excludePath, 'utf8') : '';
    const lines = existing.split(/\r?\n/).map((l) => l.trim());
    if (lines.includes(entry)) return false;
    const prefix = existing.length > 0 && !existing.endsWith('\n') ? '\n' : '';
    writeFileSync(excludePath, `${existing}${prefix}${entry}\n`, 'utf8');
    return true;
  } catch {
    return false;
  }
}

function readPref() {
  const prefPath = join(HOME, '.gemini', 'config', 'swarm-conductor-models.json');
  try {
    const cfg = JSON.parse(readFileSync(prefPath, 'utf8'));
    return cfg?.graphify ?? null;
  } catch {
    return null;
  }
}

function out(obj) {
  process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
}

function cmdStatus(workspaceRoot) {
  const env = augmentedEnv();
  const graphifyBin = findCommand('graphify', env);
  const uvBin = findCommand('uv', env);
  const reportPath = join(workspaceRoot, 'graphify-out', 'GRAPH_REPORT.md');
  const graphJsonPath = join(workspaceRoot, 'graphify-out', 'graph.json');
  out({
    installed: Boolean(graphifyBin),
    graphifyPath: graphifyBin,
    uvInstalled: Boolean(uvBin),
    pref: readPref(),
    hasReport: existsSync(reportPath),
    hasGraphJson: existsSync(graphJsonPath),
    reportPath: existsSync(reportPath) ? reportPath : null,
    graphJsonPath: existsSync(graphJsonPath) ? graphJsonPath : null,
  });
}

function cmdInstall() {
  let env = augmentedEnv();
  let uvBin = findCommand('uv', env);
  if (!uvBin) {
    const uvInstall = IS_WIN
      ? spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', 'irm https://astral.sh/uv/install.ps1 | iex'], {
          encoding: 'utf8',
          env,
          timeout: 180_000,
        })
      : spawnSync('sh', ['-c', 'curl -LsSf https://astral.sh/uv/install.sh | sh'], {
          encoding: 'utf8',
          env,
          timeout: 180_000,
        });
    if (uvInstall.status !== 0) {
      out({ ok: false, step: 'install-uv', status: uvInstall.status, stderr: (uvInstall.stderr || '').slice(-1000) });
      process.exit(1);
    }
    env = augmentedEnv();
    uvBin = findCommand('uv', env);
    if (!uvBin) {
      out({ ok: false, step: 'locate-uv', message: 'uv installed but not found on PATH or ~/.local/bin' });
      process.exit(1);
    }
  }

  const gInstall = spawnSync(uvBin, ['tool', 'install', '--python', '3.12', 'graphifyy'], {
    encoding: 'utf8',
    env,
    timeout: 300_000,
  });
  if (gInstall.status !== 0) {
    out({ ok: false, step: 'install-graphifyy', status: gInstall.status, stderr: (gInstall.stderr || '').slice(-1000) });
    process.exit(1);
  }

  const graphifyBin = findCommand('graphify', augmentedEnv());
  out({ ok: Boolean(graphifyBin), uvPath: uvBin, graphifyPath: graphifyBin });
  if (!graphifyBin) process.exit(1);
}

function cmdUpdate(workspaceRoot) {
  const env = augmentedEnv();
  const graphifyBin = findCommand('graphify', env);
  if (!graphifyBin) {
    out({ ok: false, reason: 'not-installed' });
    process.exit(0);
  }

  const excluded = ensureGitExclude(workspaceRoot, 'graphify-out/');
  const graphDir = join(workspaceRoot, 'graphify-out');
  const args = ['update', '.'];

  const res = spawnSync(graphifyBin, args, {
    cwd: workspaceRoot,
    encoding: 'utf8',
    env,
    timeout: 180_000,
    windowsHide: true,
  });

  const reportPath = join(graphDir, 'GRAPH_REPORT.md');
  const graphJsonPath = join(graphDir, 'graph.json');
  out({
    ok: res.status === 0,
    command: `graphify ${args.join(' ')}`,
    exitCode: res.status,
    gitExcluded: excluded,
    reportPath: existsSync(reportPath) ? reportPath : null,
    graphJsonPath: existsSync(graphJsonPath) ? graphJsonPath : null,
    stderr: res.status !== 0 ? (res.stderr || res.stdout || '').slice(-1000) : undefined,
  });
}

const [action = 'status', workspaceArg] = process.argv.slice(2);
const workspaceRoot = workspaceArg || process.cwd();

if (action === 'status') cmdStatus(workspaceRoot);
else if (action === 'install') cmdInstall();
else if (action === 'update') cmdUpdate(workspaceRoot);
else {
  out({ ok: false, error: `Unknown action: ${action}. Use status | install | update.` });
  process.exit(1);
}
