// Reads the declarative part of an fxmanifest.lua without running Lua.

const TOKEN = /--\[(=*)\[[\s\S]*?\]\1\]|--[^\n]*|\[(=*)\[([\s\S]*?)\]\2\]|'((?:\\[\s\S]|[^'\\\n])*)'|"((?:\\[\s\S]|[^"\\\n])*)"|([A-Za-z_]\w*)|([{}()[\]])|\s+|./g;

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

/** Returns a list of { key, value, line } for every string given to a directive. */
export function parseManifest(source) {
  const tokens = tokenize(source.replace(/^\uFEFF/, ''));
  const entries = [];
  let i = 0;

  const readTable = (key) => {
    let depth = 0;
    for (; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.type === '{') depth++;
      else if (token.type === '}') {
        if (--depth === 0) {
          i++;
          return;
        }
      } else if (token.type === 'string') {
        entries.push({ key, value: token.value, line: token.line });
      }
    }
  };

  while (i < tokens.length) {
    const token = tokens[i++];
    if (token.type !== 'name') continue;
    const key = ALIASES[token.value] ?? token.value;
    // directive 'a' 'b', directive { ... }, directive('a'), directive({ ... })
    while (i < tokens.length) {
      const next = tokens[i];
      if (next.type === 'string') {
        entries.push({ key, value: next.value, line: next.line });
        i++;
      } else if (next.type === '{') {
        readTable(key);
      } else if (next.type === '(' || next.type === ')') {
        i++;
      } else {
        break;
      }
    }
  }
  return entries;
}
