import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { readCfg } from './cfg.js';
import { isResource, loadResource, scanResources } from './resources.js';
import { lintManifest } from './rules-manifest.js';
import { lintCfg, lintReferences } from './rules-server.js';

export class UsageError extends Error {}

/**
 * Accepts a server folder, a server.cfg, a resources folder or a single resource.
 * Returns { mode, resourceCount, issues }.
 */
export function lint(target, { cfg, resources: resourcesDir } = {}) {
  // --cfg on its own means the same as passing that file as the path.
  const given = target ?? (cfg && !resourcesDir ? cfg : '.');
  const path = resolve(given);
  if (!existsSync(path)) throw new UsageError(`"${given}" does not exist`);

  let cfgFile = cfg ? resolve(cfg) : null;
  let root = resourcesDir ? resolve(resourcesDir) : null;

  if (statSync(path).isFile()) {
    cfgFile ??= path;
    root ??= join(dirname(path), 'resources');
  } else if (!cfgFile && !root && isResource(path)) {
    return { mode: 'resource', resourceCount: 1, issues: lintManifest(loadResource(path)) };
  } else {
    if (!cfgFile && existsSync(join(path, 'server.cfg'))) cfgFile = join(path, 'server.cfg');
    root ??= existsSync(join(path, 'resources')) ? join(path, 'resources') : path;
  }

  if (cfgFile && !existsSync(cfgFile)) throw new UsageError(`"${cfgFile}" does not exist`);
  if (cfgFile && statSync(cfgFile).isDirectory()) {
    throw new UsageError(`cfg file "${cfgFile}" is a folder, not a file`);
  }
  if (!existsSync(root)) throw new UsageError(`resources folder "${root}" does not exist`);
  if (!statSync(root).isDirectory()) throw new UsageError(`resources folder "${root}" is a file, not a folder`);

  const scan = scanResources(root);
  if (scan.resources.length === 0) throw new UsageError(`no FiveM resource found in "${root}"`);

  const issues = scan.resources.flatMap(lintManifest);
  issues.push(...lintReferences(scan.resources));
  for (const folder of scan.ignored) {
    issues.push({
      severity: 'info',
      rule: 'not-a-resource',
      message: 'folder has no fxmanifest.lua: FiveM ignores it',
      file: folder,
    });
  }
  if (cfgFile) issues.push(...lintCfg(readCfg(cfgFile, dirname(cfgFile)), scan, cfgFile));

  return { mode: cfgFile ? 'server' : 'resources', resourceCount: scan.resources.length, issues };
}
