import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { splitLine } from '../src/cfg.js';
import { lint, UsageError } from '../src/lint.js';
import { parseManifest } from '../src/manifest.js';
import { loadResource } from '../src/resources.js';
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

// 'junction' needs no special rights on Windows and is ignored elsewhere.
const link = (root, target, path) => symlinkSync(join(root, target), join(root, path), 'junction');

test('files behind a linked folder inside a resource are found', (t) => {
  const root = tree(t, {
    'demo/fxmanifest.lua': `${HEAD}client_script 'shared/util.lua'\nshared_script 'shared/*.lua'`,
    'common/util.lua': '',
  });
  link(root, 'common', 'demo/shared');
  assert.deepEqual(lint(join(root, 'demo')).issues, []);
});

test('linked folders that loop back are not followed', (t) => {
  const root = tree(t, { 'demo/fxmanifest.lua': HEAD, 'demo/a/one.lua': '', 'demo/b/two.lua': '' });
  link(root, 'demo', 'demo/a/up'); // to the resource itself
  link(root, '.', 'demo/a/out'); // to a folder that holds the resource
  link(root, 'demo/b', 'demo/a/to-b'); // two folders pointing at each other
  link(root, 'demo/a', 'demo/b/to-a');
  link(root, 'demo/self', 'demo/self'); // to itself
  assert.deepEqual(loadResource(join(root, 'demo')).files.filter((path) => path !== 'self').sort(), [
    'a/one.lua', 'a/to-b/two.lua', 'b/to-a/one.lua', 'b/two.lua', 'fxmanifest.lua',
  ]);
});

test('a folder as --cfg or a file as --resources is a usage error', (t) => {
  const root = tree(t, { 'demo/fxmanifest.lua': HEAD, 'server.cfg': CFG });
  for (const args of [['--cfg', 'demo'], ['--resources', 'server.cfg']]) {
    const result = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 2, `${args.join(' ')}: ${result.stderr}`);
    assert.match(result.stderr, /^fxlint: .+ is a (folder|file), not a (file|folder)\r?\nRun "fxlint --help"/);
  }
});

test('--cfg alone checks the resources folder beside that file', (t) => {
  const root = tree(t, {
    'server/server.cfg': `${CFG}\nensure demo`,
    'server/resources/demo/fxmanifest.lua': HEAD,
    'elsewhere/other/fxmanifest.lua': '',
  });
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args, '--json'], { cwd: join(root, 'elsewhere'), encoding: 'utf8' });
  const alone = run('--cfg', '../server/server.cfg');
  assert.equal(alone.status, 0, alone.stderr + alone.stdout);
  assert.equal(JSON.parse(alone.stdout).resourceCount, 1);
  // A path given explicitly still decides which resources are checked.
  const withPath = run('.', '--cfg', '../server/server.cfg');
  assert.deepEqual(JSON.parse(withPath.stdout).issues.map((issue) => issue.rule).sort(), ['fx-version', 'game', 'unknown-resource']);
});

test('computed manifest entries are not reported as missing', (t) => {
  const root = tree(t, {
    'demo/fxmanifest.lua': [
      "fx_version 'cerulean'",
      "game(isRdr and 'rdr3' or 'gta5')",
      "local dir = 'client/'",
      "client_script 'client/' .. 'main.lua'",
      "client_script(dir .. 'main.lua')",
      "server_script(('%s.lua'):format('server'))",
      "shared_scripts { dir .. 'a.lua', 'b' .. '.lua', paths['c'], name('d'), debug and 'e.lua' or 'f.lua', 'real.lua' }",
      "ui_page 'web/index.html'",
      "files { 'web/' .. 'index.html' }",
    ].join('\n'),
    'demo/web/index.html': '',
  });
  assert.deepEqual(lint(join(root, 'demo')).issues.map((issue) => issue.message), ['"real.lua" does not exist']);
});

test('strings with a missing comma between them are still checked', () => {
  const values = parseManifest("files { 'a'\n 'b', ('c'); { 'd' } }").map((entry) => entry.value);
  assert.deepEqual(values, ['a', 'b', 'c', 'd']);
});

test('placeholder licence keys are reported', (t) => {
  for (const key of ['', 'changeme', 'CHANGE_ME', 'change-me', 'REPLACE_ME', 'YOUR_KEY', 'xxxxxxxx']) {
    const root = tree(t, {
      'server.cfg': CFG.replace('cfxk_abc123', key),
      'resources/demo/fxmanifest.lua': HEAD,
    });
    assert.deepEqual(rules(lint(root)), ['license-key'], `key "${key}"`);
  }
});

test('unknown game values are reported', (t) => {
  const root = tree(t, {
    'good/fxmanifest.lua': "fx_version 'cerulean'\ngames { 'gta5', 'rdr3', 'common' }",
    'bad/fxmanifest.lua': "fx_version 'cerulean'\ngames { 'gta5', 'gta6' }",
  });
  assert.deepEqual(lint(join(root, 'good')).issues, []);
  assert.deepEqual(lint(join(root, 'bad')).issues.map(({ rule, message, line }) => ({ rule, message, line })), [
    { rule: 'game', message: 'unknown game "gta6" (use gta5, rdr3 or common)', line: 2 },
  ]);
});

test('engines asks for a Node version that has util.parseArgs (18.3)', () => {
  const { engines } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const [major, minor = 0] = engines.node.replace(/^>=\s*/, '').split('.').map(Number);
  assert.ok(major > 18 || (major === 18 && minor >= 3), `engines.node is "${engines.node}"`);
});

test('a [category] link that loops back to the resources folder is walked once', (t) => {
  const root = tree(t, { 'server.cfg': `${CFG}\nensure demo`, 'resources/demo/fxmanifest.lua': HEAD });
  symlinkSync(join(root, 'resources'), join(root, 'resources', '[loop]'), 'junction');
  assert.deepEqual(rules(lint(root)), []);
});
