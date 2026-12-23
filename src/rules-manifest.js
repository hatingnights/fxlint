import { join } from 'node:path';

const FX_VERSIONS = ['adamant', 'bodacious', 'cerulean'];
const GAMES = ['gta5', 'rdr3', 'common']; // docs.fivem.net, resource manifest
const SCRIPT_KEYS = ['client_scripts', 'server_scripts', 'shared_scripts'];
const SERVER_ONLY = /(^|\/)(server\/[^/]*|server\.(lua|js)|sv_[^/]*\.(lua|js))$/i;

export function globToRegExp(glob) {
  const source = glob.replace(/\*\*\/|\*\*|\*|\?|[.+^${}()|[\]\\]/g, (token) => {
    if (token === '**/') return '(?:.*/)?';
    if (token === '**') return '.*';
    if (token === '*') return '[^/]*';
    if (token === '?') return '[^/]';
    return `\\${token}`;
  });
  return new RegExp(`^${source}$`);
}

export const normalize = (value) => value.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '');

/** Splits "@other/path" into its parts; null for a local path. */
export function externalInclude(value) {
  const match = /^@([^/]+)\/(.+)$/.exec(value);
  return match ? { resource: match[1], path: match[2] } : null;
}

/** Checks that only need the resource itself. */
export function lintManifest(resource) {
  const issues = [];
  const file = join(resource.path, resource.manifestFile);
  const report = (severity, rule, message, line) =>
    issues.push({ severity, rule, message, file, line, resource: resource.name });

  if (resource.manifestFile === '__resource.lua') {
    report('warning', 'legacy-manifest', '__resource.lua is obsolete, rename it to fxmanifest.lua');
  } else {
    const version = resource.values('fx_version')[0];
    if (!version) {
      if (!resource.computed.has('fx_version')) report('error', 'fx-version', 'fx_version is missing');
    } else if (!FX_VERSIONS.includes(version.value)) {
      report('error', 'fx-version', `unknown fx_version "${version.value}" (use cerulean)`, version.line);
    }
    const games = resource.values('games');
    if (games.length === 0 && !resource.computed.has('games')) {
      report('error', 'game', "game is missing (game 'gta5')");
    }
    for (const { value, line } of games) {
      if (!GAMES.includes(value)) report('error', 'game', `unknown game "${value}" (use gta5, rdr3 or common)`, line);
    }
  }

  const lua54 = resource.values('lua54')[0];
  if (lua54) report('info', 'lua54', 'lua54 is deprecated: Lua 5.4 is always used', lua54.line);

  const exact = new Set(resource.files);
  const lower = new Map(resource.files.map((path) => [path.toLowerCase(), path]));
  const matches = (pattern) => {
    const regexp = globToRegExp(pattern);
    return resource.files.filter((path) => regexp.test(path));
  };

  const published = new Set(); // everything a player downloads
  for (const key of [...SCRIPT_KEYS, 'files']) {
    for (const entry of resource.values(key)) {
      if (entry.value.startsWith('@')) continue;
      const pattern = normalize(entry.value);
      let found;
      if (/[*?]/.test(pattern)) {
        found = matches(pattern);
        if (found.length === 0) {
          report('warning', 'empty-glob', `"${entry.value}" matches no file`, entry.line);
        }
      } else if (exact.has(pattern)) {
        found = [pattern];
      } else if (lower.has(pattern.toLowerCase())) {
        found = [lower.get(pattern.toLowerCase())];
        report('warning', 'file-case', `"${entry.value}" differs in case from "${found[0]}": fails on Linux`, entry.line);
      } else {
        found = [];
        report('error', 'missing-file', `"${entry.value}" does not exist`, entry.line);
      }
      if (key !== 'server_scripts') {
        for (const path of found) published.add(path);
      }
    }
  }

  for (const path of published) {
    if (SERVER_ONLY.test(path)) {
      report('warning', 'server-file-sent', `"${path}" looks server-only but players download it`);
    }
  }

  const page = resource.values('ui_page')[0];
  if (page && !/^(https?|nui):\/\//i.test(page.value)) {
    const target = normalize(page.value);
    const listed = resource.values('files').some((entry) => globToRegExp(normalize(entry.value)).test(target));
    if (!exact.has(target)) report('error', 'ui-page', `ui_page "${page.value}" does not exist`, page.line);
    else if (!listed && !resource.computed.has('files')) report('error', 'ui-page', `ui_page "${page.value}" is not listed in files`, page.line);
  }

  return issues;
}
