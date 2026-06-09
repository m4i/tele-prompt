import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { SERVICES, type Service, type ServiceConfig } from './services';

// Connect to an already-running Chrome/Edge over the Chrome DevTools Protocol.
// `target` is a channel name (chrome, msedge, ...) — Playwright reads the
// browser's DevToolsActivePort file to find the port automatically — or a CDP
// URL. Enable debugging via chrome://inspect/#remote-debugging ("Allow remote
// debugging for this browser instance") on Chrome M144+.
export async function connectBrowser(target: string): Promise<Browser> {
  return chromium.connectOverCDP(target);
}

// The connected browser surfaces the user's real, logged-in tabs under its
// first (default) context. Throw if there is none (no window open) rather than
// creating a fresh, logged-out context.
export function getContext(browser: Browser): BrowserContext {
  const context = browser.contexts()[0];
  if (!context) {
    throw new Error('No browser context found over CDP (is a window open?).');
  }
  return context;
}

function hostnameMatches(url: string, hostname: string): boolean {
  try {
    return new URL(url).hostname.endsWith(hostname);
  } catch {
    return false;
  }
}

// Find an existing tab for the service (reusing the logged-in session) or open
// a new one and navigate to it.
async function getOrOpenServicePage(context: BrowserContext, config: ServiceConfig): Promise<Page> {
  let page: Page | undefined;
  for (const candidate of context.pages()) {
    if (!candidate.isClosed() && hostnameMatches(candidate.url(), config.hostname)) {
      page = candidate;
      break;
    }
  }

  if (!page) {
    page = await context.newPage();
    await page.goto(config.url, { waitUntil: 'domcontentloaded' });
  }

  // Stop Playwright from forcing prefers-color-scheme: light, so the tab keeps
  // the system theme (e.g. dark mode) like a normal browser tab.
  await page.emulateMedia({ colorScheme: null });
  return page;
}

// Resolve one managed page per service, reusing previously resolved pages when
// they are still open and still on the service's host.
export async function ensurePages(
  context: BrowserContext,
  pages: Map<Service, Page>
): Promise<Map<Service, Page>> {
  for (const service of Object.keys(SERVICES) as Service[]) {
    const config = SERVICES[service];
    const existing = pages.get(service);
    const stillValid =
      existing && !existing.isClosed() && hostnameMatches(existing.url(), config.hostname);

    if (!stillValid) {
      pages.set(service, await getOrOpenServicePage(context, config));
    }
  }
  return pages;
}
