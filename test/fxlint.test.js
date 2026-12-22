import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { splitLine } from '../src/cfg.js';
import { lint, UsageError } from '../src/lint.js';
import { parseManifest } from '../src/manifest.js';
import { globToRegExp } from '../src/rules-manifest.js';

const CLI = fileURLToPath(new URL('../bin/fxlint.js', import.meta.url));
const HEAD = "fx_version 'cerulean'\ngame 'gta5'\n";
const CFG = [
  'endpoint_add_tcp "0.0.0.0:30120"',
  'endpoint_add_udp "0.0.0.0:30120"',
  'sv_maxclients 48',
  'sv_licenseKey "cfxk_abc123"',
].join('\n');

function tree(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'fxlint-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const rules = (result) => result.issues.map((issue) => issue.rule).sort();

test('parses every manifest syntax and skips comments', () => {
  const entries = parseManifest(`
    -- client_script 'no.lua'
    --[[ server_script 'no.lua' ]]
    fx_version "cerulean"
    client_scripts { '@ox_lib/init.lua', [[client/*.lua]] }
    server_script('server.lua')
    data_file 'DLC_ITYP_REQUEST' 'stream/a.ytyp'
    dependencies({ '/onesync', 'oxmysql' })
  `);
  const values = (key) => entries.filter((e) => e.key === key).map((e) => e.value);
  assert.deepEqual(values('client_scripts'), ['@ox_lib/init.lua', 'client/*.lua']);
  assert.deepEqual(values('server_scripts'), ['server.lua']);
  assert.deepEqual(values('data_file'), ['DLC_ITYP_REQUEST', 'stream/a.ytyp']);
  assert.deepEqual(values('dependencies'), ['/onesync', 'oxmysql']);
  assert.equal(entries.find((e) => e.value === 'server.lua').line, 6);
});

test('splits cfg lines like the server does', () => {
  assert.deepEqual(splitLine('set a "x // y # z" # comment'), [['set', 'a', 'x // y # z']]);
  assert.deepEqual(splitLine('ensure a; ensure b // c'), [['ensure', 'a'], ['ensure', 'b']]);
  assert.deepEqual(splitLine('   # only comment'), []);
});

test('globs', () => {
  assert.ok(globToRegExp('client/*.lua').test('client/a.lua'));
  assert.ok(!globToRegExp('client/*.lua').test('client/x/a.lua'));
  assert.ok(globToRegExp('**/*.lua').test('a.lua'));
  assert.ok(globToRegExp('web/**/*.js').test('web/a/b/c.js'));
});

test('a correct server has no issues', (t) => {
  const root = tree(t, {
    'server.cfg': `${CFG}\nexec secrets.cfg\nensure ox_lib\nensure [local]`,
    'secrets.cfg': 'set mysql_connection_string "mysql://u:p@localhost/db"',
    'resources/ox_lib/fxmanifest.lua': `${HEAD}shared_script 'init.lua'`,
    'resources/ox_lib/init.lua': '',
    'resources/[local]/demo/fxmanifest.lua': `${HEAD}shared_script '@ox_lib/init.lua'\nclient_script 'client/*.lua'`,
    'resources/[local]/demo/client/main.lua': '',
  });
  const result = lint(root);
  assert.equal(result.resourceCount, 2);
  assert.deepEqual(result.issues, []);
});

test('manifest problems are reported', (t) => {
  const root = tree(t, {
    'demo/fxmanifest.lua': [
      "fx_version 'wrong'",
      "lua54 'yes'",
      "client_scripts { 'missing.lua', 'none/*.lua', 'Client.lua' }",
      "shared_script 'config/server.lua'",
      "ui_page 'web/index.html'",
    ].join('\n'),
    'demo/client.lua': '',
    'demo/config/server.lua': '',
    'demo/web/index.html': '',
  });
  assert.deepEqual(rules(lint(join(root, 'demo'))), [
    'empty-glob', 'file-case', 'fx-version', 'game', 'lua54', 'missing-file', 'server-file-sent', 'ui-page',
  ]);
});

test('server.cfg and reference problems are reported without leaking secrets', (t) => {
  const root = tree(t, {
    'server.cfg': [
      'setr mysql_connection_string "TOPSECRET"',
      'sv_licenseKey changeme',
      'rcon_password short',
      'exec nope.cfg',
      'ensure user',
      'ensure lib',
      'ensure ghost',
      'ensure lib',
    ].join('\n'),
    'resources/lib/fxmanifest.lua': `${HEAD}shared_script 'init.lua'`,
    'resources/lib/init.lua': '',
    'resources/user/fxmanifest.lua': `${HEAD}shared_scripts { '@lib/init.lua', '@lib/no.lua', '@gone/a.lua' }\ndependency 'nothere'`,
  });
  const result = lint(root);
  assert.deepEqual(rules(result), [
    'duplicate-ensure', 'endpoint', 'endpoint', 'exec-missing', 'license-key', 'load-order', 'load-order',
    'max-clients', 'missing-dependency', 'missing-include', 'missing-include', 'public-secret', 'unknown-resource',
    'weak-rcon',
  ]);
  assert.doesNotMatch(JSON.stringify(result), /TOPSECRET/);
});

test('declared dependencies and provide are honoured', (t) => {
  const root = tree(t, {
    'server.cfg': `${CFG}\nensure user\n`,
    'resources/newlib/fxmanifest.lua': `${HEAD}provide 'oldlib'\nshared_script 'init.lua'`,
    'resources/newlib/init.lua': '',
    'resources/user/fxmanifest.lua': `${HEAD}shared_script '@oldlib/init.lua'\ndependencies { '/onesync', 'oldlib' }`,
  });
  assert.deepEqual(lint(root).issues, []);
});

test('exit codes', (t) => {
  const root = tree(t, { 'demo/fxmanifest.lua': HEAD, 'bad/fxmanifest.lua': '', 'empty/.keep': '' });
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  assert.equal(run(join(root, 'demo')).status, 0);
  assert.equal(run(join(root, 'bad')).status, 1);
  assert.equal(run(join(root, 'nope')).status, 2);
  assert.equal(run('--wat').status, 2);
  assert.equal(JSON.parse(run(join(root, 'bad'), '--json').stdout).issues.length, 2);
  assert.throws(() => lint(join(root, 'empty')), UsageError);
});

test('resources shipped with the server artifact are not reported', (t) => {
  const root = tree(t, {
    'server.cfg': `${CFG}\nensure chat\nensure monitor`,
    'resources/demo/fxmanifest.lua': HEAD,
  });
  assert.deepEqual(lint(root).issues, []);
});
