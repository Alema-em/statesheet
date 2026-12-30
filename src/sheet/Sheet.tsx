import type { BlockedRequest, CellResult, StateName } from '../types.js';

export const STATE_COLUMNS: { id: StateName; label: string; note: string }[] = [
  { id: 'loading', label: 'Loading', note: 'Data never arrives' },
  { id: 'empty', label: 'Empty', note: 'Lists are emptied, totals stay as recorded' },
  { id: 'server-error', label: 'Server error', note: 'Every data request fails with 500' },
  { id: 'offline', label: 'Offline', note: 'The network is cut' },
  { id: 'long-text', label: 'Long text', note: 'Visible text is made very long' },
];

export type SheetScreen = {
  name: string;
  url: string;
  path: string;
};

export type SheetImageMap = Record<string, string>;

type SheetProps = {
  title: string;
  date: string;
  screens: SheetScreen[];
  cells: CellResult[];
  images: SheetImageMap;
  blocked: BlockedRequest[];
};

function cellFor(cells: CellResult[], screen: string, state: StateName): CellResult | undefined {
  return cells.find((cell) => cell.screen === screen && cell.state === state);
}

function shortReason(error: string | null): string {
  if (!error) return 'Capture failed';
  const line = error.split('\n')[0] ?? error;
  return line.length > 90 ? `${line.slice(0, 87)}...` : line;
}

function groupBlocked(blocked: BlockedRequest[]): { method: string; url: string; count: number }[] {
  const groups = new Map<string, { method: string; url: string; count: number }>();
  for (const item of blocked) {
    const key = `${item.method}\n${item.url}`;
    const existing = groups.get(key);
    if (existing) existing.count += 1;
    else groups.set(key, { method: item.method, url: item.url, count: 1 });
  }
  return [...groups.values()];
}

function timesLabel(count: number): string {
  return count === 1 ? '1 time' : `${count} times`;
}

function Frame({
  screenIndex,
  screen,
  state,
  cell,
  image,
}: {
  screenIndex: number;
  screen: SheetScreen;
  state: StateName;
  cell: CellResult | undefined;
  image: string | undefined;
}) {
  return (
    <button
      type="button"
      className="frame"
      data-frame=""
      data-screen={String(screenIndex)}
      data-state={state}
      aria-label={`${screen.path}, ${state === 'normal' ? 'Normal' : STATE_COLUMNS.find((item) => item.id === state)?.label ?? state}`}
    >
      {cell?.error || !image ? (
        <span className="fail">{shortReason(cell?.error ?? null)}</span>
      ) : (
        <img className="shot" src={image} alt="" />
      )}
    </button>
  );
}

export function Sheet({ title, date, screens, cells, images, blocked }: SheetProps) {
  const screenWord = screens.length === 1 ? 'screen' : 'screens';
  return (
    <>
      <header>
        <div className="mast">
          <h1>{title}</h1>
          <p className="summary">
            {screens.length} {screenWord}, 5 states
          </p>
        </div>
        <p className="date">{date}</p>
      </header>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="screen-col">Screen</th>
              <th className="normal-col">
                <span className="state-head">Normal</span>
              </th>
              {STATE_COLUMNS.map((state) => (
                <th key={state.id} className="state-col">
                  <span className="state-head">{state.label}</span>
                  <span className="note">{state.note}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {screens.map((screen, screenIndex) => (
              <tr key={screen.name}>
                <td className="screen-col">
                  <span className="path">{screen.path}</span>
                </td>
                <td className="normal-col">
                  <Frame
                    screenIndex={screenIndex}
                    screen={screen}
                    state="normal"
                    cell={cellFor(cells, screen.name, 'normal')}
                    image={images[`${screen.name}-normal`]}
                  />
                </td>
                {STATE_COLUMNS.map((state) => (
                  <td key={state.id} className="state-col">
                    <Frame
                      screenIndex={screenIndex}
                      screen={screen}
                      state={state.id}
                      cell={cellFor(cells, screen.name, state.id)}
                      image={images[`${screen.name}-${state.id}`]}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {blocked.length > 0 ? (
        <section className="blocked">
          <h2>Blocked requests</h2>
          <ul>
            {groupBlocked(blocked).map((item) => (
              <li key={`${item.method}-${item.url}`}>
                {item.method} {item.url} {timesLabel(item.count)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <dialog id="viewer">
        <p className="viewer-label" id="viewer-label" />
        <div className="viewer-mount">
          <img id="viewer-image" alt="" />
          <p className="viewer-fail" id="viewer-fail" hidden />
        </div>
        <p className="keys">
          Left and right move between states. Up and down move between screens. Hold space to show
          the normal screenshot. Esc closes.
        </p>
      </dialog>
    </>
  );
}
