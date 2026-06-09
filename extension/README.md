# TelePrompt Chrome Extension

Chrome extension that collects text or screenshots from any page and sends them
to the TelePrompt receiver. Sender only — auto-filling the AI chat inputs is
handled by the `receiver/` process (Playwright over CDP).

## Build

```bash
npm install
npm run build
```

This bundles scripts into `public/dist`. Load the unpacked extension from the `extension/public` folder in Chrome.

## Features

- Background proxy to call the receiver with CORS bypass (via `host_permissions`).
- Context menu: select text → send to the receiver.
- Double-click target element → capture, crop, and send a screenshot (runs in all frames).
- Options page to configure receiver URL, API key, and target selectors.

## Default Settings

- Receiver URL: `http://localhost:5858`
- Target selectors: `https://github.com/m4i/tele-prompt/blob/main/sample.md` with selector `article.markdown-body > div`

Set your API key in the options page; it is sent as `X-Api-Key`. Adjust target selectors to your own pages as needed.
