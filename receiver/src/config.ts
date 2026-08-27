import dotenv from 'dotenv';

dotenv.config();

export interface Config {
  apiKey: string;
  browserPort: number;
  port: number;
  imageOnlyText: string;
}

function readPort(name: string, fallback: number): number {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    console.error(`${name} must be an integer between 1 and 65535.`);
    process.exit(1);
  }
  return value;
}

export function loadConfig(): Config {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    console.error('API_KEY is required (set it in receiver/.env).');
    process.exit(1);
  }

  return {
    apiKey,
    // Chrome/Edge must be started with the matching --remote-debugging-port.
    browserPort: readPort('BROWSER_PORT', 9222),
    port: readPort('PORT', 5858),
    // Text to attach to image-only payloads (image arrives with no text).
    imageOnlyText: process.env.IMAGE_ONLY_TEXT || '',
  };
}
