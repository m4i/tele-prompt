# TelePrompt Receiver

Node process that receives payloads over HTTP and posts them into your
already-running AI chat tabs (Gemini, ChatGPT, Claude) by driving the browser
with Playwright over the Chrome DevTools Protocol.

## How it works

1. Hosts `POST /upload` and `GET /health` (Hono), authenticated with `X-Api-Key`.
2. Connects directly to a running Chrome/Edge debugging port via
   `chromium.connectOverCDP('http://127.0.0.1:' + BROWSER_PORT)`
   (`playwright-core` 1.60.0). No browser is launched by the receiver.
3. Finds (or opens) one tab per service, then on each upload inserts the text,
   attaches the image, waits briefly, and clicks send in all three tabs.

## Setup

```bash
npm install
```

Create `.env` (see the committed placeholder):

```
API_KEY=change-me          # must match the X-Api-Key sent by the sender
PORT=5858                  # HTTP port for POST /upload
BROWSER_PORT=9222          # must match the browser's --remote-debugging-port
PROMPT_PREFIX=           # optional prompt prefix, separated from incoming text by a blank line
```

### Start a browser with a debugging port

Quit the browser instance you want to use, then launch it with a dedicated user
data directory and the same port configured above. For example, on macOS:

```bash
open -na "Google Chrome" --args \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/.tele-prompt-chrome"
```

For Microsoft Edge, replace `Google Chrome` with `Microsoft Edge` and use a
different dedicated directory, such as `$HOME/.tele-prompt-edge`.

Be signed in to gemini.google.com, chatgpt.com, and claude.ai in that browser.
The dedicated `--user-data-dir` is required by recent Chromium versions and
keeps these sessions across launches.

## Run

```bash
npm run dev    # tsx watch
npm start      # tsx
npm run typecheck
```

## Notes

- `playwright-core` is used (not `playwright`) because we only `connectOverCDP`
  and never launch a browser, so no browser binaries are downloaded.
- Shutting down the receiver detaches the CDP connection; it does **not** close
  your real browser.
- Per-service selectors (contenteditable target, send button, image strategy)
  live in `src/services.ts`. They track the live sites and may need updating if
  a service changes its UI. Claude's send-button `aria-label` is locale-aware
  (English + Japanese fallbacks).
