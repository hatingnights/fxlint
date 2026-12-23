[← README](../README.md)

# Tutorial: fix a broken server

You will run fxlint on a small server that is broken on purpose, fix it step by step, and end with a run that passes. You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 18.3 or newer. No FiveM server is needed.

## 1. Get fxlint

```bash
git clone https://github.com/hatingnights/fxlint
cd fxlint
node bin/fxlint.js --version
```

```text
1.0.0
```

Nothing needs to be installed: fxlint has no dependencies.

## 2. Copy the example server

Work on a copy, so the original stays broken.

PowerShell:

```powershell
Copy-Item -Recurse examples\broken-server ..\my-broken-server
cd ..\my-broken-server
```

Bash:

```bash
cp -r examples/broken-server ../my-broken-server
cd ../my-broken-server
```

This is what you have:

```text
server.cfg
resources/
  [core]/mylib/        a small library
  shop/                a script that uses it
  old_backup/          a leftover folder
```

## 3. Run it

```bash
node ../fxlint/bin/fxlint.js
```

<img src="images/report.svg" alt="fxlint on the example server: 8 errors, 7 warnings and 2 notes, each with file, line, message and rule name" />

The paths above are from Windows. On Linux and macOS they use `/`.

Read one line from left to right:

```text
error   resources\shop\fxmanifest.lua:14  "client/hud.lua" does not exist  [missing-file]
```

It gives the severity, the file and line, the problem and the rule name. Every rule is explained in the [reference](reference.md#rules).

The run ends with exit code `1` because there are errors. To see it, use `echo $LASTEXITCODE` in PowerShell or `echo $?` in Bash.

## 4. Look at one resource alone

```bash
node ../fxlint/bin/fxlint.js resources/shop
```

<img src="images/one-resource.svg" alt="fxlint on the shop resource only: 2 errors, 3 warnings and 1 note, all from its manifest" />

This is faster while you work on a script, but it only checks the manifest. The missing dependency `my_database` is not listed, because fxlint does not look at other resources here.

## 5. Fix the manifest

Open `resources/shop/fxmanifest.lua` and replace its content with:

```lua
fx_version 'cerulean'
game 'gta5'

shared_script '@mylib/init.lua'

client_script 'client/main.lua'

server_scripts {
    'config/sv_config.lua',
    'server/main.lua',
}

ui_page 'web/index.html'

files {
    'web/index.html',
}
```

What changed, and which rule it answers:

| Change | Rule |
|---|---|
| Removed `lua54 'yes'` | `lua54` |
| Removed `dependency 'my_database'`, which this example does not use | `missing-dependency` |
| `client/Main.lua` became `client/main.lua` | `file-case` |
| Removed `client/hud.lua`, which does not exist | `missing-file` |
| Moved `config/sv_config.lua` to the server scripts | `server-file-sent` |
| Listed `web/index.html` in `files` | `ui-page` |
| Removed `web/img/*.png`, which matched nothing | `empty-glob` |

Run `node ../fxlint/bin/fxlint.js` again:

```text
error   server.cfg:5  more than 32 slots require onesync  [max-clients]
error   server.cfg:6  sv_licenseKey is still a placeholder  [license-key]
error   server.cfg:8  "shop_webhook" is a secret but "setr" shares it with players; use "set"  [public-secret]
error   server.cfg:12  "shop" uses "@mylib/init.lua" but "mylib" is not started before it  [load-order]
error   server.cfg:14  "garage" is not in the resources folder  [unknown-resource]
warning server.cfg  endpoint_add_udp is missing  [endpoint]
warning server.cfg:7  rcon_password is shorter than 12 characters  [weak-rcon]
warning server.cfg:10  exec "secrets.cfg": file not found  [exec-missing]
warning server.cfg:15  "mylib" is started more than once  [duplicate-ensure]
info    resources\old_backup  folder has no fxmanifest.lua: FiveM ignores it  [not-a-resource]

2 resource(s): 5 error(s), 4 warning(s), 1 note(s)
```

The manifest is clean. What is left is in `server.cfg`, plus the leftover folder.

## 6. Fix server.cfg

Replace the content of `server.cfg` with:

```cfg
endpoint_add_tcp "0.0.0.0:30120"
endpoint_add_udp "0.0.0.0:30120"

set onesync on
sv_maxclients 48
sv_licenseKey "EXAMPLE-NOT-A-REAL-TOKEN"

exec secrets.cfg

ensure mylib
ensure shop
```

- Both endpoints are there and `onesync` is on.
- The licence key is no longer a placeholder. On a real server this is your own key: fxlint does not check that it is valid.
- The two secrets left the file. They go into `secrets.cfg` in the next step.
- `mylib` starts before `shop`, only once, and `garage` is gone.

Run it again:

```text
warning server.cfg:8  exec "secrets.cfg": file not found  [exec-missing]
info    resources\old_backup  folder has no fxmanifest.lua: FiveM ignores it  [not-a-resource]

2 resource(s): 0 error(s), 1 warning(s), 1 note(s)
```

The exit code is now `0`: warnings do not fail a run unless you ask with `--strict`.

## 7. Add the secrets file

Create `secrets.cfg` beside `server.cfg`:

```cfg
set shop_webhook "CHANGE_ME"
rcon_password "CHANGE_ME_TO_A_LONG_ONE"
```

`set` keeps the webhook on the server, and the password is long enough. In a real project, add this file to `.gitignore` and use real values.

```bash
node ../fxlint/bin/fxlint.js --strict
```

<img src="images/fixed.svg" alt="fxlint --strict after the fixes: no errors, no warnings, one note, exit code 0" />

The image uses `fxlint` as the command, which is what you type after installing it. The note about `old_backup` stays until you move or delete that folder. Notes never change the exit code.

## 8. Run it on your own server

Point fxlint at the folder that holds `server.cfg` and `resources`:

```bash
node path/to/fxlint/bin/fxlint.js "C:\FXServer\server-data"
```

To type just `fxlint`, install it from the cloned folder:

```bash
npm install -g .
```

fxlint only reads, so it is safe to run on a live folder. If something looks wrong, see [troubleshooting](troubleshooting.md). To run it on every push, see [use in CI](reference.md#use-in-ci).

---

Next: [Reference →](reference.md)
