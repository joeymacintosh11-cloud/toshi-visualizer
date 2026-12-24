// Serves the private default producer tag to the local app. The file lives in
// the gitignored local-assets/ folder rather than public/, so it is neither
// committed nor copied into dist/ by `vite build`.
import express from 'express';
import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL_ASSETS_DIR } from './tempStorage.js';

const DEFAULT_TAG_PATH = join(LOCAL_ASSETS_DIR, 'toshi-producer-tag.mp3');

export const producerTagRouter = express.Router();

producerTagRouter.get('/producer-tag/default', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!existsSync(DEFAULT_TAG_PATH)) {
    res.status(204).end(); // a normal state on a fresh clone, not an error
    return;
  }
  res.setHeader('Content-Type', 'audio/mpeg');
  const stream = createReadStream(DEFAULT_TAG_PATH);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
});
