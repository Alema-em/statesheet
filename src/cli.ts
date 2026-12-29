#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { formatBlocked, runCapture } from './capture.js';

function printHelp(): void {
  console.log(`statesheet <url...>

Open each screen of a local web app in the states that usually break it, and screenshot every one.

Options:
  --out <dir>           Output folder (default: .statesheet)
  --allow-post <glob>   Allow a write URL (repeatable)
  --allow-remote        Allow hosts other than localhost
  --help                Show this help
`);
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    options: {
      out: { type: 'string', default: '.statesheet' },
      'allow-post': { type: 'string', multiple: true, default: [] },
      'allow-remote': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
    allowPositionals: true,
  });

  if (values.help) {
    printHelp();
    return;
  }

  if (positionals.length === 0) {
    printHelp();
    process.exitCode = 1;
    return;
  }

  const result = await runCapture({
    urls: positionals,
    outDir: values.out ?? '.statesheet',
    allowPost: values['allow-post'] ?? [],
    allowRemote: Boolean(values['allow-remote']),
    onProgress: (line) => {
      console.log(line);
    },
  });

  console.log(formatBlocked(result.blockedRequests));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
