[← README](../README.md)

# Reference

- [Command line](#command-line)
- [What gets checked](#what-gets-checked)
- [Output](#output)
- [Exit codes](#exit-codes)
- [JSON output](#json-output)
- [How files are read](#how-files-are-read)
- [Rules](#rules)
- [Use in CI](#use-in-ci)

<br />

## Command line

```bash
fxlint [path] [options]
```

`path` is optional and defaults to the current folder. Only one path is accepted.

| Option | Value | Description |
|---|---|---|
| `-c`, `--cfg` | file | The `server.cfg` to check. Any file name works. Given alone, the `resources` folder beside it is checked |
| `-r`, `--resources` | folder | The resources folder to scan |
| `-q`, `--quiet` | | Show errors only. The summary line still counts everything |
| `--strict` | | Exit with `1` on warnings too |
| `--json` | | Print [JSON](#json-output) instead of text |
| `-h`, `--help` | | Show the help and exit |
| `-v`, `--version` | | Show the version and exit |

`--help`:

```text
Usage: fxlint [path] [options]

path can be a server folder, a server.cfg, a resources folder or one resource.

Options:
  -c, --cfg <file>        server.cfg to check
  -r, --resources <dir>   resources folder
  -q, --quiet             show errors only
      --strict            exit with 1 on warnings too
      --json              machine readable output
  -h, --help              show this help
  -v, --version           show the version

Exit code: 0 ok, 1 problems found, 2 wrong usage.
```

If you have not installed the package, `node path/to/fxlint/bin/fxlint.js` takes the same arguments.

<br />

## What gets checked

What `path` points to decides which rules run.

| `path` is | `server.cfg` used | Resources folder used | Rules that run |
|---|---|---|---|
| A file | that file | `resources` next to it | all |
| A resource folder (has `fxmanifest.lua` or `__resource.lua`) | none | none | [manifest](#manifest-rules) only |
| Any other folder | `server.cfg` inside it, if present | `resources` inside it if present, otherwise the folder itself | manifest and [resource](#resource-rules); [server.cfg](#servercfg-rules) rules if a cfg was found |

`--cfg` and `--resources` replace the matching column. Also:

- With either option, `path` is never treated as a single resource.
- `--cfg` on its own, with no `path` and no `--resources`, is the same as passing that file as `path`: the `resources` folder next to it is checked. A cfg kept somewhere else needs a `path` or `--resources`.

```bash
fxlint                                        # current folder
fxlint path/to/server-data                    # server.cfg + resources
fxlint path/to/server-data/server.cfg         # that cfg + the resources folder beside it
fxlint path/to/resources                      # every resource, no cfg rules
fxlint path/to/resources/my_script            # one resource, manifest rules only
fxlint --cfg path/to/server-data/dev.cfg      # that cfg + the resources folder beside it
fxlint --cfg dev.cfg --resources path/to/resources
```

A resource that is linted alone is not checked for dependencies or `@resource/file` includes, because fxlint does not look at its neighbours.

### How the resources folder is scanned

- Only folders whose name is in square brackets (`[core]`, `[local]`) are searched further, at any depth.
- Every other folder is a resource if it holds `fxmanifest.lua` or `__resource.lua`. Its name is the folder name. Otherwise it is reported as [not-a-resource](#not-a-resource).
- Folders starting with a dot are skipped. Loose files are ignored.
- Inside a resource, linked folders (junctions, symbolic links) are followed. A link to a folder that contains one already being read is not, so loops end.
- If no resource is found at all, fxlint stops with exit code `2`.

<br />

## Output

One line per problem, then a blank line and a summary:

```text
error   resources\shop\fxmanifest.lua:14  "client/hud.lua" does not exist  [missing-file]
```

| Part | Meaning |
|---|---|
| `error`, `warning`, `info` | Severity |
| `resources\shop\fxmanifest.lua` | File or folder, relative to the current folder. Separators follow your operating system |
| `:14` | Line number. Left out when the problem has no single line |
| `"client/hud.lua" does not exist` | Message |
| `[missing-file]` | Rule name |

Problems are sorted by severity, then file, then line. In the summary, `info` problems are counted as notes:

```text
2 resource(s): 8 error(s), 7 warning(s), 2 note(s)
```

<br />

## Exit codes

| Code | When |
|---|---|
| `0` | No errors (with `--strict`: no errors and no warnings). Notes never change the code |
| `1` | At least one error, or a warning with `--strict` |
| `2` | Wrong usage: unknown option, more than one path, a path that does not exist, a folder given to `--cfg`, a file given to `--resources`, or no resource found. The message goes to standard error |

A file or folder that fxlint cannot read ends with a Node.js stack trace and code `1`. See [troubleshooting](troubleshooting.md#fxlint-crashes-with-a-stack-trace).

<br />

## JSON output

`--json` prints one object. Usage errors are still printed as plain text.

| Field | Type | Meaning |
|---|---|---|
| `resourceCount` | number | Resources found |
| `issues` | array | Problems, in the same order as the text output. With `--quiet`, errors only |
| `issues[].severity` | string | `error`, `warning` or `info` |
| `issues[].rule` | string | Rule name |
| `issues[].message` | string | Same text as the normal output |
| `issues[].file` | string | **Absolute** path of the file or folder |
| `issues[].line` | number | Missing when there is no single line |
| `issues[].resource` | string | Resource name. Only on manifest and resource rules, except `not-a-resource` |

Real output from the [example server](../examples/broken-server), trimmed to 4 of its 17 issues, with the folder replaced by an example path:

```json
{
  "resourceCount": 2,
  "issues": [
    {
      "severity": "error",
      "rule": "missing-file",
      "message": "\"client/hud.lua\" does not exist",
      "file": "C:\\FXServer\\server-data\\resources\\shop\\fxmanifest.lua",
      "line": 14,
      "resource": "shop"
    },
    {
      "severity": "error",
      "rule": "license-key",
      "message": "sv_licenseKey is still a placeholder",
      "file": "C:\\FXServer\\server-data\\server.cfg",
      "line": 6
    },
    {
      "severity": "warning",
      "rule": "server-file-sent",
      "message": "\"config/sv_config.lua\" looks server-only but players download it",
      "file": "C:\\FXServer\\server-data\\resources\\shop\\fxmanifest.lua",
      "resource": "shop"
    },
    {
      "severity": "info",
      "rule": "not-a-resource",
      "message": "folder has no fxmanifest.lua: FiveM ignores it",
      "file": "C:\\FXServer\\server-data\\resources\\old_backup"
    }
  ]
}
```

Reading it in PowerShell:

```powershell
$report = fxlint --json | ConvertFrom-Json
$report.issues | Group-Object severity | Format-Table Name, Count
```

Absolute paths usually contain your user name. Check the output before you paste it somewhere public.

<br />

## How files are read

### fxmanifest.lua

fxlint reads the text of the manifest. It never runs it.

| Read | Used for |
|---|---|
| `fx_version`, `game` / `games`, `lua54` | Manifest header rules |
| `client_script(s)`, `server_script(s)`, `shared_script(s)`, `file(s)` | File and include rules |
| `ui_page` | [ui-page](#ui-page) |
| `dependency` / `dependencies` | [missing-dependency](#missing-dependency), [load-order](#load-order) |
| `provide` | Other names a resource answers to |

- `directive 'a'`, `directive { 'a', 'b' }`, `directive('a')`, `directive({ 'a' })` and `[[long strings]]` all work. Comments are skipped.
- Every literal string counts, also inside an `if` block: conditions are not evaluated.
- Only plain strings are checked. A value built when the server runs (concatenation such as `'client/' .. name`, a variable, a function call, `a and 'x' or 'y'`) is skipped, so it is never reported as missing.
- `data_file`, `loadscreen`, `escrow_ignore` and other directives are not checked.
- In paths, `\` is treated as `/`, and a leading `./` or `/` is removed.

Patterns:

| Pattern | Matches |
|---|---|
| `*` | Any characters except `/` |
| `?` | One character except `/` |
| `**/` | Any number of folders, including none |
| `**` | Anything |

`{a,b}` and `[abc]` are taken literally. Matching is case sensitive.

### server.cfg

- Several commands can share a line, separated by `;`. `#` and `//` start a comment outside quotes. Double quotes group words.
- Command and convar names are not case sensitive. Resource names are.
- `ensure`, `start` and `restart` start a resource or a `[category]`. `stop` is ignored.
- `set`, `sets` and `setr` set a convar. Any other `name value` line is read as setting `name`, which is how `sv_licenseKey` and `rcon_password` are found. The last value wins.
- `exec file` is followed, relative to the folder of the first cfg. `exec @resource/file.cfg` is skipped.
- Arguments you pass to the server on the command line (`+set …`) or set in txAdmin are not visible to fxlint.

<br />

## Rules

| Rule | Level | Group |
|---|---|---|
| [fx-version](#fx-version) | error | manifest |
| [game](#game) | error | manifest |
| [legacy-manifest](#legacy-manifest) | warning | manifest |
| [lua54](#lua54) | info | manifest |
| [missing-file](#missing-file) | error | manifest |
| [empty-glob](#empty-glob) | warning | manifest |
| [file-case](#file-case) | warning | manifest |
| [server-file-sent](#server-file-sent) | warning | manifest |
| [ui-page](#ui-page) | error | manifest |
| [missing-dependency](#missing-dependency) | error | resource |
| [missing-include](#missing-include) | error | resource |
| [duplicate-resource](#duplicate-resource) | error | resource |
| [not-a-resource](#not-a-resource) | info | resource |
| [unknown-resource](#unknown-resource) | error | server.cfg |
| [load-order](#load-order) | error | server.cfg |
| [duplicate-ensure](#duplicate-ensure) | warning | server.cfg |
| [exec-missing](#exec-missing) | warning | server.cfg |
| [public-secret](#public-secret) | error | server.cfg |
| [license-key](#license-key) | error | server.cfg |
| [endpoint](#endpoint) | warning | server.cfg |
| [max-clients](#max-clients) | error, warning | server.cfg |
| [weak-rcon](#weak-rcon) | warning | server.cfg |

The manifest examples show only the lines that matter. Unless the rule is about them, assume `fx_version 'cerulean'` and `game 'gta5'` are there too. The `server.cfg` examples assume the rest of the file is correct.

<br />

## Manifest rules

These run on every resource, also when you lint one resource alone.

### fx-version

**error.** `fx_version` is absent, or its value is not `adamant`, `bodacious` or `cerulean`. Not checked for `__resource.lua`.

**Message:** `fx_version is missing` or `unknown fx_version "latest" (use cerulean)`

**Bad**

```lua
fx_version 'latest'
game 'gta5'
```

**Fix**

```lua
fx_version 'cerulean'
game 'gta5'
```

### game

**error.** Neither `game` nor `games` is present, or a value is not `gta5`, `rdr3` or `common`, the three listed in FiveM's [resource manifest reference](https://docs.fivem.net/docs/scripting-reference/resource-manifest/). Case matters. Not checked for `__resource.lua`.

**Message:** `game is missing (game 'gta5')` or `unknown game "gta6" (use gta5, rdr3 or common)`

**Bad**

```lua
fx_version 'cerulean'
client_script 'client.lua'
```

**Fix**

```lua
fx_version 'cerulean'
game 'gta5'
client_script 'client.lua'
```

### legacy-manifest

**warning.** The resource has `__resource.lua` and no `fxmanifest.lua`.

**Message:** `__resource.lua is obsolete, rename it to fxmanifest.lua`

**Bad** (file `__resource.lua`)

```lua
client_script 'client.lua'
```

**Fix** (file renamed to `fxmanifest.lua`, header added)

```lua
fx_version 'cerulean'
game 'gta5'
client_script 'client.lua'
```

### lua54

**info.** The manifest has a `lua54` line, whatever its value.

**Message:** `lua54 is deprecated: Lua 5.4 is always used`

**Bad**

```lua
fx_version 'cerulean'
game 'gta5'
lua54 'yes'
```

**Fix** (delete the line)

```lua
fx_version 'cerulean'
game 'gta5'
```

### missing-file

**error.** A path without `*` or `?` in `client_scripts`, `server_scripts`, `shared_scripts` or `files` does not exist in the resource. Paths starting with `@` belong to [missing-include](#missing-include). [Computed values](#fxmanifestlua) are skipped.

**Message:** `"client/hud.lua" does not exist`

**Bad** (there is no `client/hud.lua`)

```lua
client_script 'client/hud.lua'
```

**Fix** (create the file, correct the path, or remove the line)

```lua
client_script 'client/main.lua'
```

### empty-glob

**warning.** A path with `*` or `?` matches no file. Because matching is case sensitive, a folder written with the wrong case also ends up here.

**Message:** `"web/img/*.png" matches no file`

**Bad** (`web/img/` holds only `logo.webp`)

```lua
files { 'web/img/*.png' }
```

**Fix**

```lua
files { 'web/img/*.webp' }
```

### file-case

**warning.** A listed path exists only with different upper or lower case. Windows accepts it, a Linux server does not.

**Message:** `"client/Main.lua" differs in case from "client/main.lua": fails on Linux`

**Bad** (the file is `client/main.lua`)

```lua
client_script 'client/Main.lua'
```

**Fix**

```lua
client_script 'client/main.lua'
```

### server-file-sent

**warning.** A file that players download (matched by `client_scripts`, `shared_scripts` or `files`) has a server-only name. That means any of:

- a file directly inside a folder called `server` (`server/a.lua`, not `server/sub/a.lua`)
- a file called `server.lua` or `server.js`
- a `.lua` or `.js` file whose name starts with `sv_`

The check ignores case and looks at names only, never at contents. It has no line number.

**Message:** `"config/sv_config.lua" looks server-only but players download it`

**Bad**

```lua
shared_script 'config/sv_config.lua'
```

**Fix** (load it on the server only, or rename it if it really is meant for players)

```lua
server_script 'config/sv_config.lua'
```

### ui-page

**error.** `ui_page` points to a local file that does not exist, or that no `files` entry covers. Addresses starting with `http://`, `https://` or `nui://` are not checked. Only the first `ui_page` is read. While `files` holds a [computed value](#fxmanifestlua), a page is not reported as unlisted.

**Message:** `ui_page "web/index.html" is not listed in files` or `ui_page "web/index.html" does not exist`

**Bad** (both files exist)

```lua
ui_page 'web/index.html'
files { 'web/style.css' }
```

**Fix**

```lua
ui_page 'web/index.html'
files { 'web/index.html', 'web/style.css' }
```

<br />

## Resource rules

These need the whole resources folder.

### missing-dependency

**error.** A `dependency` names a resource that is not installed. Entries starting with `/` (`/onesync`, `/server:5848`) are requirements, not resources, and are skipped. A name declared with `provide` counts as installed, and so do `chat`, `monitor`, `webpack` and `yarn`.

**Message:** `dependency "my_database" is not installed`

**Bad** (there is no `my_database` resource)

```lua
dependency 'my_database'
```

**Fix** (install the resource so the folder looks like this, or remove the line if nothing needs it)

```text
resources/
  my_database/fxmanifest.lua
  shop/fxmanifest.lua
```

### missing-include

**error.** An `@resource/path` entry points to a resource that is not installed, or to a file that resource does not have. The comparison is case sensitive. `chat`, `monitor`, `webpack` and `yarn` are accepted when they are not in your folder.

**Message:** `"@mylib/helpers.lua" does not exist` or `"@otherlib/init.lua": resource "otherlib" is not installed`

**Bad** (`mylib` has `init.lua` but no `helpers.lua`)

```lua
shared_script '@mylib/helpers.lua'
```

**Fix**

```lua
shared_script '@mylib/init.lua'
```

### duplicate-resource

**error.** Two folders with the same name, usually in different categories.

**Message:** `two resources are called "shop"`

**Bad**

```text
resources/
  [core]/shop/fxmanifest.lua
  [local]/shop/fxmanifest.lua
```

**Fix** (delete or rename one)

```text
resources/
  [core]/shop/fxmanifest.lua
  [local]/shop_old/fxmanifest.lua
```

### not-a-resource

**info.** A folder in the resources folder has no manifest and is not a `[category]`.

**Message:** `folder has no fxmanifest.lua: FiveM ignores it`

**Bad**

```text
resources/
  old_backup/notes.txt
  shop/fxmanifest.lua
```

**Fix** (move it out of `resources`, or give it a manifest)

```text
resources/
  shop/fxmanifest.lua
```

<br />

## server.cfg rules

These run only when a cfg file is checked.

### unknown-resource

**error.** `ensure`, `start` or `restart` names a resource or category that is not in the resources folder. `chat`, `monitor`, `webpack` and `yarn` are accepted.

**Message:** `"garage" is not in the resources folder` or `category "[jobs]" does not exist`

**Bad**

```cfg
ensure garage
```

**Fix** (correct the name, install the resource, or remove the line)

```cfg
ensure shop
```

### load-order

**error.** A started resource uses `@other/file`, and `other` has not been started yet at that point. Declared dependencies are started first automatically, so they satisfy the rule.

Inside an `ensure [category]`, fxlint starts resources in the order it scans them (sorted by folder path). Declare a `dependency` when the order inside a category matters.

**Message:** `"shop" uses "@mylib/init.lua" but "mylib" is not started before it`

**Bad** (`shop` has `shared_script '@mylib/init.lua'`)

```cfg
ensure shop
ensure mylib
```

**Fix** (or add `dependency 'mylib'` to the manifest of `shop`)

```cfg
ensure mylib
ensure shop
```

### duplicate-ensure

**warning.** The same name is given to `ensure` or `start` again. `restart` is allowed to repeat. A category and one of its members are not counted as duplicates.

**Message:** `"shop" is started more than once`

**Bad**

```cfg
ensure shop
ensure shop
```

**Fix**

```cfg
ensure shop
```

### exec-missing

**warning.** The file named by `exec` cannot be found, relative to the folder of the first cfg. A common case is a secrets file that is not committed.

**Message:** `exec "secrets.cfg": file not found`

**Bad** (there is no `secrets.cfg`)

```cfg
exec secrets.cfg
```

**Fix** (create the file beside `server.cfg`; this is its content)

```cfg
set shop_webhook "CHANGE_ME"
```

### public-secret

**error.** `setr` or `sets` shares a convar whose name contains `connection_string`, `password`, `passwd`, `token`, `secret`, `webhook`, `apikey`, `api_key`, `licensekey` or `license_key` (any case). `setr` sends the value to clients and `sets` publishes it in the server information. The message shows the name, never the value.

**Message:** `"shop_webhook" is a secret but "setr" shares it with players; use "set"`

**Bad**

```cfg
setr shop_webhook "CHANGE_ME"
```

**Fix**

```cfg
set shop_webhook "CHANGE_ME"
```

### license-key

**error.** `sv_licenseKey` is not set, or it is empty or looks like a placeholder: it contains `changeme` or `replaceme` (also written with `_`, `-` or a space, as in `CHANGE_ME`), `your`, or six or more `x` in a row, in any case. The key itself is not validated.

**Message:** `sv_licenseKey is missing` or `sv_licenseKey is still a placeholder`

**Bad**

```cfg
sv_licenseKey changeme
```

**Fix** (your own key goes here)

```cfg
sv_licenseKey "EXAMPLE-NOT-A-REAL-TOKEN"
```

### endpoint

**warning.** `endpoint_add_tcp` or `endpoint_add_udp` is missing. Each one is reported separately.

**Message:** `endpoint_add_udp is missing`

**Bad**

```cfg
endpoint_add_tcp "0.0.0.0:30120"
```

**Fix**

```cfg
endpoint_add_tcp "0.0.0.0:30120"
endpoint_add_udp "0.0.0.0:30120"
```

### max-clients

**error** when `sv_maxclients` is above 32 **and** the cfg sets `onesync` to `off`, `false` or `0`. **warning** when `sv_maxclients` is not set. A cfg that does not mention `onesync` at all is not reported.

**Message:** `more than 32 slots require onesync` or `sv_maxclients is missing`

**Bad**

```cfg
sv_maxclients 48
set onesync off
```

**Fix**

```cfg
sv_maxclients 48
set onesync on
```

### weak-rcon

**warning.** `rcon_password` is shorter than 12 characters. An empty or absent password is not reported.

**Message:** `rcon_password is shorter than 12 characters`

**Bad**

```cfg
rcon_password "CHANGE_ME"
```

**Fix** (use your own long, random value)

```cfg
rcon_password "CHANGE_ME_TO_A_LONG_ONE"
```

<br />

## Use in CI

The [exit code](#exit-codes) is all a CI job needs. This GitHub Actions workflow assumes the repository root is your server-data folder. Save it in your own repository as `.github/workflows/fxlint.yml`:

```yaml
name: fxlint
on: [push, pull_request]

jobs:
  fxlint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Stand-in for the uncommitted secrets.cfg
        run: '[ -f secrets.cfg ] || echo ''sv_licenseKey "EXAMPLE-NOT-A-REAL-TOKEN"'' > secrets.cfg'
      - run: npx --yes github:hatingnights/fxlint . --strict
```

This workflow has not been run on GitHub Actions, and fxlint has not been tested on Linux.

- The stand-in step matters only if your `server.cfg` runs a file that is not committed and that holds the licence key. Without it, the job fails on `license-key`. Change the file name to yours, or delete the step.
- To check resources without `server.cfg`, run `npx --yes github:hatingnights/fxlint resources --strict`. The server.cfg rules are then skipped.
- Drop `--strict` to fail on errors only.
- Add `#<commit>` after `github:hatingnights/fxlint` to pin a version.

---

Next: [How it works →](how-it-works.md)
