# statesheet

`statesheet` opens each screen of a local web app in the states that usually break it, and screenshots every one. It needs no mock files and no changes to the app. It builds the bad states from the app's own real responses.

## Run

```
npm install
npx playwright install chromium
npm run build
node dist/cli.js http://localhost:4100/ http://localhost:4100/orders
```

Options:

- `--out <dir>` writes to a folder other than `.statesheet`
- `--allow-post <url glob>` lets a matching write request through (repeatable)
- `--allow-remote` allows hosts other than localhost

Each URL is one screen. The tool captures a normal run, then loading, empty, server error, offline, and long text.

## Safety

- Only localhost, `127.0.0.1`, `[::1]` and `*.localhost` pages are opened unless `--allow-remote` is given. Redirects to any other host are refused before that host is requested.
- GET, HEAD and OPTIONS requests to other hosts, such as fonts, images, scripts and APIs, load normally.
- Every request that is not GET, HEAD or OPTIONS is blocked, including beacons, unless it matches `--allow-post`.
- `--out` cannot be the current folder, and it cannot be a non-empty folder that statesheet did not make. An existing `.gitignore` that statesheet did not write is left alone.
- WebSocket messages from the page are never forwarded to the server.
- The tool never clicks, types or submits. Dialogs are dismissed, popups are closed, downloads are refused.
- Service workers are blocked so every request can be intercepted.
- The output folder gets a `.gitignore` containing `*`, so screenshots stay out of git.

## Test app

```
node test-app/server.mjs
```

Then capture `http://127.0.0.1:4100/`, `/products`, `/orders` and `/team`.
