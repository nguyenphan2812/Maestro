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
    cfg = JSON.parse(readFileSync(resolve(workspaceRoot, '.conductor', 'config.json'), 'utf8'));
  } catch {
    return out({ decision: 'allow' });
  }

  if (!cfg || cfg.active !== true || !cfg.readOnly) {
    return out({ decision: 'allow' });
  }

  const modelName = typeof payload.modelName === 'string' ? payload.modelName : '';
  if (!modelName) return out({ decision: 'allow' });

  const readOnlyRe = new RegExp(cfg.readOnly, 'i');
  if (!readOnlyRe.test(modelName)) {
    return out({ decision: 'allow' });
  }

  const targetPaths = extractTargetPaths(payload.toolCall?.args);
  if (targetPaths.length === 0) {
    return out({
      decision: 'deny',
      reason: `Swarm Conductor guard: read-only role (${modelName}) cannot edit files without a verifiable target path inside .conductor/.`,
    });
  }

  const conductorDir = resolve(workspaceRoot, '.conductor');
  for (const targetPath of targetPaths) {
    const resolvedTarget = resolve(workspaceRoot, targetPath);
    const relToConductor = relative(conductorDir, resolvedTarget);
    const normalizedRel = relToConductor.replace(/\\/g, '/');

    const isInsideConductor =
      normalizedRel !== '' &&
      !normalizedRel.startsWith('..') &&
      !isAbsolute(relToConductor);

    if (isInsideConductor && normalizedRel.toLowerCase() === 'stop-count') {
      return out({
        decision: 'deny',
        reason: `Swarm Conductor guard: read-only role (${modelName}) cannot modify .conductor/stop-count.`,
      });
    }

    if (!isInsideConductor) {
      return out({
        decision: 'deny',
        reason: `Swarm Conductor guard: read-only role (${modelName}) cannot edit repository files directly. Delegate code edits to @coder via post_message.`,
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
