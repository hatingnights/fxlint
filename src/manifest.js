// Reads the declarative part of an fxmanifest.lua without running Lua.

const TOKEN = /--\[(=*)\[[\s\S]*?\]\1\]|--[^\n]*|\[(=*)\[([\s\S]*?)\]\2\]|'((?:\\[\s\S]|[^'\\\n])*)'|"((?:\\[\s\S]|[^"\\\n])*)"|([A-Za-z_]\w*)|(\.\.|[{}()[\],;])|\s+|./g;

const ALIASES = {
  client_script: 'client_scripts',
  server_script: 'server_scripts',
  shared_script: 'shared_scripts',
  file: 'files',
  dependency: 'dependencies',
  game: 'games',
};

function tokenize(source) {
  const tokens = [];
  let line = 1;
  for (const match of source.matchAll(TOKEN)) {
    const [text, , , long, single, double, name, punct] = match;
    const string = long ?? single ?? double;
    if (string !== undefined) tokens.push({ type: 'string', value: string.replace(/\\(['"\\])/g, '$1'), line });
    else if (name) tokens.push({ type: 'name', value: name, line });
    else if (punct) tokens.push({ type: punct, line });
    else if (!text.startsWith('--') && text.trim()) tokens.push({ type: 'other', line });
    line += text.split('\n').length - 1;
  }
  return tokens;
}

const OPEN = new Set(['{', '(', '[']);
const CLOSE = new Set(['}', ')', ']']);

/** Index of the bracket closing the one at tokens[start], or tokens.length if it is never closed. */
function closing(tokens, start) {
  let depth = 0;
  for (let i = start; i < tokens.length; i++) {
    if (OPEN.has(tokens[i].type)) depth++;
    else if (CLOSE.has(tokens[i].type) && --depth === 0) return i;
  }
  return tokens.length;
}

/** The parts of a table or argument list, split at its own commas and semicolons. */
function split(tokens) {
  const parts = [[]];
  let depth = 0;
  for (const token of tokens) {
    if (OPEN.has(token.type)) depth++;
    else if (CLOSE.has(token.type)) depth--;
    if (depth === 0 && (token.type === ',' || token.type === ';')) parts.push([]);
    else parts.at(-1).push(token);
  }
  return parts.filter((part) => part.length > 0);
}

/**
 * Returns a list of { key, value, line } for every plain string given to a directive,
 * and { key, computed: true, line } for every value that is only known when the server runs.
 */
export function parseManifest(source) {
  const tokens = tokenize(source.replace(/^\uFEFF/, ''));
  const entries = [];
  const computed = (key, { line }) => entries.push({ key, computed: true, line });

  const add = (key, part) => {
    const [first] = part;
    const end = first.type === '{' || first.type === '(' ? closing(part, 0) : -1;
    if (part.every((token) => token.type === 'string')) {
      for (const { value, line } of part) entries.push({ key, value, line });
    } else if (end >= part.length - 1) {
      for (const inner of split(part.slice(1, end))) add(key, inner);
    } else {
      computed(key, first);
    }
  };

  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i++];
    if (token.type !== 'name') continue;
    const key = ALIASES[token.value] ?? token.value;
    // directive 'a' 'b', directive { ... }, directive('a'), directive({ ... })
    while (i < tokens.length) {
      const next = tokens[i];
      if (next.type === 'string') {
        if (tokens[i + 1]?.type === '..') {
          computed(key, next);
          break;
        }
        add(key, [next]);
        i++;
      } else if (next.type === '{' || next.type === '(') {
        const end = closing(tokens, i);
        add(key, tokens.slice(i, end + 1));
        i = end + 1;
      } else {
        break;
      }
    }
  }
  return entries;
}
