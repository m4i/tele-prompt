import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { loadConfig } from './config';
import { connectBrowser, ensurePages, getContext } from './browser';
import { applyPayload, SERVICES, type Payload, type Service } from './services';

const config = loadConfig();

const pages = new Map<Service, Page>();
let browser: Browser | null = null;
let context: BrowserContext | null = null;

// Connect to the running browser lazily and reuse the connection. Reconnects
// transparently if the browser was closed/restarted.
async function ensureConnection(): Promise<BrowserContext> {
  if (browser && context) return context;

  browser = await connectBrowser(config.browserChannel);
  context = getContext(browser);
  browser.on('disconnected', () => {
    console.warn('Browser disconnected; will reconnect on next upload.');
    browser = null;
    context = null;
    pages.clear();
  });
  console.log(`Connected to browser (channel: ${config.browserChannel})`);
  return context;
}

async function deliver(payload: Payload): Promise<void> {
  const ctx = await ensureConnection();
  await ensurePages(ctx, pages);

  const services = Object.keys(SERVICES) as Service[];
  const results = await Promise.allSettled(
    services.map((service) => {
      const page = pages.get(service);
      return page ? applyPayload(page, SERVICES[service], payload) : Promise.resolve();
    })
  );
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.error(`Delivery to ${services[index]} failed:`, result.reason);
    }
  });
}

// Serialize deliveries so overlapping uploads never drive the tabs at once.
let queue: Promise<void> = Promise.resolve();
function enqueueDelivery(payload: Payload): void {
  queue = queue
    .then(() => deliver(payload))
    .catch((error) => console.error('Delivery failed:', error));
}

const app = new Hono();

app.get('/health', (c) => c.text('OK'));

app.post('/upload', async (c) => {
  if (c.req.header('X-Api-Key') !== config.apiKey) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  let body: Payload;
  try {
    body = await c.req.json<Payload>();
  } catch (error) {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  // For image-only payloads, fall back to the configured default text.
  let text = body.text;
  if (config.imageOnlyText && body.image && !text) {
    text = config.imageOnlyText;
  }

  const payload: Payload = {
    image: body.image,
    text,
    timestamp: Date.now(),
  };

  // Respond immediately; post to the browser tabs in the background.
  enqueueDelivery(payload);
  return c.json({ ok: true });
});

// Connect and open one tab per service at startup, retrying until the browser
// is reachable (e.g. until remote debugging is enabled / the browser is opened).
async function prepareTabs(): Promise<void> {
  try {
    const ctx = await ensureConnection();
    await ensurePages(ctx, pages);
    console.log('Ready: opened/resolved tabs for Gemini, ChatGPT, Claude.');
  } catch (error) {
    console.warn(
      `Cannot reach the "${config.browserChannel}" browser yet — open it and ` +
        `enable chrome://inspect/#remote-debugging ("Allow remote debugging for ` +
        `this browser instance"). Retrying in 3s. [${(error as Error).message}]`
    );
    setTimeout(prepareTabs, 3000);
  }
}
void prepareTabs();

serve({ fetch: app.fetch, port: config.port });
console.log(`TelePrompt receiver listening on http://localhost:${config.port}`);

const shutdown = async () => {
  // Detaches the CDP connection; does NOT close the user's real browser.
  try {
    if (browser) await browser.close();
  } catch {
    // ignore
  }
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
