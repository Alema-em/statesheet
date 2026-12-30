# statesheet

See every screen of your web app while it is loading, empty, failing, offline or full of very long text, all on one page.

![A state sheet of a fraud monitoring dashboard](docs/sheet.png)

It needs no mock files and no changes to your app. It records your app's real responses once, then builds each state from them.

## Run it

You need Node 20.19 or newer.

```
git clone https://github.com/Alema-em/statesheet
cd statesheet
npm install
npx playwright install chromium
npm run build
node dist/cli.js http://localhost:3000
```

Then open `.statesheet/sheet.html`. Pass several URLs to get one row for each.

| Option | What it does |
| --- | --- |
| `--out <dir>` | Writes somewhere other than `.statesheet` |
| `--allow-post <glob>` | Lets a matching write request through, for apps that read data with POST |
| `--allow-remote` | Opens pages on other hosts |

## The states

| State | What happens |
| --- | --- |
| Loading | Data never arrives |
| Empty | Lists are emptied. Totals stay as recorded |
| Server error | Every data request fails with 500 |
| Offline | The network is cut |
| Long text | Visible text is made very long |

## Safety

Run it against a development copy of your app.

- It never clicks, types or submits.
- It blocks every request that is not GET, HEAD or OPTIONS, unless you allow it.
- It does not forward WebSocket messages from the page.
- It opens pages on your own computer only, unless you pass `--allow-remote`. Fonts, images and data from other hosts still load.
- The output folder is ignored by git. The sheet contains screenshots of your app, so check it before you share it.

## Not yet

- It does not find screens by itself.
- It cannot sign in.
- It does not mark what is broken. You look and decide.
- Data fetched on the server is not changed.

## Try it on a broken app

`node test-app/server.mjs` serves a small app with planted bugs on port 4100. In a second terminal:

```
node dist/cli.js http://127.0.0.1:4100/ http://127.0.0.1:4100/products http://127.0.0.1:4100/orders http://127.0.0.1:4100/team
```

## Licence

MIT
