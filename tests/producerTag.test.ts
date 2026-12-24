import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_PRODUCER_TAG_SETTINGS as defaults,
  TAG_REFERENCE_PEAK,
  mixCeiling,
  resolveTagPlan,
  samplePeak,
  tagStartTimes,
} from '../src/audio/producerTag.ts';

const tag = { durationSec: 4, peak: 0.25 };
const starts = (settings: Partial<typeof defaults>, beatSec: number, t = tag) => {
  const plan = resolveTagPlan({ ...defaults, ...settings }, t, beatSec);
  return plan && tagStartTimes(plan);
};

test('is enabled by default and plays once at the start', () => {
  assert.equal(defaults.enabled, true);
  assert.deepEqual(starts({}, 180), [0]);
});

test('plays once at the chosen start time', () => {
  assert.deepEqual(starts({ startSec: 12.5 }, 180), [12.5]);
});

test('repeats from the start time until the beat ends, never at or after the end', () => {
  assert.deepEqual(starts({ mode: 'repeat', startSec: 5, intervalSec: 30 }, 95), [5, 35, 65]);
  assert.deepEqual(starts({ mode: 'repeat', startSec: 5, intervalSec: 30 }, 95.1), [5, 35, 65, 95]);
});

test('never repeats faster than the tag length', () => {
  assert.deepEqual(starts({ mode: 'repeat', intervalSec: 1 }, 10), [0, 4, 8]);
});

test('resolves to nothing when the tag should not be heard', () => {
  assert.equal(starts({ enabled: false }, 180), null);
  assert.equal(starts({ volume: 0 }, 180), null);
  assert.equal(starts({ startSec: 180 }, 180), null);
  assert.equal(starts({}, 180, { durationSec: 4, peak: 0 }), null);
});

test('100% volume brings any tag to the same reference peak', () => {
  for (const peak of [0.05, 0.25, 1]) {
    const plan = resolveTagPlan(defaults, { durationSec: 4, peak }, 180)!;
    assert.ok(Math.abs(plan.gain * peak - TAG_REFERENCE_PEAK) < 1e-9);
  }
});

test('limiter ceiling follows the beat peak between -1 dBFS and full scale', () => {
  assert.equal(mixCeiling(0.3), TAG_REFERENCE_PEAK);
  assert.equal(mixCeiling(0.95), 0.95);
  assert.equal(mixCeiling(1.2), 1);
});

test('samplePeak finds the loudest sample across channels', () => {
  const data = [Float32Array.of(0.1, -0.2), Float32Array.of(0.3, -0.75)];
  assert.equal(samplePeak({ numberOfChannels: 2, getChannelData: (c) => data[c] }), 0.75);
});
