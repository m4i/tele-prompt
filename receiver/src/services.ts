import type { Locator, Page } from 'playwright-core';
import { writeTempPng } from './tempImage';

export interface Payload {
  image?: string; // Base64 data URL
  text?: string;
  timestamp: number;
}

export type Service = 'gemini' | 'chatgpt' | 'claude';

type ImageStrategy = { mode: 'paste' } | { mode: 'fileInput'; selectors: string[] };

export interface ServiceConfig {
  hostname: string;
  url: string;
  editor: string; // contenteditable target
  sendButtons: string[]; // tried in order
  image: ImageStrategy;
}

// Selectors verified against the live sites (Japanese UI locale). aria-labels
// are locale-dependent; English/structural fallbacks are included where known.
export const SERVICES: Record<Service, ServiceConfig> = {
  gemini: {
    hostname: 'gemini.google.com',
    url: 'https://gemini.google.com/app',
    editor: 'div.ql-editor[contenteditable="true"]',
    sendButtons: [
      'button[aria-label="プロンプトを送信"]',
      'button[aria-label="Send message"]',
      'button[aria-label*="送信"]',
    ],
    // Gemini exposes no persistent file input; paste the image instead.
    image: { mode: 'paste' },
  },
  chatgpt: {
    hostname: 'chatgpt.com',
    url: 'https://chatgpt.com/',
    editor: '#prompt-textarea, [contenteditable="true"][data-composer-markdown]',
    sendButtons: [
      'button[data-testid="send-button"]',
      '#composer-submit-button',
      'button[aria-label="Send prompt"]',
      'button[type="submit"][aria-label="Send"]',
      'button[type="submit"][aria-label="送信"]',
    ],
    image: {
      mode: 'fileInput',
      selectors: [
        'input#upload-photos',
        'input[type="file"][aria-label="Attach photos"]',
        'input[type="file"][accept*="image"]:not([capture])',
        'input[type="file"]:not([capture])',
      ],
    },
  },
  claude: {
    hostname: 'claude.ai',
    url: 'https://claude.ai/new',
    editor: '[contenteditable="true"][data-testid="chat-input"]',
    sendButtons: [
      'button[aria-label="メッセージを送信"]',
      'button[aria-label="Send message"]',
      'button[aria-label*="送信"]',
    ],
    image: {
      mode: 'fileInput',
      selectors: [
        'input#chat-input-file-upload-onpage',
        'input#chat-input-file-upload-bottom',
        'input[type="file"]',
      ],
    },
  },
};

// While a response is streaming — or the tab is stuck ("doesn't come back") —
// the send button is replaced by a stop button. In the Japanese UI its
// aria-label contains "停止" (ChatGPT: "ストリーミングの停止", Gemini: "回答を
// 停止", Claude: "応答を停止"); ChatGPT also exposes a stable data-testid. None
// of these are present once the tab is idle and ready to send.
const STOP_BUTTON_SELECTOR =
  'button[data-testid="stop-button"], button[aria-label*="停止"], button[aria-label*="Stop"]';

// Reset the tab if busy, attach the image and/or type the text, then send.
export async function applyPayload(page: Page, config: ServiceConfig, payload: Payload): Promise<void> {
  const cleanups: Array<() => Promise<void>> = [];

  try {
    // If the previous response is still streaming or the tab is stuck, reload to
    // reset the composer before sending. A persisted conversation reloads at the
    // same URL (context kept); an unpersisted hung chat becomes a new session.
    await resetIfBusy(page, config);

    if (payload.image) {
      if (config.image.mode === 'fileInput') {
        const input = await firstExisting(page, config.image.selectors);
        if (input) {
          const { path, cleanup } = await writeTempPng(payload.image);
          cleanups.push(cleanup);
          await input.setInputFiles(path);
        } else {
          console.warn(`${config.hostname}: no file input found; image not attached`);
        }
      } else {
        await pasteImage(page, config.editor, payload.image);
      }
      // Let the upload start/settle before typing and sending.
      await page.waitForTimeout(3500);
    }

    if (payload.text) {
      await typeText(page, config.editor, payload.text);
    }

    // Poll for an enabled send button (it stays disabled while uploading).
    await clickSend(page, config.sendButtons, payload.image ? 15000 : 8000);
  } finally {
    await Promise.allSettled(cleanups.map((c) => c()));
  }
}

// Type into the rich contenteditable with real key events (pressSequentially):
// this updates the editor's framework model so the send button enables, which a
// synthetic value-set would not. Newlines are sent as Shift+Enter so multi-line
// text does not submit early.
async function typeText(page: Page, editorSelector: string, text: string): Promise<void> {
  const editor = page.locator(editorSelector).first();
  await editor.click();
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) await page.keyboard.press('Shift+Enter');
    if (lines[i]) await editor.pressSequentially(lines[i]);
  }
}

// Paste an image into the editor. Build the File from Base64 with atob (no
// fetch) to avoid Content-Security-Policy connect-src restrictions.
async function pasteImage(page: Page, editorSelector: string, dataUrl: string): Promise<void> {
  await page.locator(editorSelector).first().click();
  await page.evaluate(
    ({ selector, url }) => {
      const [meta, b64] = url.split(',');
      const mime = (meta.match(/data:(.*?);/) || [])[1] || 'image/png';
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const file = new File([bytes], `teleprompt-${Date.now()}.png`, { type: mime });
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      const target = document.querySelector(selector) as HTMLElement | null;
      target?.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: dataTransfer, bubbles: true, cancelable: true })
      );
    },
    { selector: editorSelector, url: dataUrl }
  );
}

// If the tab is busy (a response is streaming) or stuck (the stop button may be
// present but disabled, so it cannot be clicked), reload to reset the composer,
// then wait for the editor to be ready. No-op when the tab is idle.
//
// Reloading the current URL preserves a persisted conversation (it reloads at
// the same /app/<id> URL); a hung chat that never completed was never saved
// server-side, so it reloads into a fresh session — acceptable for that case.
async function resetIfBusy(page: Page, config: ServiceConfig): Promise<void> {
  if ((await page.locator(STOP_BUTTON_SELECTOR).count()) === 0) return;

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page
    .locator(config.editor)
    .first()
    .waitFor({ state: 'visible', timeout: 20000 })
    .catch(() => {});
  await page.waitForTimeout(1500);
}

async function firstExisting(page: Page, selectors: string[]): Promise<Locator | null> {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if ((await locator.count()) > 0) return locator;
  }
  return null;
}

// Poll for a visible, enabled send button (it stays disabled while an image
// uploads), click it, and fall back to Enter if it never becomes ready.
async function clickSend(page: Page, selectors: string[], timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const button = page.locator(selector).first();
      try {
        if ((await button.count()) > 0 && (await button.isVisible()) && (await button.isEnabled())) {
          await button.click({ timeout: 2000 });
          return;
        }
      } catch {
        // Disabled or detached between checks; keep polling.
      }
    }
    await page.waitForTimeout(300);
  }
  console.warn('Send button never became ready; pressing Enter as a fallback:', selectors);
  await page.keyboard.press('Enter');
}
