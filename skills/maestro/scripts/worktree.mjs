#!/usr/bin/env node
/**
 * Maestro — Git Worktree Isolation Helper (Zero-Dependency CLI)
 *
 * Isolates concurrent /maestro tasks into dedicated git worktrees so each task
 * gets its own .maestro/ state, hooks, git diff, and build/test working tree.
 *
 * Usage:
 *   node <MAESTRO_SKILL_DIR>/scripts/worktree.mjs create --cwd <repo> --slug <task-slug> [--base <ref>] [--dir <path>] [--json]
 *   node <MAESTRO_SKILL_DIR>/scripts/worktree.mjs list   --cwd <repo> [--json]
 *   node <MAESTRO_SKILL_DIR>/scripts/worktree.mjs remove --cwd <repo> --path <worktree-dir> [--delete-branch] [--force] [--json]
 */

import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const SAFE_ENV_FILES = ['.env', '.env.local'];

function runGit(args, cwd) {
  return spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 30_000 });
}

function sanitizeSlug(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const opts = {
    command: command ?? '',
    cwd: process.cwd(),
    slug: '',
    base: '',
    dir: '',
    path: '',
    deleteBranch: false,
    force: false,
    json: false,
  };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--cwd' && rest[i + 1]) opts.cwd = resolve(rest[++i]);
    else if (a === '--slug' && rest[i + 1]) opts.slug = rest[++i];
    else if (a === '--base' && rest[i + 1]) opts.base = rest[++i];
    else if (a === '--dir' && rest[i + 1]) opts.dir = resolve(rest[++i]);
    else if (a === '--path' && rest[i + 1]) opts.path = resolve(rest[++i]);
    else if (a === '--delete-branch') opts.deleteBranch = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--json') opts.json = true;
  }
  return opts;
}

function printOut(obj, jsonMode, humanLines) {
  if (jsonMode) {
    process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
  } else {
    process.stdout.write(humanLines.join('\n') + '\n');
  }
}

function fail(message, jsonMode) {
  printOut({ ok: false, error: message }, jsonMode, [`Error: ${message}`]);
  process.exit(1);
}

function resolveRepoRoot(cwd) {
  const res = runGit(['rev-parse', '--show-toplevel'], cwd);
  if (res.error || res.status !== 0) {
    return null;
  }
  return res.stdout.trim();
}

