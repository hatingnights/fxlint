<div align="center">

<img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=500&size=28&duration=3500&pause=1200&color=F97316&center=true&vCenter=true&width=700&lines=fxlint.;FiveM+Linter.;Catch+Mistakes+Before+the+Server+Does." />

<p>
  <img src="https://img.shields.io/badge/Node.js-18.3%2B-F97316?style=flat-square&logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/FiveM-fxmanifest%20%7C%20server.cfg-181818?style=flat-square" />
  <img src="https://img.shields.io/badge/License-MIT-5865F2?style=flat-square" />
</p>

</div>

<br />

## Overview

**fxlint** is a command line linter for **FiveM** servers. It reads `fxmanifest.lua`, your resources folder and `server.cfg`, and reports missing files, broken dependencies, wrong start order and shared secrets before you start the server.

It has no dependencies, never runs your Lua, never changes a file and never prints the value of a secret.

<br />

<div align="center">

<img src="docs/images/report.svg" alt="fxlint run on the example server, listing 8 errors, 7 warnings and 2 notes with file, line and rule name" />

<sub>A real run on <a href="examples/broken-server">examples/broken-server</a>, on Windows.</sub>

</div>

<br />

## Quick start

Requires **Node.js 18.3** or newer.

```bash
git clone https://github.com/hatingnights/fxlint
cd fxlint
node bin/fxlint.js examples/broken-server
```

To use it as a command, install it from the cloned folder:

```bash
npm install -g .
fxlint path/to/server-data
```

Or run it without cloning:

```bash
npx github:hatingnights/fxlint path/to/server-data
```

<br />

## What it checks

| Where | Examples |
|---|---|
| Each `fxmanifest.lua` | Unknown `fx_version` or `game`, missing files, wrong upper or lower case, patterns that match nothing, broken `ui_page`, server files sent to players |
| Between resources | Missing dependencies and `@resource/file` includes, duplicate names |
| `server.cfg` | Unknown resources, wrong start order, secrets in `setr` / `sets`, licence key, slots, endpoints |

```bash
fxlint path/to/server-data                  # server.cfg + resources
fxlint path/to/resources/my_script          # one resource
fxlint path/to/server-data --quiet          # errors only
fxlint path/to/server-data --strict --json  # for scripts and CI
```

Exit code: `0` no errors, `1` problems found, `2` wrong usage.

<br />

## Documentation

| Page | What is in it |
|---|---|
| [Tutorial](docs/tutorial.md) | Fix the broken example server, step by step |
| [Reference](docs/reference.md) | Every option, every rule with a bad example and its fix, JSON output, CI |
| [How it works](docs/how-it-works.md) | Code layout, design choices, privacy, adding a rule |
| [Troubleshooting](docs/troubleshooting.md) | Error messages, surprising reports, what is not checked |

<br />

## Limits

- The manifest is read, not run: only plain strings are checked, values built with `..`, variables or functions are skipped, and `if` conditions are ignored.
- Lua code is not checked. Neither are `data_file` and `loadscreen` paths.
- Only what is in the cfg files is seen, not command line arguments or txAdmin settings.
- Developed and tried on Windows. Not tested on Linux or macOS, or against a running FiveM server.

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
