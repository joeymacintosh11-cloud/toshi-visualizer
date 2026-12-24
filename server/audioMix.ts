// Builds the ffmpeg arguments that turn the encoded video and the untouched
// beat (plus, optionally, the producer tag) into the final MP4. Pure, so the
// tests run exactly the command an export runs.
import type { TagPlan } from '../src/audio/producerTag.ts';

export interface TagMixConfig extends TagPlan {
  /** Linear limiter ceiling for the finished mix. */
  ceiling: number;
}

export interface AudioFormat {
  sampleRate: number;
  channels: number;
}

export interface MuxInputs {
  videoPath: string;
  beatPath: string;
  finalPath: string;
  audioBitrate: string;
  tag?: { path: string; mix: TagMixConfig; beatFormat: AudioFormat; tagFormat: AudioFormat } | null;
}

const isNumberIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** Validates the client-supplied mix settings, since they end up inside an ffmpeg filter string. */
export function parseTagMix(raw: unknown): TagMixConfig | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { startSec, intervalSec, count, gain, ceiling } = raw as Partial<TagMixConfig>;
  if (
    !isNumberIn(startSec, 0, 86_400) ||
    !isNumberIn(intervalSec, 1, 86_400) ||
    !isNumberIn(count, 1, 86_400) ||
    !Number.isInteger(count) ||
    !isNumberIn(gain, 0, 100_000) ||
    !isNumberIn(ceiling, 0.0625, 1)
  ) {
    return null;
  }
  return { startSec, intervalSec, count, gain, ceiling };
}

/** Mono is copied to both sides at full level, as browsers do; ffmpeg's own upmix would differ. */
function toStereo({ channels }: AudioFormat): string {
  return channels === 1 ? 'pan=stereo|c0=c0|c1=c0' : 'aformat=channel_layouts=stereo';
}

function buildTagFilter(mix: TagMixConfig, beat: AudioFormat, tag: AudioFormat): string {
  const samples = (sec: number) => Math.round(sec * beat.sampleRate);
  const layer = [toStereo(tag), `aresample=${beat.sampleRate}`, `volume=${mix.gain.toFixed(6)}:precision=float`];
  if (mix.count > 1) {
    const period = samples(mix.intervalSec);
    layer.push(`apad=whole_len=${period}`, `aloop=loop=${mix.count - 1}:size=${period}`);
  }
  layer.push(`adelay=delays=${samples(mix.startSec)}S:all=1`);

  return [
    `[1:a:0]${toStereo(beat)}[beat]`,
    `[2:a:0]${layer.join(',')}[tag]`,
    // normalize=0 keeps the beat at its original level; duration=first keeps its length.
    '[beat][tag]amix=inputs=2:duration=first:normalize=0[mix]',
    // level=0 disables make-up gain; latency=1 removes the limiter's look-ahead delay.
    `[mix]alimiter=limit=${mix.ceiling.toFixed(6)}:level=0:latency=1,aresample=${beat.sampleRate}[out]`,
  ].join(';');
}

export function buildMuxArgs({ videoPath, beatPath, finalPath, audioBitrate, tag }: MuxInputs): string[] {
  return [
    '-y',
    '-i', videoPath,
    '-i', beatPath,
    ...(tag
      ? [
          '-i', tag.path,
          '-filter_complex', buildTagFilter(tag.mix, tag.beatFormat, tag.tagFormat),
          '-map', '0:v:0',
          '-map', '[out]',
        ]
      : []),
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', audioBitrate,
    '-shortest',
    '-movflags', '+faststart',
    finalPath,
  ];
}
