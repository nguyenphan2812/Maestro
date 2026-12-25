import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

const TARGET_PATH_KEYS = [
  'Path',
  'path',
  'TargetFile',
  'targetFile',
  'file_path',
  'filePath',
  'TargetPath',
  'targetPath',
  'Paths',
  'paths',
];

function out(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

function norm(val) {
  return typeof val === 'string' ? val.trim() : '';
}

// Exact case-insensitive match for configured `leader` and `coder` model names.
function exactModelMatch(a, b) {
  return Boolean(a && b) && a.toLowerCase() === b.toLowerCase();
}

// Legacy regex match for `readOnly` (fail-closed if pattern is invalid).
function matchesReadOnlyRegex(pattern, modelName) {
  if (!pattern || !modelName) return false;
  try {
    return new RegExp(pattern, 'i').test(modelName);
  } catch {
    return true;
  }
}

function extractTargetPaths(args) {
  if (!args || typeof args !== 'object') return [];
  const paths = [];
  for (const key of TARGET_PATH_KEYS) {
    const val = args[key];
    if (typeof val === 'string' && val.trim()) {
      paths.push(val.trim());
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string' && item.trim()) {
          paths.push(item.trim());
        }
      }
    }
  }
  return paths;
}

function main() {
  const raw = readFileSync(0, 'utf8');
  if (!raw.trim()) return out({ decision: 'allow' });

  const payload = JSON.parse(raw);
  const workspaceRoot = Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : null;
  if (!workspaceRoot) return out({ decision: 'allow' });

  let cfg;
  try {
    cfg = JSON.parse(readFileSync(resolve(workspaceRoot, '.maestro', 'config.json'), 'utf8'));
  } catch {
    return out({ decision: 'allow' });
  }

  const activeTasks =
    cfg && cfg.activeTasks && typeof cfg.activeTasks === 'object' && !Array.isArray(cfg.activeTasks)
      ? cfg.activeTasks
      : null;
  const isActive = activeTasks !== null ? Object.keys(activeTasks).length > 0 : Boolean(cfg && cfg.active === true);

  if (!isActive) {
    return out({ decision: 'allow' });
  }

  const leader = norm(cfg.leader);
  const coder = norm(cfg.coder);
  const readOnly = norm(cfg.readOnly);
  const modelName = norm(payload.modelName);
  const debugCtx = `(received modelName="${modelName || '(missing)'}", configured coder="${coder || '(unset)'}")`;

  let denyPrefix = null;

  if (!coder && !readOnly) {
    denyPrefix = `Maestro guard: active config is missing role configuration ${debugCtx}`;
  } else if (leader && coder && exactModelMatch(leader, coder)) {
    denyPrefix = `Maestro guard: invalid config — leader and coder cannot be the same model ("${leader}") ${debugCtx}`;
  } else if (!modelName) {
    denyPrefix = `Maestro guard: missing modelName in hook payload while active ${debugCtx}`;
  } else if (coder) {
    const isLeaderOrReadOnly =
      exactModelMatch(modelName, leader) || matchesReadOnlyRegex(readOnly, modelName);
    const isCoder = exactModelMatch(modelName, coder);

    if (isLeaderOrReadOnly && isCoder) {
      denyPrefix = `Maestro guard: invalid config — configured coder overlaps leader/readOnly role ${debugCtx}`;
    } else if (isLeaderOrReadOnly) {
      denyPrefix = `Maestro guard: read-only role ${debugCtx}`;
    } else if (!isCoder) {
      denyPrefix = `Maestro guard: model does not match configured coder ${debugCtx}`;
    } else {
      return out({ decision: 'allow' });
    }
  } else {
    // Legacy config: only `readOnly` regex is set (no `coder` field).
    if (matchesReadOnlyRegex(readOnly, modelName)) {
      denyPrefix = `Maestro guard: read-only role ${debugCtx}`;
    } else {
      return out({ decision: 'allow' });
    }
  }

  const targetPaths = extractTargetPaths(payload.toolCall?.args);
  if (targetPaths.length === 0) {
    return out({
      decision: 'deny',
      reason: `${denyPrefix} cannot edit files without a verifiable target path inside .maestro/.`,
    });
  }

  const maestroDir = resolve(workspaceRoot, '.maestro');
  for (const targetPath of targetPaths) {
    const resolvedTarget = resolve(workspaceRoot, targetPath);
    const relToMaestro = relative(maestroDir, resolvedTarget);
    const normalizedRel = relToMaestro.replace(/\\/g, '/');

    const isInsideMaestro =
      normalizedRel !== '' &&
      !normalizedRel.startsWith('..') &&
      !isAbsolute(relToMaestro);

    const lowerRel = normalizedRel.toLowerCase();
    if (isInsideMaestro && (lowerRel === 'stop-count' || lowerRel.endsWith('/stop-count'))) {
      return out({
        decision: 'deny',
        reason: `${denyPrefix} cannot modify .maestro/stop-count.`,
      });
    }

    if (!isInsideMaestro) {
      return out({
        decision: 'deny',
        reason: `${denyPrefix} cannot edit repository files directly. Delegate code edits to @coder via post_message.`,
      });
    }
  }

  return out({ decision: 'allow' });
}

try {
  main();
} catch {
  out({ decision: 'allow' });
}
