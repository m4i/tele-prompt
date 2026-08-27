# TelePrompt

Seamlessly send text and screenshots between pages and auto-fill AI chat inputs (Gemini, ChatGPT, Claude).

## Architecture

```
[sender]                         [receiver]
extension  ──POST /upload──▶  receiver (HTTP endpoint + Playwright)
 or send.mjs                        │ connectOverCDP (localhost port)
                                    ▼
                          already-running Chrome:
                          Gemini / ChatGPT / Claude tabs
```

The **sender** (Chrome extension or `send.mjs`) POSTs a payload to the **receiver**.
The receiver is a Node process that hosts `POST /upload`, then drives your
**already-running** Chrome over the Chrome DevTools Protocol (Playwright
`connectOverCDP`) to type the text / attach the image and click send in the
Gemini, ChatGPT, and Claude tabs.

## Structure

- `receiver/` – Node + tsx process. Hosts `POST /upload` / `GET /health` (with `X-Api-Key` auth, default port `5858`), connects to a running browser via CDP, and posts each payload into the AI chat tabs. Uses `playwright-core` 1.60.0.
- `extension/` – Chrome extension (Manifest V3 + esbuild). Sender only: context-menu text upload and double-click screenshot capture.
- `send.mjs` – CLI sender. Reads a file and POSTs it to the receiver.

## Setup

### Receiver

1. `cd receiver`
2. `npm install`
3. Set `API_KEY` in `.env`. Optional: adjust `PORT` (default `5858`) and `BROWSER_PORT` (default `9222`).
4. Start Chrome/Edge with `--remote-debugging-port=9222` and a dedicated `--user-data-dir`, then sign in to gemini.google.com, chatgpt.com, and claude.ai. See [receiver/README.md](receiver/README.md) for launch commands.
5. Run `npm run dev` or `npm start`. The receiver connects directly to `http://127.0.0.1:9222`, then opens/reuses one tab per service and waits for uploads.

### Extension

1. `cd extension`
2. `npm install`
3. `npm run build` (outputs to `public/dist`).
4. Load unpacked extension from `extension/public` in Chrome.
5. Open the options page to set the receiver URL/API key and adjust target selectors if needed.
- Default target selector points to the sample prompts page in this repo (`sample.md` on GitHub, selector `article.markdown-body > div`). Update to your own targets as needed.

## Usage

- **Sender**
  - Context menu on selected text → uploads payload.
  - Double-click a configured element → captures visible tab, crops to the element, and uploads image.
  - Or from the CLI: `./send.mjs <file> [text]` (reads `receiver/.env` for `API_KEY`/`PORT`).
- **Receiver**
  - Runs continuously. On each upload it inserts the text, attaches the image (pasted for Gemini/ChatGPT, file input for Claude), waits briefly, and clicks send in all three tabs.

Payload format:

```ts
interface Payload {
  image?: string; // Base64 data URL
  text?: string;  // Text content
  timestamp: number; // set by the receiver on receipt
}
```

Auth header: `X-Api-Key` must match the receiver `.env` value.
