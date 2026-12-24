import { tagStartTimes, type TagPlan } from './producerTag';

export interface TagPlayback {
  buffer: AudioBuffer;
  plan: TagPlan;
}

const START_EVENTS = ['playing', 'seeked'];
const STOP_EVENTS = ['pause', 'waiting', 'seeking', 'ended', 'emptied'];

/**
 * Plays the producer tag alongside the beat in the live preview, as its own
 * layer. Every start, seek or settings change cancels whatever was scheduled
 * before scheduling again from the beat's current position, so plays never stack.
 */
export class ProducerTagPlayer {
  private ctx: BaseAudioContext;
  private beat: HTMLAudioElement;
  private getPlayback: () => TagPlayback | null;
  private gainNode: GainNode;
  private sources: AudioBufferSourceNode[] = [];

  constructor(output: AudioNode, beat: HTMLAudioElement, getPlayback: () => TagPlayback | null) {
    this.ctx = output.context;
    this.beat = beat;
    this.getPlayback = getPlayback;
    this.gainNode = this.ctx.createGain();
    this.gainNode.connect(output);
    for (const e of START_EVENTS) beat.addEventListener(e, this.sync);
    for (const e of STOP_EVENTS) beat.addEventListener(e, this.stop);
  }

  /** Re-reads the current tag and settings, and reschedules if the beat is playing. */
  sync = (): void => {
    this.stop();
    if (this.beat.paused || this.beat.ended || this.beat.seeking) return;
    const playback = this.getPlayback();
    if (!playback) return;

    const { buffer, plan } = playback;
    this.gainNode.gain.value = plan.gain;
    const now = this.ctx.currentTime;
    const position = this.beat.currentTime;
    for (const start of tagStartTimes(plan)) {
      if (start + buffer.duration <= position) continue;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.gainNode);
      if (start >= position) source.start(now + start - position);
      else source.start(now, position - start);
      this.sources.push(source);
    }
  };

  /** Volume changes don't need rescheduling, so dragging the slider stays smooth. */
  updateGain(): void {
    this.gainNode.gain.value = this.getPlayback()?.plan.gain ?? 0;
  }

  private stop = (): void => {
    for (const source of this.sources) {
      source.stop();
      source.disconnect();
    }
    this.sources = [];
  };

  dispose(): void {
    for (const e of START_EVENTS) this.beat.removeEventListener(e, this.sync);
    for (const e of STOP_EVENTS) this.beat.removeEventListener(e, this.stop);
    this.stop();
    this.gainNode.disconnect();
  }
}
