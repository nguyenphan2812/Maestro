#!/usr/bin/env node
/**
 * Maestro — Universal Verification Gate Runner (Zero-Dependency CLI)
 *
 * Runs verification commands sequentially and outputs an evidence-backed table
 * of raw exit codes + failure tails. Works on any AI coding agent with shell access.
 *
 * Usage:
 *   node <MAESTRO_SKILL_DIR>/scripts/gate_runner.mjs [--cwd <dir>] [--cmd "<cmd1>"] [--cmd "<cmd2>"] [--json]
 *   (If no --cmd is given, reads `gates` array from <cwd>/.maestro/config.json.)
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const GATE_TIMEOUT_MS = 240_000;
const HEAD_CHARS = 900;
const TAIL_CHARS = 900;

function formatFailureExcerpt(text) {
  if (!text) return '';
  if (text.length <= HEAD_CHARS + TAIL_CHARS + 64) return text;
  const omitted = text.length - HEAD_CHARS - TAIL_CHARS;
  return `${text.slice(0, HEAD_CHARS)}\n... (${omitted} chars omitted) ...\n${text.slice(-TAIL_CHARS)}`;
}

function parseArgs(argv) {
  const opts = { cwd: process.cwd(), cmds: [], json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cwd' && argv[i + 1]) {
      opts.cwd = resolve(argv[++i]);
    } else if (a === '--cmd' && argv[i + 1]) {
      opts.cmds.push(argv[++i]);
    } else if (a === '--json') {
      opts.json = true;
    }
  }
  return opts;
}

function loadGatesFromConfig(cwd) {
  const cfgPath = join(cwd, '.maestro', 'config.json');
  if (!existsSync(cfgPath)) return [];
  try {
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    return Array.isArray(cfg?.gates) ? cfg.gates.filter((g) => typeof g === 'string' && g.trim()) : [];
  } catch {
    return [];
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const gates = opts.cmds.length > 0 ? opts.cmds : loadGatesFromConfig(opts.cwd);

  if (gates.length === 0) {
    const empty = { ok: true, passed: 0, failed: 0, results: [], note: 'No gates configured.' };
    if (opts.json) {
      process.stdout.write(JSON.stringify(empty, null, 2) + '\n');
    } else {
      process.stdout.write('# Verification Gates\n\nNo gates configured (pass `--cmd "<command>"` or set `gates` in `.maestro/config.json`).\n');
    }
    process.exit(0);
  }

  const results = [];
  let failedCount = 0;

  for (const cmd of gates) {
    const start = Date.now();
    const res = spawnSync(cmd, {
      shell: true,
      cwd: opts.cwd,
      encoding: 'utf8',
      timeout: GATE_TIMEOUT_MS,
    });
    const durationMs = Date.now() - start;
    const exitCode = res.status ?? -1;
    const passed = !res.error && exitCode === 0;
    if (!passed) failedCount++;

    const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}${res.error ? `\n${res.error.message}` : ''}`.trim();
    const tail = !passed ? formatFailureExcerpt(combined) : '';

    results.push({ cmd, exitCode, passed, durationMs, tail });
  }

  const report = {
    ok: failedCount === 0,
    passed: results.length - failedCount,
    failed: failedCount,
    results,
  };

  if (opts.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    const lines = [
      '# Maestro — Verification Gates',
      '',
      '| Command | Exit Code | Status | Duration |',
      '| :--- | :---: | :---: | :---: |',
    ];
    for (const r of results) {
      lines.push(`| \`${r.cmd}\` | \`${r.exitCode}\` | ${r.passed ? 'PASS' : 'FAIL'} | ${r.durationMs}ms |`);
    }
    for (const r of results.filter((x) => !x.passed)) {
      lines.push('', `### Failure Excerpt: \`${r.cmd}\` (exit ${r.exitCode})`, '```text', r.tail || '(no output)', '```');
    }
    process.stdout.write(lines.join('\n') + '\n');
  }

  process.exit(failedCount === 0 ? 0 : 1);
}

main();
