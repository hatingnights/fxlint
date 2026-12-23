// Checks that need the whole server: references between resources and server.cfg.
import { join } from 'node:path';
import { externalInclude, globToRegExp, normalize } from './rules-manifest.js';

const BUILT_IN = new Set(['chat', 'monitor', 'webpack', 'yarn']); // shipped with the server artifact
const SECRET_NAME = /(connection_string|password|passwd|token|secret|webhook|api_?key|license_?key)/i;
const START = new Set(['ensure', 'start', 'restart']);

/** name -> resource, including the names declared with "provide". */
export function indexResources(resources) {
  const index = new Map(resources.map((resource) => [resource.name, resource]));
  for (const resource of resources) {
    for (const { value } of resource.values('provide')) {
      if (!index.has(value)) index.set(value, resource);
    }
  }
  return index;
}

const dependenciesOf = (resource) =>
  resource.values('dependencies').filter((entry) => !entry.value.startsWith('/'));

const includesOf = (resource) =>
  ['client_scripts', 'server_scripts', 'shared_scripts', 'files']
    .flatMap((key) => resource.values(key))
    .map((entry) => ({ ...externalInclude(entry.value), line: entry.line, value: entry.value }))
    .filter((include) => include.resource);

export function lintReferences(resources) {
  const issues = [];
  const index = indexResources(resources);
  const names = new Set();

  for (const resource of resources) {
    const file = join(resource.path, resource.manifestFile);
    const report = (severity, rule, message, line) =>
      issues.push({ severity, rule, message, file, line, resource: resource.name });

    if (names.has(resource.name)) report('error', 'duplicate-resource', `two resources are called "${resource.name}"`);
    names.add(resource.name);

    for (const { value, line } of dependenciesOf(resource)) {
      if (!index.has(value) && !BUILT_IN.has(value)) {
        report('error', 'missing-dependency', `dependency "${value}" is not installed`, line);
      }
    }
    for (const include of includesOf(resource)) {
      const target = index.get(include.resource);
      if (!target) {
        if (!BUILT_IN.has(include.resource)) {
          report('error', 'missing-include', `"${include.value}": resource "${include.resource}" is not installed`, include.line);
        }
      } else {
        const regexp = globToRegExp(normalize(include.path));
        if (!target.files.some((path) => regexp.test(path))) {
          report('error', 'missing-include', `"${include.value}" does not exist`, include.line);
        }
      }
    }
  }
  return issues;
}

export function lintCfg({ commands, missing }, { resources, categories }, entryFile) {
  const issues = [];
  const report = (severity, rule, message, at = { file: entryFile }) =>
    issues.push({ severity, rule, message, file: at.file, line: at.line });

  for (const item of missing) report('warning', 'exec-missing', `exec "${item.target}": file not found`, item);

  const index = indexResources(resources);
  const started = new Set();
  const requested = new Set();

  const start = (name, at) => {
    const resource = index.get(name);
    if (!resource) {
      if (!BUILT_IN.has(name)) report('error', 'unknown-resource', `"${name}" is not in the resources folder`, at);
      return;
    }
    if (started.has(resource)) return;
    started.add(resource); // added first so dependency cycles end here
    for (const { value } of dependenciesOf(resource)) {
      if (index.has(value)) start(value, at);
    }
    for (const include of includesOf(resource)) {
      const target = index.get(include.resource);
      if (target && target !== resource && !started.has(target)) {
        report(
          'error',
          'load-order',
          `"${resource.name}" uses "${include.value}" but "${include.resource}" is not started before it`,
          at,
        );
      }
    }
  };

  const convars = new Map();
  for (const command of commands) {
    const { name, args } = command;
    if (START.has(name) && args[0]) {
      const target = args[0];
      if (requested.has(target) && name !== 'restart') {
        report('warning', 'duplicate-ensure', `"${target}" is started more than once`, command);
      }
      requested.add(target);
      if (target.startsWith('[')) {
        if (!categories.has(target)) {
          report('error', 'unknown-resource', `category "${target}" does not exist`, command);
        }
        for (const resource of resources.filter((item) => item.categories.includes(target))) {
          start(resource.name, command);
        }
      } else {
        start(target, command);
      }
    } else if (['set', 'sets', 'setr'].includes(name) && args.length >= 2) {
      const key = args[0].toLowerCase();
      convars.set(key, { value: args[1], ...command });
      // Never print the value: the report may be pasted somewhere public.
      if (name !== 'set' && SECRET_NAME.test(key)) {
        report('error', 'public-secret', `"${args[0]}" is a secret but "${name}" shares it with players; use "set"`, command);
      }
    } else if (args.length >= 1) {
      convars.set(name, { value: args[0], ...command });
    }
  }

  const license = convars.get('sv_licensekey');
  if (!license) report('error', 'license-key', 'sv_licenseKey is missing');
  else if (/^$|change[-_ ]?me|replace[-_ ]?me|your|x{6,}/i.test(license.value)) {
    report('error', 'license-key', 'sv_licenseKey is still a placeholder', license);
  }

  for (const endpoint of ['endpoint_add_tcp', 'endpoint_add_udp']) {
    if (!convars.has(endpoint)) report('warning', 'endpoint', `${endpoint} is missing`);
  }

  const slots = convars.get('sv_maxclients');
  if (!slots) report('warning', 'max-clients', 'sv_maxclients is missing');
  else if (Number(slots.value) > 32 && /^(off|false|0)$/i.test(convars.get('onesync')?.value ?? '')) {
    report('error', 'max-clients', 'more than 32 slots require onesync', slots);
  }

  const rcon = convars.get('rcon_password');
  if (rcon && rcon.value !== '' && rcon.value.length < 12) {
    report('warning', 'weak-rcon', 'rcon_password is shorter than 12 characters', rcon);
  }

  return issues;
}
