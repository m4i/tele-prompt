import dotenv from 'dotenv';

dotenv.config();

export interface Config {
  apiKey: string;
  browserChannel: string;
  port: number;
  imageOnlyText: string;
}

export function loadConfig(): Config {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    console.error('API_KEY is required (set it in receiver/.env).');
    process.exit(1);
  }

  return {
    apiKey,
    // Passed to chromium.connectOverCDP(): a channel name (chrome, msedge,
    // chrome-beta, ...) auto-discovers the running browser's debugging port via
    // its DevToolsActivePort file — no port needed. A CDP URL also works.
    browserChannel: process.env.BROWSER_CHANNEL || 'chrome',
    port: Number(process.env.PORT) || 5858,
    // Text to attach to image-only payloads (image arrives with no text).
    imageOnlyText: process.env.IMAGE_ONLY_TEXT || '',
  };
}
