#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { lint, UsageError } from '../src/lint.js';

const HELP = `Usage: fxlint [path] [options]

path can be a server folder, a server.cfg, a resources folder or one resource.

Options:
  -c, --cfg <file>        server.cfg to check
  -r, --resources <dir>   resources folder
  -q, --quiet             show errors only
      --strict            exit with 1 on warnings too
      --json              machine readable output
  -h, --help              show this help
  -v, --version           show the version

Exit code: 0 ok, 1 problems found, 2 wrong usage.`;

const ORDER = { error: 0, warning: 1, info: 2 };

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      cfg: { type: 'string', short: 'c' },
      resources: { type: 'string', short: 'r' },
      quiet: { type: 'boolean', short: 'q', default: false },
      strict: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });

  if (values.help) {
    console.log(HELP);
  } else if (values.version) {
    console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
  } else {
    if (positionals.length > 1) throw new UsageError(`too many arguments: ${positionals.join(' ')}`);
    const { resourceCount, issues } = lint(positionals[0], values);
    const count = (severity) => issues.filter((issue) => issue.severity === severity).length;
    const shown = issues
      .filter((issue) => !values.quiet || issue.severity === 'error')
      .sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0));

    if (values.json) {
      console.log(JSON.stringify({ resourceCount, issues: shown }, null, 2));
    } else {
      for (const issue of shown) {
        const where = `${relative(process.cwd(), issue.file) || '.'}${issue.line ? `:${issue.line}` : ''}`;
        console.log(`${issue.severity.padEnd(7)} ${where}  ${issue.message}  [${issue.rule}]`);
      }
      console.log(
        `\n${resourceCount} resource(s): ${count('error')} error(s), ${count('warning')} warning(s), ${count('info')} note(s)`,
      );
    }
    if (count('error') > 0 || (values.strict && count('warning') > 0)) process.exitCode = 1;
  }
} catch (error) {
  if (error instanceof UsageError || error.code?.startsWith('ERR_PARSE_ARGS')) {
    console.error(`fxlint: ${error.message}\nRun "fxlint --help" for usage.`);
    process.exitCode = 2;
  } else {
    throw error;
  }
}
