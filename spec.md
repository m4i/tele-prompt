# Development Specification: TelePrompt

## 1. Project Overview

A system to seamlessly transfer text and screenshots from any web page into
Generative AI interfaces (Gemini, ChatGPT, Claude).

**"TelePrompt"** has two roles:

- **Sender**: a Chrome extension (and a `send.mjs` CLI) that collects text /
  screenshots and POSTs them to the receiver.
- **Receiver**: a Node process that hosts the upload endpoint and drives an
  **already-running** Chrome/Edge over the Chrome DevTools Protocol (Playwright
  `connectOverCDP`) to auto-fill the AI chat inputs and click send.

```
extension / send.mjs  ──POST /upload──▶  receiver  ──CDP──▶  Gemini/ChatGPT/Claude tabs
```

## 2. Directory Structure (Monorepo)

```text
/tele-prompt
  ├── receiver/            # Receiver (Hono HTTP endpoint + Playwright over CDP)
  │    ├── src/
  │    │    ├── index.ts      # HTTP server (/upload, /health) + delivery queue
  │    │    ├── browser.ts     # connectOverCDP + per-service tab management
  │    │    ├── services.ts     # per-service selectors + fill/send strategy
  │    │    └── config.ts        # .env loading
  │    ├── .env            # API_KEY, PORT, BROWSER_CHANNEL
  │    ├── package.json
  │    ├── README.md       # English
  │    └── tsconfig.json
  ├── extension/           # Chrome Extension (esbuild) — sender only
  │    ├── src/
  │    │    ├── background.ts  # Network proxy, context menu, capture
  │    │    ├── content.ts     # Double-click capture/crop/upload
  │    │    ├── popup.ts       # Opens the options page
  │    │    ├── options.ts     # Settings
  │    │    └── utils.ts
  │    └── public/ ...
  └── send.mjs             # CLI sender (reads receiver/.env)
```

## 3. Tech Stack & Constraints

- **Receiver**: Node.js, tsx, Hono, `playwright-core` 1.60.0.
- **Extension**: TypeScript, esbuild, Manifest V3.
- **Communication**: `fetch` API (extension uploads run in the Background Script).
- **Language Requirement**:
  - **Code Comments**: English only.
  - **README.md**: English only.

## 4. Common Specs: Data & Auth

- **Auth**: HTTP Header `X-Api-Key`.
- **Payload**:
  ```typescript
  interface Payload {
    image?: string; // Base64 Data URL
    text?: string; // Text content
    timestamp: number; // stamped by the receiver on receipt
  }
  ```

## 5. Component: Receiver (`/receiver`)

- **Environment Variables** (`receiver/.env`):
  - `API_KEY`: secret used to validate `X-Api-Key`.
  - `PORT` (default `5858`): HTTP port for `POST /upload`.
  - `BROWSER_CHANNEL` (default `chrome`): channel name (`chrome`, `msedge`, ...) passed to `connectOverCDP`. Playwright resolves it to the running browser's debugging port via its `DevToolsActivePort` file — no port number needed. A CDP URL is also accepted.
  - `IMAGE_ONLY_TEXT` (optional): text attached to image-only payloads (an image arrives with no text). Empty by default.
- **HTTP endpoints**:
  - `POST /upload`: validates `X-Api-Key`, stamps `timestamp`, responds `{ ok: true }` immediately, and queues delivery to the browser tabs.
  - `GET /health`: health check ("OK").
- **Browser connection**:
  - `chromium.connectOverCDP(BROWSER_CHANNEL)` attaches to the user's running
    browser (logged-in sessions preserved). Enable remote debugging once via
    `chrome://inspect/#remote-debugging` → "Allow remote debugging for this
    browser instance" (M144+). Each connection then prompts an
    **"Allow remote debugging?"** dialog that the user must approve, or the
    connection times out.
  - Reconnects transparently if the browser is closed/restarted.
- **Tab management** (`browser.ts`): for each service, reuse an open tab matching
  the host or open a new one and navigate. Managed pages are re-resolved if a
  tab was closed or navigated away.
- **DOM strategy** (`services.ts`, run via `page.evaluate`, ported from the old
  extension receiver):
  - **Gemini**: `div[contenteditable="true"]` → paste image → insert text → wait → click `button.send-button`.
  - **ChatGPT**: `div[contenteditable="true"]` → paste image → insert text → wait → click `#composer-submit-button`.
  - **Claude**: `div[contenteditable="true"]` text insert + image via file input `#chat-input-file-upload-bottom` → wait → click the send button (locale-aware `aria-label`).
- **CORS**: not required (no browser fetches the receiver cross-origin except the
  extension background, which bypasses CORS via `host_permissions`).

## 6. Component: Extension (`/extension`) — Sender Only

**Manifest V3 Settings (`manifest.json`):**

- `permissions`: `contextMenus`, `activeTab`, `storage`
- `host_permissions`: `<all_urls>` (content script + `captureVisibleTab`)
- `action`: `default_popup`: `popup.html` (opens the options page)
- `background`: `service_worker` (`dist/background.js`)
- `content_scripts`: injected on all frames (`all_frames: true`)

**A. Background Script (`background.ts`):**

- Acts as a **Network Proxy** to avoid Mixed Content errors (HTTPS page →
  HTTP localhost) and bypass CORS via `host_permissions`.
- **Message Handlers**:
  - `CMD_UPLOAD`: receives payload, executes `POST /upload`.
  - `CMD_CAPTURE`: executes `chrome.tabs.captureVisibleTab`, returns Base64 image.
- **Context Menu**: created on install; on click, uploads the selected text.

**B. Settings (`options.ts`):** managed via `chrome.storage.sync`:
1. `serverUrl` (Default: `http://localhost:5858` — the receiver)
2. `apiKey` (sent in the `X-Api-Key` header)
3. `targetSelectors`: array of `{ urlPattern, selector }`.

**C. Popup (`popup.ts`):** a single "Open Options" button.

**D. Sender Logic:**

- **Context Menu (Text)**: created in `background.ts`; on click gets the selection and `POST /upload`.
- **Double Click (Image) (`content.ts`)**: listens for `dblclick`, matches `targetSelectors`, captures the visible tab, crops via Canvas, and uploads the image.

## 7. Implementation Tasks

1. Implement Receiver: Hono `/upload` + Playwright CDP connection, tab management, per-service fill/send.
2. Implement Extension sender: background proxy, context menu, capture/crop/upload, options.
3. `send.mjs` CLI sender.
4. Create READMEs (English).
