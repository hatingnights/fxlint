[← README](../README.md)

# How it works

fxlint is a few hundred lines of plain Node.js with no dependencies. It reads files, compares them and prints a list.

```mermaid
flowchart TD
  A[bin/fxlint.js<br/>arguments] --> B[src/lint.js<br/>what to check]
  B --> C[src/resources.js<br/>walk the resources folder]
  C --> D[src/manifest.js<br/>read each manifest]
  D --> E[src/rules-manifest.js<br/>one resource at a time]
  D --> F[src/rules-server.js<br/>references between resources]
  B --> G[src/cfg.js<br/>read server.cfg and exec files]
  G --> H[src/rules-server.js<br/>server.cfg rules]
  E --> I[issues: filter, sort, print, exit code]
  F --> I
  H --> I
```

## Files

| File | What it does |
|---|---|
| `bin/fxlint.js` | Parses options with `util.parseArgs`, sorts and prints problems, sets the exit code |
| `src/lint.js` | Decides what the path is, runs the rules, reports folders that are not resources |
| `src/resources.js` | Finds resources, follows `[category]` folders, lists each resource's files, linked folders included |
| `src/manifest.js` | Tokenizes `fxmanifest.lua`, collects the plain strings given to each directive and marks computed values |
| `src/cfg.js` | Splits `server.cfg` lines into commands and follows `exec` |
| `src/rules-manifest.js` | Rules that need only one resource, plus the glob and path helpers |
| `src/rules-server.js` | Rules that need all resources: dependencies, includes, `server.cfg` |

Every rule produces the same object, which is what `--json` prints:

```js
{ severity, rule, message, file, line, resource }
```

`lint()` in `src/lint.js` returns `{ mode, resourceCount, issues }`, where `mode` is `resource`, `resources` or `server`. The package has no `exports` entry, so this is an internal function rather than a supported API.

## Design decisions

**The manifest is read, not run.** A manifest is Lua, so running it would mean running code from a resource you may have just downloaded. fxlint tokenizes it instead: strings, comments, names, brackets and separators. The price is that a value built at run time cannot be checked, so it is skipped rather than guessed, and that conditions are ignored ([details](reference.md#fxmanifestlua)).

**Start order is simulated.** For the cfg, fxlint goes through the commands in order and keeps a set of started resources. Starting a resource first starts its declared dependencies, then checks that every `@other/file` it uses is already in the set. A resource is added to the set before its dependencies are visited, so a dependency cycle ends instead of looping.

**Links are followed, loops are not.** While listing a resource, fxlint keeps the real path of every folder it is inside. A link that leads to one of them, or to a folder above one, is skipped. The same applies to `[category]` folders.

**Nothing is changed.** There is no fix mode and no code that writes files.

**No dependencies.** Only `node:fs`, `node:path` and `node:util` are imported.

## Safety and privacy

- fxlint makes no network requests and starts no other process.
- It reads the **contents** of manifests, of the cfg file and of the files it `exec`s. Of every other file in a resource it reads only the name.
- A linked folder inside a resource can point outside it. The names of the files there are listed too.
- Convar values are never put in a message. Convar names, resource names, file paths, `exec` targets and dependency names are.
- `--json` uses absolute paths, which usually include your user name. Check a report before you publish it.
- `exec` can point anywhere, so a cfg can make fxlint read a file outside the server folder. Its contents are parsed as commands and only the items above can appear in the report.

## Adding a rule

1. Decide where it belongs: `lintManifest` if one resource is enough, `lintReferences` if it compares resources, `lintCfg` if it concerns `server.cfg`.
2. Call `report(severity, rule, message, …)`. The severity is `error`, `warning` or `info`. Never put a convar value in the message.
3. Add a test in `test/fxlint.test.js`.
4. Add the rule to the [reference](reference.md#rules).

As an example, fxlint does not check the `loadscreen` file today. This would, inside `lintManifest`, next to the `ui_page` check:

```js
const screen = resource.values('loadscreen')[0];
if (screen && !/^(https?|nui):\/\//i.test(screen.value) && !exact.has(normalize(screen.value))) {
  report('error', 'loadscreen', `loadscreen "${screen.value}" does not exist`, screen.line);
}
```

```js
test('a missing loadscreen is reported', (t) => {
  const root = tree(t, { 'demo/fxmanifest.lua': `${HEAD}loadscreen 'html/no.html'` });
  assert.deepEqual(rules(lint(join(root, 'demo'))), ['loadscreen']);
});
```

This example was tried on a copy of the code. It is not part of fxlint.

Another common change: the resources accepted although they are not in your folder are listed in `BUILT_IN` at the top of `src/rules-server.js`.

## Tests

```bash
npm test
```

This runs Node's built-in test runner. The tests build small servers in the system's temporary folder and delete them afterwards. Output on Windows with Node 26, without the timings:

```text
✔ parses every manifest syntax and skips comments
✔ splits cfg lines like the server does
✔ globs
✔ a correct server has no issues
✔ manifest problems are reported
✔ server.cfg and reference problems are reported without leaking secrets
✔ declared dependencies and provide are honoured
✔ exit codes
✔ resources shipped with the server artifact are not reported
✔ files behind a linked folder inside a resource are found
✔ linked folders that loop back are not followed
✔ a folder as --cfg or a file as --resources is a usage error
✔ --cfg alone checks the resources folder beside that file
✔ computed manifest entries are not reported as missing
✔ strings with a missing comma between them are still checked
✔ placeholder licence keys are reported
✔ unknown game values are reported
✔ engines asks for a Node version that has util.parseArgs (18.3)
✔ a [category] link that loops back to the resources folder is walked once
ℹ tests 19
ℹ pass 19
ℹ fail 0
```

The folder `examples/broken-server` is data for the [tutorial](tutorial.md). The tests do not use it.

---

Next: [Troubleshooting →](troubleshooting.md)