function parseWorktreeList(porcelainText) {
  const entries = [];
  let current = null;
  for (const line of porcelainText.split(/\r?\n/)) {
    if (!line.trim()) {
      if (current) entries.push(current);
      current = null;
      continue;
    }
    if (line.startsWith('worktree ')) {
      current = { path: line.slice(9).trim(), head: '', branch: '', isMaestro: false };
    } else if (current && line.startsWith('HEAD ')) {
      current.head = line.slice(5).trim();
    } else if (current && line.startsWith('branch ')) {
      const ref = line.slice(7).trim();
      current.branch = ref.replace(/^refs\/heads\//, '');
      current.isMaestro = ref.startsWith('refs/heads/maestro/');
    }
  }
  if (current) entries.push(current);
  return entries;
}

function ensureMaestroExcluded(repoCwd) {
  const check = runGit(['check-ignore', '-q', '.maestro/'], repoCwd);
  if (check.status === 0) return;
  const excludeRes = runGit(['rev-parse', '--git-path', 'info/exclude'], repoCwd);
  if (excludeRes.status !== 0) return;
  const excludePath = resolve(repoCwd, excludeRes.stdout.trim());
  mkdirSync(dirname(excludePath), { recursive: true });
  const existing = existsSync(excludePath) ? readFileSync(excludePath, 'utf8') : '';
  if (!existing.split(/\r?\n/).some((l) => l.trim() === '.maestro/')) {
    const prefix = existing.length > 0 && !existing.endsWith('\n') ? '\n' : '';
    appendFileSync(excludePath, `${prefix}.maestro/\n`, 'utf8');
  }
}

function canonicalPath(p) {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}

function handleCreate(opts, repoRoot) {
  const slug = sanitizeSlug(opts.slug);
  if (!slug) {
    return fail('Missing or invalid --slug (use lowercase letters/numbers/hyphens).', opts.json);
  }

  const branch = `maestro/${slug}`;
  const targetDir = opts.dir || join(dirname(repoRoot), `${basename(repoRoot)}--maestro-${slug}`);
  if (existsSync(targetDir)) {
    return fail(`Target worktree path already exists: ${targetDir}`, opts.json);
  }

  const addArgs = ['worktree', 'add', '-b', branch, targetDir];
  if (opts.base) addArgs.push(opts.base);

  const addRes = runGit(addArgs, repoRoot);
  if (addRes.error || addRes.status !== 0) {
    return fail(addRes.stderr?.trim() || addRes.error?.message || 'git worktree add failed', opts.json);
  }

  ensureMaestroExcluded(targetDir);

  const copiedEnvFiles = [];
  for (const name of SAFE_ENV_FILES) {
    const src = join(repoRoot, name);
    const dst = join(targetDir, name);
    if (existsSync(src) && !existsSync(dst)) {
      copyFileSync(src, dst);
      copiedEnvFiles.push(name);
    }
  }

  const result = {
    ok: true,
    slug,
    branch,
    path: canonicalPath(targetDir),
    copiedEnvFiles,
  };
  printOut(result, opts.json, [
    `Created Maestro worktree: ${result.path}`,
    `- Branch: ${result.branch}`,
    `- Copied local env files: ${copiedEnvFiles.length > 0 ? copiedEnvFiles.join(', ') : 'none'}`,
  ]);
}

function handleList(opts, repoRoot) {
  const res = runGit(['worktree', 'list', '--porcelain'], repoRoot);
  if (res.error || res.status !== 0) {
    return fail(res.stderr?.trim() || res.error?.message || 'git worktree list failed', opts.json);
  }
  const worktrees = parseWorktreeList(res.stdout);
  const result = { ok: true, count: worktrees.length, worktrees };
  const humanLines = ['# Git Worktrees', ''];
  for (const wt of worktrees) {
    humanLines.push(`- ${wt.path} (${wt.branch || 'detached'})${wt.isMaestro ? ' [maestro]' : ''}`);
  }
  printOut(result, opts.json, humanLines);
}

function handleRemove(opts, repoRoot) {
  if (!opts.path) {
    return fail('Missing --path <worktree-dir> for remove.', opts.json);
  }

  const listRes = runGit(['worktree', 'list', '--porcelain'], repoRoot);
  if (listRes.error || listRes.status !== 0) {
    return fail(listRes.stderr?.trim() || listRes.error?.message || 'git worktree list failed', opts.json);
  }
  const worktrees = parseWorktreeList(listRes.stdout);
  const targetCanon = canonicalPath(opts.path);
  const mainCanon = worktrees.length > 0 ? canonicalPath(worktrees[0].path) : canonicalPath(repoRoot);

  if (targetCanon === mainCanon) {
    return fail('Refusing to remove the main worktree.', opts.json);
  }

  const match = worktrees.find((wt) => canonicalPath(wt.path) === targetCanon);
  if (!match) {
    return fail(`Worktree not registered: ${opts.path}`, opts.json);
  }

  const rmArgs = ['worktree', 'remove'];
  if (opts.force) rmArgs.push('--force');
  rmArgs.push(match.path);

  const rmRes = runGit(rmArgs, repoRoot);
  if (rmRes.error || rmRes.status !== 0) {
    return fail(rmRes.stderr?.trim() || rmRes.error?.message || 'git worktree remove failed', opts.json);
  }

  let deletedBranch = null;
  if (opts.deleteBranch && match.branch) {
    const branchFlag = opts.force ? '-D' : '-d';
    const brRes = runGit(['branch', branchFlag, match.branch], repoRoot);
    if (brRes.error || brRes.status !== 0) {
      return fail(
        `Worktree removed, but failed to delete branch ${match.branch}: ${brRes.stderr?.trim() || brRes.error?.message}`,
        opts.json
      );
    }
    deletedBranch = match.branch;
  }

  const result = { ok: true, removedPath: match.path, deletedBranch };
  printOut(result, opts.json, [
    `Removed worktree: ${match.path}`,
    ...(deletedBranch ? [`Deleted branch: ${deletedBranch}`] : []),
  ]);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!['create', 'list', 'remove'].includes(opts.command)) {
    return fail('Usage: worktree.mjs <create|list|remove> --cwd <repo> ...', opts.json);
  }
  const repoRoot = resolveRepoRoot(opts.cwd);
  if (!repoRoot) {
    return fail(`Not a git repository: ${opts.cwd}`, opts.json);
  }

  if (opts.command === 'create') return handleCreate(opts, repoRoot);
  if (opts.command === 'list') return handleList(opts, repoRoot);
  return handleRemove(opts, repoRoot);
}

main();
