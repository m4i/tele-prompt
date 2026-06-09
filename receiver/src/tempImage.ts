import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Decode a Base64 data URL to a temp PNG file for setInputFiles(). The caller
// must run cleanup() once the upload has been consumed by the page.
export async function writeTempPng(dataUrl: string): Promise<{ path: string; cleanup: () => Promise<void> }> {
  const match = /^data:(.+?);base64,(.*)$/s.exec(dataUrl);
  if (!match) throw new Error('Unsupported image data URL');

  const buffer = Buffer.from(match[2], 'base64');
  const dir = await mkdtemp(join(tmpdir(), 'teleprompt-'));
  const path = join(dir, 'image.png');
  await writeFile(path, buffer);

  return {
    path,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}
