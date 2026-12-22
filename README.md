<div align="center">

<img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=500&size=28&duration=3500&pause=1200&color=F97316&center=true&vCenter=true&width=700&lines=fxlint.;FiveM+Linter.;Catch+Mistakes+Before+the+Server+Does." />

<p>
  <img src="https://img.shields.io/badge/Node.js-18%2B-F97316?style=flat-square&logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/FiveM-fxmanifest%20%7C%20server.cfg-181818?style=flat-square" />
  <img src="https://img.shields.io/badge/License-MIT-5865F2?style=flat-square" />
</p>

</div>

<br />

## Overview

**fxlint** is a zero-dependency command line linter for **FiveM** servers. It reads `fxmanifest.lua`, your resources folder and `server.cfg`, and reports missing files, broken dependencies, wrong start order and leaked secrets before you start the server. It never runs your code and never changes a file.

<br />

## Installation

Requires **Node.js 18** or newer.

```bash
git clone https://github.com/hatingnights/fxlint
cd fxlint
npm install -g .
```

Or run it without installing anything:

```bash
npx github:hatingnights/fxlint path/to/server-data
```

<br />

## Usage

```bash
fxlint                              # current folder
fxlint path/to/server-data          # server.cfg + resources
fxlint path/to/resources            # every resource
fxlint path/to/resources/my_script  # one resource
fxlint --cfg dev.cfg --resources path/to/resources
```

| Option | Description |
|---|---|
| `-c, --cfg` | `server.cfg` to check |
| `-r, --resources` | Resources folder |
| `-q, --quiet` | Errors only |
| `--strict` | Exit with `1` on warnings too |
| `--json` | Machine readable output |

Exit code: `0` no errors, `1` problems found, `2` wrong usage. This makes it usable in CI.

```
error   resources\my_script\fxmanifest.lua:9  "client/money.lua" does not exist  [missing-file]
error   server.cfg:14  "my_script" uses "@ox_lib/init.lua" but "ox_lib" is not started before it  [load-order]
```

<br />

## Rules

### Manifest

| Rule | Level | Meaning |
|---|---|---|
| `fx-version`, `game` | error | Missing or unknown value |
| `missing-file` | error | A listed file does not exist |
| `ui-page` | error | `ui_page` missing or not listed in `files` |
| `file-case` | warning | Upper/lower case mismatch, breaks on Linux |
| `empty-glob` | warning | A pattern that matches nothing |
| `server-file-sent` | warning | A server-looking file that players download |
| `legacy-manifest` | warning | Still using `__resource.lua` |
| `lua54` | info | Deprecated setting |

### Server

| Rule | Level | Meaning |
|---|---|---|
| `missing-dependency`, `missing-include` | error | Resource or `@resource/file` not installed |
| `duplicate-resource` | error | Two resources with the same name |
| `unknown-resource` | error | `ensure` of something that does not exist |
| `load-order` | error | `@resource/file` used before that resource starts |
| `public-secret` | error | Password, token or key shared with `setr` / `sets` |
| `license-key` | error | `sv_licenseKey` missing or placeholder |
| `max-clients` | error / warning | Over 32 slots without onesync, or not set |
| `duplicate-ensure`, `endpoint`, `weak-rcon`, `exec-missing` | warning | Common configuration mistakes |
| `not-a-resource` | info | Folder without a manifest |

Secret values are **never** printed.

<br />

## Limits

- Only the declarative part of the manifest is read: files added through variables or `if` blocks are not evaluated.
- Lua code itself is not checked.

<br />

## Tests

```bash
npm test
```

<br />

---

<div align="center">

<sub>Designed & developed by hatingnights · Rage Studios · MIT License</sub>

</div>
