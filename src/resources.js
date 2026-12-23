import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseManifest } from './manifest.js';

export const isResource = (dir) =>
  existsSync(join(dir, 'fxmanifest.lua')) || existsSync(join(dir, '__resource.lua'));

const isCategory = (name) => name.startsWith('[') && name.endsWith(']');

const directories = (dir) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.'))
    .filter(
      (entry) =>
        entry.isDirectory() ||
        (entry.isSymbolicLink() && statSync(join(dir, entry.name), { throwIfNoEntry: false })?.isDirectory()),
    )
    .map((entry) => entry.name)
    .sort();

const contains = (parent, child) => {
  const path = relative(parent, child);
  return !isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`);
};

const isLinkedDirectory = (path) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false; // broken link, or one that points to itself
  }
};

/**
 * Every file of a resource, as forward-slash relative paths. Linked folders are followed.
 * "chain" holds the real path of each folder currently being walked.
 */
function listFiles(root, prefix = '', chain = [realpathSync.native(root)]) {
  return readdirSync(join(root, prefix), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.git') return [];
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const linked = entry.isSymbolicLink() && isLinkedDirectory(join(root, rel));
    if (!linked && !entry.isDirectory()) return [rel];
    const real = linked ? realpathSync.native(join(root, rel)) : join(chain.at(-1), entry.name);
    // Following a link to a folder that holds one already being walked would never end.
    if (linked && chain.some((dir) => contains(real, dir))) return [];
    return listFiles(root, rel, [...chain, real]);
  });
}

export function loadResource(dir, categories = []) {
  const path = resolve(dir);
  const manifestFile = existsSync(join(path, 'fxmanifest.lua')) ? 'fxmanifest.lua' : '__resource.lua';
  const parsed = parseManifest(readFileSync(join(path, manifestFile), 'utf8'));
  const entries = parsed.filter((entry) => !entry.computed);
  return {
    name: basename(path),
    path,
    categories,
    manifestFile,
    entries,
    // Directives that have a value only known when the server runs.
    computed: new Set(parsed.filter((entry) => entry.computed).map((entry) => entry.key)),
    files: listFiles(path),
    values: (key) => entries.filter((entry) => entry.key === key),
  };
}

/** Walks a resources folder the way FiveM does: only [category] folders are recursed into. */
export function scanResources(root) {
  const resources = [];
  const ignored = [];
  const categories = new Set();
  const walk = (dir, chain, walking) => {
    for (const name of directories(dir)) {
      const path = join(dir, name);
      if (isCategory(name)) {
        const real = realpathSync.native(path);
        // A linked category that holds a folder already being walked would never end.
        if (walking.some((parent) => contains(real, parent))) continue;
        categories.add(name);
        walk(path, [...chain, name], [...walking, real]);
      } else if (isResource(path)) {
        resources.push(loadResource(path, chain));
      } else {
        ignored.push(path);
      }
    }
  };
  walk(resolve(root), [], [realpathSync.native(resolve(root))]);
  return { resources, ignored, categories };
}
