import { decodeAudioFile } from './audioAnalyzer';
import { samplePeak } from './producerTag';

export interface ProducerTagInfo {
  file: File;
  buffer: AudioBuffer;
  durationSec: number;
  peak: number;
  isDefault: boolean;
}

export async function loadProducerTag(file: File, isDefault = false): Promise<ProducerTagInfo> {
  const buffer = await decodeAudioFile(file);
  return { file, buffer, durationSec: buffer.duration, peak: samplePeak(buffer), isDefault };
}

/**
 * Fetches the private default tag from the local backend. Resolves to null
 * whenever it isn't available: the file is absent on this machine, or this is
 * a static build with no backend (where a host may answer with an HTML page).
 */
export async function loadDefaultProducerTag(): Promise<ProducerTagInfo | null> {
  try {
    const res = await fetch('/api/producer-tag/default');
    if (res.status !== 200 || !res.headers.get('content-type')?.startsWith('audio/')) return null;
    const blob = await res.blob();
    return await loadProducerTag(new File([blob], 'toshi-producer-tag.mp3', { type: blob.type }), true);
  } catch (err) {
    console.warn('Default producer tag could not be loaded:', err);
    return null;
  }
}
