import { readFileSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const MAX_RETRIES = 2;
const GATE_TIMEOUT_MS = 240_000;
const TAIL_CHARS = 1500;

function out(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

function norm(val) {
  return typeof val === 'string' ? val.trim() : '';
}

// Exact case-insensitive match for configured `leader` model name.
function exactModelMatch(a, b) {
  return Boolean(a && b) && a.toLowerCase() === b.toLowerCase();
}

// Legacy regex match for `readOnly` (invalid regex does not skip gates).
function matchesReadOnlyRegex(pattern, modelName) {
  if (!pattern || !modelName) return false;
  try {
    return new RegExp(pattern, 'i').test(modelName);
  } catch {
    return false;
  }
}

function removeIfExists(filePath) {
  try {
    unlinkSync(filePath);
  } catch {
    // ignore missing file
  }
}

function readCount(countPath) {
  try {
    const n = Number.parseInt(readFileSync(countPath, 'utf8').trim(), 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

function main() {
  const raw = readFileSync(0, 'utf8');
  if (!raw.trim()) return out({});

  const payload = JSON.parse(raw);

  // Skip gate verification if the agent stopped due to cancel, error, or hard limit.
  if (payload.terminationReason && payload.terminationReason !== 'NO_TOOL_CALL') {
    return out({});
  }

  const workspaceRoot = Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : null;
  if (!workspaceRoot) return out({});

  const stateDir = join(workspaceRoot, '.maestro');
  let cfg;
  try {
    cfg = JSON.parse(readFileSync(join(stateDir, 'config.json'), 'utf8'));
  } catch {
    return out({});
  }

  const activeTasks =
    cfg && cfg.activeTasks && typeof cfg.activeTasks === 'object' && !Array.isArray(cfg.activeTasks)
      ? cfg.activeTasks
      : null;
  const isActive = activeTasks !== null ? Object.keys(activeTasks).length > 0 : Boolean(cfg && cfg.active === true);

  if (!isActive) {
    return out({});
  }

  const mergedGates = [];
  const seenGates = new Set();
  if (activeTasks !== null) {
    for (const taskCfg of Object.values(activeTasks)) {
      if (taskCfg && Array.isArray(taskCfg.gates)) {
        for (const g of taskCfg.gates) {
          if (typeof g === 'string' && g.trim() && !seenGates.has(g)) {
            seenGates.add(g);
            mergedGates.push(g);
          }
        }
      }
    }
  }
  if (mergedGates.length === 0 && Array.isArray(cfg.gates)) {
    for (const g of cfg.gates) {
      if (typeof g === 'string' && g.trim() && !seenGates.has(g)) {
        seenGates.add(g);
        mergedGates.push(g);
      }
    }
  }

  if (mergedGates.length === 0) {
    return out({});
  }

  // Only skip gates when modelName explicitly matches configured leader or readOnly.
  // Missing or unrecognized modelName still runs verification gates.
  const modelName = norm(payload.modelName);
  const leader = norm(cfg.leader);
  const readOnly = norm(cfg.readOnly);
  if (modelName && (exactModelMatch(modelName, leader) || matchesReadOnlyRegex(readOnly, modelName))) {
    return out({});
  }

  const countPath = join(stateDir, 'stop-count');

  for (const gate of mergedGates) {
    if (typeof gate !== 'string' || !gate.trim()) continue;
    const res = spawnSync(gate, {
      shell: true,
      cwd: workspaceRoot,
      encoding: 'utf8',
      timeout: GATE_TIMEOUT_MS,
    });

    const failed = res.error || res.status !== 0;
    if (failed) {
      const count = readCount(countPath);
      if (count < MAX_RETRIES) {
        mkdirSync(stateDir, { recursive: true });
        writeFileSync(countPath, String(count + 1), 'utf8');
        const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}${res.error ? `\n${res.error.message}` : ''}`.trim();
        const tail = combined.length > TAIL_CHARS ? combined.slice(-TAIL_CHARS) : combined;
        const exitCode = res.status ?? 'timeout/error';
        return out({
          decision: 'continue',
          reason: `Verification gate failed (attempt ${count + 1}/${MAX_RETRIES}):\nCommand: ${gate}\nExit code: ${exitCode}\nOutput (last ${TAIL_CHARS} chars):\n${tail}`,
        });
      }
      removeIfExists(countPath);
      return out({});
    }
  }

  removeIfExists(countPath);
  return out({});
}

try {
  main();
} catch {
  out({});
}
