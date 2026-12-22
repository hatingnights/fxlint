// Parses server.cfg, following "exec" includes.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

/** Splits one line into commands (separated by ";") made of unquoted tokens. */
export function splitLine(line) {
  const commands = [[]];
  const pattern = /"((?:\\.|[^"\\])*)"?|;|(?:#|\/\/).*|[^\s";]+/g;
  for (const [text, quoted] of line.matchAll(pattern)) {
    if (quoted !== undefined) commands.at(-1).push(quoted);
    else if (text === ';') commands.push([]);
    else if (!text.startsWith('#') && !text.startsWith('//')) commands.at(-1).push(text);
  }
  return commands.filter((command) => command.length > 0);
}

/**
 * Returns the commands in execution order as { name, args, file, line },
 * plus the exec targets that could not be read.
 */
export function readCfg(entryFile, baseDir) {
  const commands = [];
  const missing = [];
  const active = new Set();

  const visit = (file) => {
    if (active.has(file)) return;
    active.add(file);
    const lines = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
    lines.forEach((text, index) => {
      for (const [first, ...args] of splitLine(text)) {
        const name = first.toLowerCase();
        const position = { file, line: index + 1 };
        if (name === 'exec' && args[0]) {
          if (args[0].startsWith('@')) continue; // file inside a resource
          const target = resolve(baseDir, args[0]);
          if (existsSync(target) && statSync(target).isFile()) visit(target);
          else missing.push({ target: args[0], ...position });
        } else {
          commands.push({ name, args, ...position });
        }
      }
    });
    active.delete(file);
  };

  visit(resolve(entryFile));
  return { commands, missing };
}
