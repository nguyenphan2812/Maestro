import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function out(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

function main() {
  const raw = readFileSync(0, 'utf8');
  if (!raw.trim()) return out({ decision: 'allow' });

  const payload = JSON.parse(raw);
  const workspaceRoot = Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : null;
  if (!workspaceRoot) return out({ decision: 'allow' });

  let cfg;
  try {
    cfg = JSON.parse(readFileSync(join(workspaceRoot, '.conductor', 'config.json'), 'utf8'));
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

  const argsStr = JSON.stringify(payload.toolCall?.args ?? {}).replace(/\\\\/g, '/').replace(/\\/g, '/');
  if (argsStr.includes('.conductor/')) {
    return out({ decision: 'allow' });
  }

  return out({
    decision: 'deny',
    reason: `Swarm Conductor guard: read-only role (${modelName}) cannot edit repository files directly. Delegate code edits to @coder via post_message.`,
  });
}

try {
  main();
} catch {
  out({ decision: 'allow' });
}
