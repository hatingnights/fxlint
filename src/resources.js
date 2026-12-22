import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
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

/** Every file of a resource, as forward-slash relative paths. */
function listFiles(root, prefix = '') {
  return readdirSync(join(root, prefix), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.git') return [];
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    return entry.isDirectory() ? listFiles(root, rel) : [rel];
  });
}

export function loadResource(dir, categories = []) {
  const path = resolve(dir);
  const manifestFile = existsSync(join(path, 'fxmanifest.lua')) ? 'fxmanifest.lua' : '__resource.lua';
  const entries = parseManifest(readFileSync(join(path, manifestFile), 'utf8'));
  return {
    name: basename(path),
    path,
    categories,
    manifestFile,
    entries,
    files: listFiles(path),
    values: (key) => entries.filter((entry) => entry.key === key),
  };
}

/** Walks a resources folder the way FiveM does: only [category] folders are recursed into. */
export function scanResources(root) {
  const resources = [];
  const ignored = [];
  const categories = new Set();
  const walk = (dir, chain) => {
    for (const name of directories(dir)) {
      const path = join(dir, name);
      if (isCategory(name)) {
        categories.add(name);
        walk(path, [...chain, name]);
      } else if (isResource(path)) {
        resources.push(loadResource(path, chain));
      } else {
        ignored.push(path);
      }
    }
  };
  walk(resolve(root), []);
  return { resources, ignored, categories };
}
