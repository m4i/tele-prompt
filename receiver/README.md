# TelePrompt Receiver

Node process that receives payloads over HTTP and posts them into your
already-running AI chat tabs (Gemini, ChatGPT, Claude) by driving the browser
with Playwright over the Chrome DevTools Protocol.

## How it works

1. Hosts `POST /upload` and `GET /health` (Hono), authenticated with `X-Api-Key`.
2. Connects to a running Chrome/Edge via `chromium.connectOverCDP(BROWSER_CHANNEL)`
   (`playwright-core` 1.60.0). Passing a channel name (`chrome`, `msedge`, ...)
   lets Playwright auto-discover the running browser's debugging port from its
   `DevToolsActivePort` file — no port number needed. No browser is launched; it
   attaches to the one you already use, with your logged-in sessions.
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
BROWSER_CHANNEL=chrome     # chrome | msedge | chrome-beta | ... (or a CDP URL)
IMAGE_ONLY_TEXT=           # text added when an image arrives with no text (optional)
```

### Enable remote debugging in the browser

On Chrome/Edge M144+, open `chrome://inspect/#remote-debugging` and turn on
**"Allow remote debugging for this browser instance"** (one time per browser).

**Important:** every time the receiver connects, Chrome shows an
**"Allow remote debugging?"** dialog — you must click **Allow**. Until you do,
`connectOverCDP` hangs and then times out (the WebSocket connects but waits for
your consent). You'll click Allow once per receiver start (and again after a
reconnect).

Be signed in to gemini.google.com, chatgpt.com, and claude.ai in that browser.
To drive Edge instead of Chrome, set `BROWSER_CHANNEL=msedge`.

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
