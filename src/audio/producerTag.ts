// Producer tag timing and level. The live preview and the export both build
// their audio from resolveTagPlan(), so they can't disagree about when or how
// loud the tag plays. Kept free of imports and DOM types so the backend and
// the Node test runner can use it directly.

export type ProducerTagMode = 'once' | 'repeat';

export interface ProducerTagSettings {
  enabled: boolean;
  volume: number; // 0..1.5; 1 = tag peak at TAG_REFERENCE_PEAK
  startSec: number;
  mode: ProducerTagMode;
  intervalSec: number; // start-to-start, repeat mode only
}

export const DEFAULT_PRODUCER_TAG_SETTINGS: ProducerTagSettings = {
  enabled: true,
  volume: 1,
  startSec: 0,
  mode: 'once',
  intervalSec: 30,
};

export const MAX_TAG_VOLUME = 1.5;
/** -1 dBFS. Every tag is levelled to this at 100% volume, however quietly it was recorded. */
export const TAG_REFERENCE_PEAK = 10 ** (-1 / 20);
const MIN_INTERVAL_SEC = 1;
// Below this the file is effectively silent; amplifying it would only raise noise.
const SILENCE_PEAK = 1e-4;

/** A fully resolved tag layer: `count` plays, evenly spaced from `startSec`. */
export interface TagPlan {
  startSec: number;
  intervalSec: number;
  count: number;
  /** Linear multiplier applied to the tag's own samples. */
  gain: number;
}

/** Repeats never overlap themselves, so the interval can't be shorter than the tag. */
export function minIntervalSec(tagDurationSec: number): number {
  return Math.max(MIN_INTERVAL_SEC, tagDurationSec);
}

/** Returns null when nothing should be heard (disabled, muted, silent, or starting after the beat ends). */
export function resolveTagPlan(
  settings: ProducerTagSettings,
  tag: { durationSec: number; peak: number },
  beatDurationSec: number,
): TagPlan | null {
  const { enabled, volume, startSec, mode } = settings;
  if (!enabled || volume <= 0 || tag.durationSec <= 0 || tag.peak < SILENCE_PEAK) return null;
  if (startSec < 0 || startSec >= beatDurationSec) return null;

  const intervalSec = Math.max(settings.intervalSec, minIntervalSec(tag.durationSec));
  const count = mode === 'once' ? 1 : Math.ceil((beatDurationSec - startSec) / intervalSec);
  return { startSec, intervalSec, count, gain: (volume * TAG_REFERENCE_PEAK) / tag.peak };
}

export function tagStartTimes(plan: TagPlan): number[] {
  return Array.from({ length: plan.count }, (_, i) => plan.startSec + i * plan.intervalSec);
}

/**
 * Limiter ceiling for the exported mix. Matching the beat's own peak means the
 * limiter only acts where the tag pushes the mix higher than the beat ever goes.
 */
export function mixCeiling(beatPeak: number): number {
  return Math.min(1, Math.max(beatPeak, TAG_REFERENCE_PEAK));
}

export function samplePeak(buffer: { numberOfChannels: number; getChannelData(channel: number): Float32Array }): number {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  }
  return peak;
}
