import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OUTPUT_GITIGNORE, OUTPUT_MARKER } from './safety.js';

async function exists(target: string): Promise<boolean> {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

async function isStatesheetOutput(outDir: string, entries: string[]): Promise<boolean> {
  if (entries.includes(OUTPUT_MARKER)) return true;
  return entries.includes('shots') && entries.includes('report.json') && entries.includes('sheet.html');
}

export async function prepareOutput(outDir: string): Promise<string> {
  const resolved = path.resolve(outDir);
  if (resolved === path.resolve(process.cwd())) {
    throw new Error('Refusing --out .: the current folder cannot be used as the output folder');
  }

  if (await exists(resolved)) {
    const info = await stat(resolved);
    if (!info.isDirectory()) {
      throw new Error(`Refusing --out ${outDir}: that path is not a folder`);
    }
    const entries = await readdir(resolved);
    if (entries.length > 0 && !(await isStatesheetOutput(resolved, entries))) {
      throw new Error(
        `Refusing --out ${outDir}: the folder is not empty and was not made by statesheet`,
      );
    }
  }

  const shotsDir = path.join(resolved, 'shots');
  await mkdir(shotsDir, { recursive: true });
  await writeFile(path.join(resolved, OUTPUT_MARKER), 'statesheet\n', 'utf8');

  const gitignorePath = path.join(resolved, '.gitignore');
  if (!(await exists(gitignorePath))) {
    await writeFile(gitignorePath, OUTPUT_GITIGNORE, 'utf8');
  } else {
    const current = await readFile(gitignorePath, 'utf8');
    if (current !== OUTPUT_GITIGNORE && current !== '*') {
      // Leave a .gitignore that statesheet did not write.
    } else if (current !== OUTPUT_GITIGNORE) {
      await writeFile(gitignorePath, OUTPUT_GITIGNORE, 'utf8');
    }
  }

  return shotsDir;
}
