#!/usr/bin/env node
/**
 * Maestro — Universal Diff & AI Code-Tell Auditor (Zero-Dependency CLI)
 *
 * Scans current git status + diff against .maestro/plan.md (if present) for:
 * 1. Scope Drift: modified/untracked files outside the plan's File & Reuse Map
 * 2. AI Code Tells in added (+) hunks: type-safety bypasses, leftover debug logs,
 *    empty catch blocks, setTimeout patches, Math.random keys, and new TODO/FIXME
 * 3. Diff Stats: modified vs. untracked file counts and +lines / -lines
 *
 * Usage:
 *   node <MAESTRO_SKILL_DIR>/scripts/diff_audit.mjs [--cwd <dir>] [--task <slug>] [--plan <path>] [--json]
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CODE_TELLS = [
  { id: 'ts-any-cast', label: '`as any` type bypass', re: /\bas\s+any\b/ },
  { id: 'ts-ignore', label: '`@ts-ignore` / `@ts-expect-error`', re: /@ts-(?:ignore|expect-error)\b/ },
  { id: 'debug-log', label: 'Leftover `console.log` / `debugger`', re: /\b(?:console\.log\s*\(|debugger\b)/ },
  { id: 'empty-catch', label: 'Empty `catch {}` block', re: /\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/ },
  { id: 'random-key', label: 'Non-deterministic `key={Math.random...}`', re: /key=\{\s*Math\.random\b/ },
  { id: 'settimeout-patch', label: '`setTimeout(` (verify not a timing hack)', re: /\bsetTimeout\s*\(/ },
  { id: 'todo-marker', label: 'New `TODO` / `FIXME` / `HACK` marker', re: /\b(?:TODO|FIXME|HACK)\s*:/ },
];

function parseArgs(argv) {
  const opts = { cwd: process.cwd(), plan: null, task: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cwd' && argv[i + 1]) {
      opts.cwd = resolve(argv[++i]);
    } else if (a === '--plan' && argv[i + 1]) {
      opts.plan = resolve(argv[++i]);
    } else if (a === '--task' && argv[i + 1]) {
      opts.task = argv[++i].trim();
    } else if (a === '--json') {
      opts.json = true;
    }
  }
  return opts;
}

function loadOtherTaskClaims(cwd, currentTask) {
  const claimed = new Set();
  if (!currentTask) return claimed;
  const cfgPath = join(cwd, '.maestro', 'config.json');
  if (!existsSync(cfgPath)) return claimed;
  try {
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    if (!cfg || !cfg.activeTasks || typeof cfg.activeTasks !== 'object' || Array.isArray(cfg.activeTasks)) {
      return claimed;
    }
    for (const [slug, taskCfg] of Object.entries(cfg.activeTasks)) {
      if (slug === currentTask) continue;
      if (taskCfg && Array.isArray(taskCfg.files)) {
        for (const f of taskCfg.files) {
          if (typeof f === 'string' && f.trim()) {
            claimed.add(normalizePath(f));
          }
        }
      }
    }
  } catch {
    // ignore malformed config.json
  }
  return claimed;
}

function matchesFileSet(filePath, fileSet) {
  for (const p of fileSet) {
    if (filePath === p || filePath.endsWith(`/${p}`) || p.endsWith(`/${filePath}`)) {
      return true;
    }
  }
  return false;
}

function runGit(args, cwd) {
  return spawnSync('git', args, { cwd, encoding: 'utf8', timeout: 30_000 });
}

function normalizePath(p) {
  return p.replace(/\\/g, '/').replace(/^\.\//, '').trim();
}

function extractPlannedFiles(planText) {
  const planned = new Set();
  const codeSpanRe = /`([^`\r\n]+)`/g;
  let m;
  while ((m = codeSpanRe.exec(planText)) !== null) {
    const token = normalizePath(m[1].split(':')[0]);
    if (!token || token.includes(' ')) continue;
    if (token.includes('/') || /\.[a-z0-9]{1,8}$/i.test(token)) {
      planned.add(token);
    }
  }
  return planned;
}

function scanAddedLines(diffText) {
  const findings = [];
  let currentFile = null;
  let lineNo = 0;
  let additions = 0;
  let deletions = 0;

  for (const rawLine of diffText.split(/\r?\n/)) {
    if (rawLine.startsWith('+++ b/')) {
      currentFile = normalizePath(rawLine.slice(6));
      continue;
    }
    const hunkMatch = rawLine.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      lineNo = Number.parseInt(hunkMatch[1], 10);
      continue;
    }
    if (rawLine.startsWith('+') && !rawLine.startsWith('+++')) {
      additions++;
      const content = rawLine.slice(1);
      if (currentFile && !currentFile.startsWith('.maestro/')) {
        for (const tell of CODE_TELLS) {
          if (tell.re.test(content)) {
            findings.push({
              file: currentFile,
              line: lineNo,
              id: tell.id,
              label: tell.label,
              snippet: content.trim().slice(0, 100),
            });
          }
        }
      }
      lineNo++;
    } else if (rawLine.startsWith('-') && !rawLine.startsWith('---')) {
      deletions++;
    } else if (!rawLine.startsWith('\\')) {
      lineNo++;
    }
  }

  return { additions, deletions, findings };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const statusRes = runGit(['status', '--short', '-uall'], opts.cwd);
  if (statusRes.error || statusRes.status !== 0) {
    const errOut = {
      ok: false,
      error: statusRes.stderr?.trim() || statusRes.error?.message || 'Not a git repository',
    };
    if (opts.json) {
      process.stdout.write(JSON.stringify(errOut, null, 2) + '\n');
    } else {
      process.stdout.write(`# Diff Audit\n\nSkipped: ${errOut.error}\n`);
    }
    process.exit(0);
  }

  const modifiedFiles = [];
  const untrackedFiles = [];
  for (const line of statusRes.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const code = line.slice(0, 2);
    const rawPath = line.slice(3).trim();
    const cleanPath = normalizePath(rawPath.includes(' -> ') ? rawPath.split(' -> ')[1] : rawPath);
    if (cleanPath.startsWith('.maestro/')) continue;
    if (code === '??') {
      untrackedFiles.push(cleanPath);
    } else {
      modifiedFiles.push(cleanPath);
    }
  }

  const unstaged = runGit(['diff', '--unified=0'], opts.cwd);
  const staged = runGit(['diff', '--cached', '--unified=0'], opts.cwd);
  const combinedDiff = `${staged.stdout ?? ''}\n${unstaged.stdout ?? ''}`;
  let { additions, deletions, findings } = scanAddedLines(combinedDiff);

  // Also scan untracked text files for tells and count their lines in additions
  for (const relPath of untrackedFiles) {
    try {
      const fullPath = join(opts.cwd, relPath);
      const text = readFileSync(fullPath, 'utf8');
      if (text.includes('\0')) continue; // skip binary
      const lines = text.split(/\r?\n/);
      const lineCount =
        text.length === 0 ? 0 : lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
      additions += lineCount;
      for (let idx = 0; idx < lines.length; idx++) {
        for (const tell of CODE_TELLS) {
          if (tell.re.test(lines[idx])) {
            findings.push({
              file: relPath,
              line: idx + 1,
              id: tell.id,
              label: tell.label,
              snippet: lines[idx].trim().slice(0, 100),
            });
          }
        }
      }
    } catch {
      // ignore unreadable untracked paths (e.g., directories)
    }
  }

  const planPath =
    opts.plan ??
    (opts.task ? join(opts.cwd, '.maestro', 'tasks', opts.task, 'plan.md') : join(opts.cwd, '.maestro', 'plan.md'));
  const otherTaskClaims = loadOtherTaskClaims(opts.cwd, opts.task);
  const otherTaskFiles = [];
  const claimedOverlaps = [];
  const scopeDrift = [];
  let planChecked = false;
  let planned = new Set();
  if (existsSync(planPath)) {
    planChecked = true;
    planned = extractPlannedFiles(readFileSync(planPath, 'utf8'));
    if (otherTaskClaims.size > 0) {
      for (const p of planned) {
        if (matchesFileSet(p, otherTaskClaims)) claimedOverlaps.push(p);
      }
    }
    if (planned.size > 0) {
      for (const f of [...modifiedFiles, ...untrackedFiles]) {
        const inPlan = matchesFileSet(f, planned);
        if (!inPlan) {
          if (otherTaskClaims.size > 0 && matchesFileSet(f, otherTaskClaims)) {
            otherTaskFiles.push(f);
          } else {
            scopeDrift.push(f);
          }
        }
      }
    }
  } else if (otherTaskClaims.size > 0) {
    for (const f of [...modifiedFiles, ...untrackedFiles]) {
      if (matchesFileSet(f, otherTaskClaims)) otherTaskFiles.push(f);
    }
  }

  if (otherTaskFiles.length > 0) {
    const otherSet = new Set(otherTaskFiles);
    findings = findings.filter((t) => !otherSet.has(t.file));
  }

  const result = {
    ok: true,
    task: opts.task,
    summary: {
      modifiedFiles: modifiedFiles.length,
      untrackedFiles: untrackedFiles.length,
      additions,
      deletions,
      planChecked,
      scopeDriftCount: scopeDrift.length,
      otherTaskFilesCount: otherTaskFiles.length,
      claimedOverlapsCount: claimedOverlaps.length,
      tellsCount: findings.length,
    },
    scopeDrift,
    otherTaskFiles,
    claimedOverlaps,
    tells: findings,
  };

  if (opts.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    return;
  }

  const lines = [
    '# Maestro — Diff Audit',
    '',
    `- **Files:** ${modifiedFiles.length} modified, ${untrackedFiles.length} untracked (+${additions} / -${deletions} lines)`,
    `- **Plan Scope Check:** ${planChecked ? (scopeDrift.length === 0 ? 'Clean (0 out-of-plan files)' : `${scopeDrift.length} file(s) outside plan`) : 'No plan.md found (skipped)'}`,
    `- **AI Code Tells Found:** ${findings.length}`,
  ];
  if (otherTaskFiles.length > 0) {
    lines.push(`- **Other Active Task Files (Excluded):** ${otherTaskFiles.length}`);
  }
  if (claimedOverlaps.length > 0) {
    lines.push(`- **File-Claim Overlaps (Conflict Risk):** ${claimedOverlaps.length}`);
  }

  if (claimedOverlaps.length > 0) {
    lines.push('', '## File-Claim Overlaps With Other Active Tasks');
    for (const f of claimedOverlaps) lines.push(`- \`${f}\``);
  }

  if (scopeDrift.length > 0) {
    lines.push('', '## Scope Drift (Files Not Listed in Plan)');
    for (const f of scopeDrift) lines.push(`- \`${f}\``);
  }

  if (findings.length > 0) {
    lines.push('', '## AI Code Tells (Review Before Approval)');
    for (const f of findings.slice(0, 30)) {
      lines.push(`- \`${f.file}:${f.line}\` — ${f.label}: \`${f.snippet}\``);
    }
    if (findings.length > 30) {
      lines.push(`- ...and ${findings.length - 30} more`);
    }
  }

  process.stdout.write(lines.join('\n') + '\n');
}

main();
