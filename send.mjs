#!/usr/bin/env node
// Send a file directly to the TelePrompt receiver (bypassing the extension).
//
// Usage:
//   ./send.mjs <file> [text]
//   node send.mjs <file> [text]
//
// - Image files (by extension) are sent as a Base64 data URL in `image`.
//   An optional second argument is sent alongside as `text`.
// - Any other file is read as UTF-8 and sent as `text`.
//
// Config is read from receiver/.env (API_KEY, PORT) and can be overridden via
// the API_KEY / PORT / SERVER_URL environment variables.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';

const scriptDir = dirname(fileURLToPath(import.meta.url));

const IMAGE_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
};

async function loadEnv(path) {
  try {
    const raw = await readFile(path, 'utf8');
    const env = {};
    for (const line of raw.split('\n')) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    return env;
  } catch {
    return {};
  }
}

const [file, text] = process.argv.slice(2);
if (!file) {
  console.error('Usage: ./send.mjs <file> [text]');
  process.exit(1);
}

const env = await loadEnv(join(scriptDir, 'receiver', '.env'));
const apiKey = process.env.API_KEY || env.API_KEY;
const port = process.env.PORT || env.PORT || 5858;
const serverUrl = process.env.SERVER_URL || `http://localhost:${port}`;

if (!apiKey) {
  console.error('API_KEY not found (set it in receiver/.env or as an env var).');
  process.exit(1);
}

const ext = extname(file).toLowerCase();
const payload = {};

try {
  if (IMAGE_MIME[ext]) {
    const buf = await readFile(file);
    payload.image = `data:${IMAGE_MIME[ext]};base64,${buf.toString('base64')}`;
    if (text) payload.text = text;
  } else {
    payload.text = await readFile(file, 'utf8');
  }
} catch (err) {
  console.error(`Failed to read file: ${err.message}`);
  process.exit(1);
}

let res;
try {
  res = await fetch(`${serverUrl}/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
    body: JSON.stringify(payload),
  });
} catch (err) {
  console.error(`Request failed (is the server running at ${serverUrl}?): ${err.message}`);
  process.exit(1);
}

if (!res.ok) {
  console.error(`Server returned ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const kind = payload.image ? 'image' + (payload.text ? '+text' : '') : 'text';
console.log(`Sent ${kind} (${file}) to ${serverUrl}/upload`);
