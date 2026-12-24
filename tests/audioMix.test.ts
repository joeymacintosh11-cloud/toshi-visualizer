// Runs the real export mux command through ffmpeg on generated tones: the
// beat is 200 Hz, the tag 3 kHz, so filtering separates them again afterwards.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { buildMuxArgs, parseTagMix, type TagMixConfig } from '../server/audioMix.ts';
import { DEFAULT_PRODUCER_TAG_SETTINGS, mixCeiling, resolveTagPlan, tagStartTimes } from '../src/audio/producerTag.ts';

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const skip = spawnSync(FFMPEG, ['-version']).status !== 0 && 'ffmpeg is not installed';
const RATE = 48_000;
const BEAT_SEC = 10;
const TAG_SEC = 0.5;

let dir = '';
const file = (name: string) => join(dir, name);

function ffmpeg(...args: string[]): Buffer {
  const result = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args], { maxBuffer: 1 << 28 });
  assert.equal(result.status, 0, result.stderr.toString());
  return result.stdout;
}

function tone(name: string, hz: number, sec: number, peak: number, rate: number, channels: number) {
  const channel = `${peak}*sin(2*PI*${hz}*t)`;
  ffmpeg('-f', 'lavfi', '-i', `aevalsrc=${Array(channels).fill(channel).join('|')}:s=${rate}:d=${sec}`, '-c:a', 'pcm_f32le', file(name));
}

/** Decodes a file's left channel to float samples, optionally filtered. */
function samples(name: string, filter = 'anull'): Float32Array {
  const raw = ffmpeg('-i', file(name), '-map', '0:a:0', '-af', `${filter},pan=mono|c0=c0`, '-ar', String(RATE), '-f', 'f32le', '-');
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

const peakOf = (data: Float32Array) => data.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

/** Start times of every separate burst of tag tone. */
function tagBursts(name: string): number[] {
  const data = samples(name, 'highpass=f=1500,highpass=f=1500,highpass=f=1500');
  const bursts: number[] = [];
  let lastLoud = -Infinity;
  data.forEach((v, i) => {
    if (Math.abs(v) < 0.15) return;
    if (i - lastLoud > RATE * 0.05) bursts.push(i / RATE);
    lastLoud = i;
  });
  return bursts;
}

function mux(out: string, beat: string, options: { mix: TagMixConfig; beatRate?: number; beatChannels?: number } | null) {
  ffmpeg(
    ...buildMuxArgs({
      videoPath: file('video.mp4'),
      beatPath: file(beat),
      finalPath: file(out),
      audioBitrate: '320k',
      tag: options && {
        path: file('tag.wav'),
        mix: options.mix,
        beatFormat: { sampleRate: options.beatRate ?? RATE, channels: options.beatChannels ?? 2 },
        tagFormat: { sampleRate: RATE, channels: 1 },
      },
    }).slice(1),
  );
}

function mixFor(settings: Partial<typeof DEFAULT_PRODUCER_TAG_SETTINGS>, beatPeak: number): TagMixConfig {
  const plan = resolveTagPlan({ ...DEFAULT_PRODUCER_TAG_SETTINGS, ...settings }, { durationSec: TAG_SEC, peak: 0.1 }, BEAT_SEC)!;
  return { ...plan, ceiling: mixCeiling(beatPeak) };
}

before(() => {
  if (skip) return;
  dir = mkdtempSync(join(tmpdir(), 'toshi-mix-'));
  ffmpeg('-f', 'lavfi', '-i', `color=black:s=64x64:r=30:d=${BEAT_SEC}`, '-pix_fmt', 'yuv420p', file('video.mp4'));
  tone('beat.wav', 200, BEAT_SEC, 0.3, RATE, 2);
  tone('loud.wav', 200, BEAT_SEC, 0.98, RATE, 2);
  tone('mono44.wav', 200, BEAT_SEC, 0.3, 44_100, 1);
  tone('tag.wav', 3000, TAG_SEC, 0.1, RATE, 1);
});
after(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test('repeating tag lands exactly on the preview schedule, once per slot', { skip }, () => {
  const mix = mixFor({ mode: 'repeat', startSec: 1.25, intervalSec: 3 }, 0.3);
  mux('repeat.mp4', 'beat.wav', { mix });
  const found = tagBursts('repeat.mp4');
  const expected = tagStartTimes(mix);
  assert.deepEqual(expected, [1.25, 4.25, 7.25]);
  assert.equal(found.length, expected.length, `bursts at ${found}`);
  found.forEach((t, i) => assert.ok(Math.abs(t - expected[i]) < 0.005, `${t} vs ${expected[i]}`));
});

test('keeps the beat length and level, even when the tag runs past the end', { skip }, () => {
  mux('plain.mp4', 'beat.wav', null);
  mux('late.mp4', 'beat.wav', { mix: mixFor({ startSec: 9.8 }, 0.3) });
  const plain = samples('plain.mp4');
  const tagged = samples('late.mp4');
  assert.ok(Math.abs(plain.length - tagged.length) <= 1024, `${plain.length} vs ${tagged.length}`);
  assert.equal(tagBursts('late.mp4').length, 1);
  const untouched = (d: Float32Array) => peakOf(d.subarray(RATE, 9 * RATE));
  assert.ok(Math.abs(untouched(plain) - untouched(tagged)) < 0.005);
});

test('does not clip with a loud beat and maximum tag volume', { skip }, () => {
  mux('loud.mp4', 'loud.wav', { mix: mixFor({ volume: 1.5, startSec: 2 }, 0.98) });
  const data = samples('loud.mp4');
  assert.ok(peakOf(data) <= 1, `peak ${peakOf(data)}`);
  assert.equal(tagBursts('loud.mp4').length, 1);
  assert.ok(peakOf(data.subarray(5 * RATE, 9 * RATE)) > 0.96, 'beat outside the tag keeps its level');
});

test('handles a mono 44.1 kHz beat with a 48 kHz tag', { skip }, () => {
  mux('mono.mp4', 'mono44.wav', { mix: mixFor({ startSec: 3 }, 0.3), beatRate: 44_100, beatChannels: 1 });
  const [start, ...extra] = tagBursts('mono.mp4');
  assert.ok(Math.abs(start - 3) < 0.005, `${start}`);
  assert.equal(extra.length, 0);
  assert.ok(Math.abs(peakOf(samples('mono.mp4').subarray(5 * RATE, 9 * RATE)) - 0.3) < 0.01, 'beat level unchanged');
});

test('an untagged export uses the original command', () => {
  assert.deepEqual(buildMuxArgs({ videoPath: 'v', beatPath: 'b', finalPath: 'f', audioBitrate: '320k' }), [
    '-y', '-i', 'v', '-i', 'b', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-shortest', '-movflags', '+faststart', 'f',
  ]);
});

test('rejects malformed mix settings before they reach ffmpeg', () => {
  const valid = { startSec: 0, intervalSec: 30, count: 1, gain: 2, ceiling: 0.9 };
  assert.deepEqual(parseTagMix(valid), valid);
  for (const bad of [null, 'x', { ...valid, gain: '1;[x]' }, { ...valid, startSec: -1 }, { ...valid, count: 1.5 }, { ...valid, ceiling: 2 }]) {
    assert.equal(parseTagMix(bad), null);
  }
});
