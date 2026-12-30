import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BlockedRequest, CellResult } from '../types.js';
import { archivoFontCss } from './fonts.js';
import { Sheet, STATE_COLUMNS, type SheetImageMap, type SheetScreen } from './Sheet.js';
import { SHEET_CSS } from './styles.js';
import { VIEWER_SCRIPT } from './viewer.js';

export type SheetInput = {
  outDir: string;
  screens: { name: string; url: string }[];
  cells: CellResult[];
  blocked: BlockedRequest[];
  date?: Date;
};

function screenPath(url: string): string {
  const parsed = new URL(url);
  return `${parsed.pathname}${parsed.search}` || '/';
}

function sheetTitle(screens: { url: string }[]): string {
  const hosts = [...new Set(screens.map((screen) => new URL(screen.url).host))];
  return hosts.join(', ');
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

async function loadImages(
  outDir: string,
  screens: { name: string }[],
  cells: CellResult[],
): Promise<SheetImageMap> {
  const images: SheetImageMap = {};
  for (const screen of screens) {
    for (const cell of cells.filter((item) => item.screen === screen.name)) {
      if (!cell.image) continue;
      try {
        const bytes = await readFile(path.join(outDir, cell.image));
        images[`${screen.name}-${cell.state}`] = `data:image/png;base64,${bytes.toString('base64')}`;
      } catch {
        // Leave the frame empty so the failure reason can show.
      }
    }
  }
  return images;
}

function viewerData(screens: SheetScreen[], cells: CellResult[], images: SheetImageMap): string {
  const labels: Record<string, string> = { normal: 'Normal' };
  for (const state of STATE_COLUMNS) labels[state.id] = state.label;
  const payload = {
    labels,
    states: ['normal', ...STATE_COLUMNS.map((state) => state.id)],
    screens: screens.map((screen) => {
      const row: Record<string, { image: string | null; error: string | null }> = {};
      for (const state of ['normal', ...STATE_COLUMNS.map((item) => item.id)]) {
        const cell = cells.find((item) => item.screen === screen.name && item.state === state);
        row[state] = {
          image: images[`${screen.name}-${state}`] ?? null,
          error: cell?.error ?? null,
        };
      }
      return { path: screen.path, cells: row };
    }),
  };
  return JSON.stringify(payload).replaceAll('<', '\\u003c');
}

export async function renderSheetHtml(input: SheetInput): Promise<string> {
  const screens: SheetScreen[] = input.screens.map((screen) => ({
    ...screen,
    path: screenPath(screen.url),
  }));
  const images = await loadImages(input.outDir, screens, input.cells);
  const fontCss = await archivoFontCss();
  const markup = renderToStaticMarkup(
    <Sheet
      title={sheetTitle(screens)}
      date={formatDate(input.date ?? new Date())}
      screens={screens}
      cells={input.cells}
      images={images}
      blocked={input.blocked}
    />,
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(sheetTitle(screens))}</title>
  <style>
${fontCss}
${SHEET_CSS}
  </style>
</head>
<body>
${markup}
<script type="application/json" id="sheet-data">${viewerData(screens, input.cells, images)}</script>
<script>
${VIEWER_SCRIPT}
</script>
</body>
</html>
`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
