[← README](../README.md)

# Troubleshooting

Paths in these messages are examples.

- [Running it](#running-it)
- [fxlint stops with a message](#fxlint-stops-with-a-message)
- [A report looks wrong](#a-report-looks-wrong)
- [A problem is not reported](#a-problem-is-not-reported)

<br />

## Running it

### "fxlint" is not recognized, or command not found

```text
The term 'fxlint' is not recognized as a name of a cmdlet, function, script file, or executable program.
```

```text
bash: line 1: fxlint: command not found
```

The package is not installed. Run `npm install -g .` in the cloned folder, or call the file directly: `node path/to/fxlint/bin/fxlint.js`.

### It does not start on an old Node version

fxlint needs Node 18.3 or newer: it uses `util.parseArgs`, which [Node's documentation](https://nodejs.org/api/util.html#utilparseargsconfig) lists as added in 18.3. Older versions were not tried.

<br />

## fxlint stops with a message

All of these exit with code `2` and end with `Run "fxlint --help" for usage.`

### `fxlint: "nope" does not exist`

The path, or the file given to `--cfg`, is not there. Quote paths that contain spaces.

### `fxlint: cfg file "C:\FXServer\server-data\resources" is a folder, not a file`

`--cfg` takes the cfg file itself. The opposite mistake gives `resources folder "…\server.cfg" is a file, not a folder`.

### `fxlint: resources folder "C:\FXServer\server-data\resources" does not exist`

The folder given to `--resources` is wrong, or a cfg (passed as `path`, or with `--cfg` alone) has no `resources` folder beside it: add `--resources`. Any file passed as `path` is read as a cfg, so pointing at an `fxmanifest.lua` gives this message. Pass the resource **folder** instead.

### `fxlint: no FiveM resource found in "C:\FXServer"`

No folder under that one has an `fxmanifest.lua`. Only `[category]` folders are searched further.

### `fxlint: too many arguments: a b`

Only one path is accepted. A path with spaces that is not quoted arrives as several.

### `fxlint: Unknown option '--wat'. …`

Also `fxlint: Option '-c, --cfg <value>' argument missing` and `fxlint: Option '--json' does not take an argument`. Run `fxlint --help`.

### fxlint crashes with a stack trace

A file or folder that your user cannot read is not handled, and ends with code `1`.

<br />

## A report looks wrong

### A file "does not exist", but it is there

- **The path goes through a link that loops.** A link to a folder that contains the one being read is not followed. Other junctions and symbolic links are.
- **The line is inside an `if` block.** Conditions are not evaluated, so a file that is only loaded sometimes must still exist.

### `"x" is not in the resources folder`, but the resource is installed

- Names are case sensitive.
- It is inside a folder without square brackets, such as `resources/jobs/police`. FiveM and fxlint only look inside `[jobs]`. You will also see `not-a-resource` for `jobs`.
- It is shipped with the server files rather than kept in your folder. fxlint only knows `chat`, `monitor`, `webpack` and `yarn`.

### A dependency is "not installed" when you lint one folder

`fxlint resources/[local]` looks only at that folder, so anything in another category looks missing. Lint the whole `resources` folder or the server folder.

### `load-order` although both are started by one `ensure [category]`

fxlint starts the resources of a category in scan order, sorted by folder path. Add `dependency 'the_library'` to the manifest of the resource that needs it.

### `sv_licenseKey is missing`, but you set it

fxlint sees only cfg files. It cannot see:

- a file run with `exec` that does not exist on this machine (look for `exec-missing`)
- `exec @resource/file.cfg`, which is skipped
- `+set` on the server command line, or settings kept in txAdmin

### It passes on your machine and fails in CI

A secrets file that is not committed is missing in the job: see [use in CI](reference.md#use-in-ci).

<br />

## A problem is not reported

These are not checked:

- More than 32 slots when the cfg does not mention `onesync`. Only `off`, `false` or `0` is reported.
- An unusual licence key placeholder. Only an empty value, `changeme`, `replaceme` (also with `_`, `-` or a space), `your` and `xxxxxx` are recognised.
- Files named by `data_file`, `loadscreen` or `escrow_ignore`.
- Values built when the server runs: `'client/' .. name`, `client_scripts(myList)`, a function call.
- Dependencies, when you lint a single resource.
- The Lua code itself.

---

Next: [Tutorial →](tutorial.md)
