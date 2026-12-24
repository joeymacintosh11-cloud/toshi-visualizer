// The repo is public and public/ is copied into every build, so no audio may
// be tracked by git or placed there.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { resolveConfig } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = /\.(mp3|wav|flac|m4a|aac|ogg|aiff?)$/i;
const git = (...args: string[]) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
const skip = git('rev-parse', '--git-dir').status !== 0 && 'not a git checkout';

test('no audio file is tracked by git', { skip }, () => {
  assert.deepEqual(git('ls-files').stdout.split('\n').filter((f) => AUDIO.test(f)), []);
});

test('the producer tag path is gitignored', { skip }, () => {
  for (const path of ['local-assets/toshi-producer-tag.mp3', 'public/audio/toshi-producer-tag.mp3']) {
    assert.equal(git('check-ignore', '-q', path).status, 0, path);
  }
});

test('no audio file sits in public/, where builds would publish it', () => {
  const files = readdirSync(join(root, 'public'), { recursive: true }).map(String);
  assert.deepEqual(files.filter((f) => AUDIO.test(f)), []);
});

test("the dev server refuses direct access to the tag, and keeps Vite's default protections", async () => {
  const denied = async (configFile: string | false) =>
    (await resolveConfig({ root, configFile, logLevel: 'silent' }, 'serve')).server.fs.deny;
  const ours = await denied(join(root, 'vite.config.ts'));
  assert.ok(ours.includes('**/local-assets/**'));
  assert.deepEqual((await denied(false)).filter((pattern) => !ours.includes(pattern)), []);
});
