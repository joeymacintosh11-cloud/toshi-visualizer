import { useRef, useState } from 'react';
import { loadDefaultProducerTag, loadProducerTag } from '../../audio/producerTagLoader';
import { MAX_TAG_VOLUME, minIntervalSec, type ProducerTagMode } from '../../audio/producerTag';
import { useToshiStore } from '../../state/store';
import { Section } from './Section';
import { Slider } from './Slider';
import { Toggle } from './Toggle';

const percent = (v: number) => `${Math.round(v * 100)}%`;
const seconds = (v: number) => `${v.toFixed(1)}s`;

/** Producer tag layer: on/off, level, timing, and the audio file itself. */
export function ProducerTagSection() {
  const tag = useToshiStore((s) => s.producerTag);
  const status = useToshiStore((s) => s.producerTagStatus);
  const settings = useToshiStore((s) => s.producerTagSettings);
  const audio = useToshiStore((s) => s.audio);
  const setProducerTag = useToshiStore((s) => s.setProducerTag);
  const setSettings = useToshiStore((s) => s.setProducerTagSettings);

  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Ignores a slow load that finishes after a newer choice.
  const requestIdRef = useRef(0);

  async function handleReplace(file: File | undefined) {
    if (!file) return;
    setError(null);
    const requestId = ++requestIdRef.current;
    try {
      const next = await loadProducerTag(file);
      if (requestIdRef.current === requestId) setProducerTag(next);
    } catch {
      if (requestIdRef.current === requestId) setError('Could not read this audio file. Try a different MP3 or WAV.');
    }
  }

  async function handleUseDefault() {
    setError(null);
    const requestId = ++requestIdRef.current;
    const next = await loadDefaultProducerTag();
    if (requestIdRef.current !== requestId) return;
    if (next) setProducerTag(next);
    else setError('Default tag not found at local-assets/toshi-producer-tag.mp3.');
  }

  const disabled = !settings.enabled;
  const minInterval = Math.ceil(minIntervalSec(tag?.durationSec ?? 0));
  const startsAfterBeat = audio !== null && settings.startSec >= audio.durationSec;

  return (
    <Section title="Producer Tag">
      <Toggle
        label="Enable Producer Tag"
        checked={settings.enabled}
        onChange={(enabled) => setSettings({ enabled })}
      />

      <div className="upload-field">
        <div className="upload-field__row">
          <button type="button" className="btn" onClick={() => inputRef.current?.click()}>
            Replace Tag
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="audio/*,.wav,.mp3"
            hidden
            onChange={(e) => {
              void handleReplace(e.target.files?.[0]);
              e.target.value = ''; // lets the same file be picked again after switching back to the default
            }}
          />
          {tag && (
            <span className="upload-field__meta">
              {tag.isDefault ? 'Toshi default' : tag.file.name} · {seconds(tag.durationSec)}
            </span>
          )}
          {tag && !tag.isDefault && (
            <button type="button" className="btn-icon" onClick={handleUseDefault}>
              Use default
            </button>
          )}
        </div>
        {status === 'loading' && <p className="field-hint">Loading default tag…</p>}
        {status === 'missing' && (
          <p className="field-hint">
            No default tag on this machine. Add local-assets/toshi-producer-tag.mp3 and reload, or choose a file.
          </p>
        )}
        {error && <p className="field-error">{error}</p>}
      </div>

      <Slider
        label="Tag Volume"
        max={MAX_TAG_VOLUME}
        value={settings.volume}
        formatValue={percent}
        disabled={disabled}
        onChange={(volume) => setSettings({ volume })}
      />
      <Slider
        label="Tag Start Time"
        max={audio ? Math.max(0, Math.floor(audio.durationSec * 10) / 10) : 60}
        step={0.1}
        value={settings.startSec}
        formatValue={seconds}
        disabled={disabled}
        onChange={(startSec) => setSettings({ startSec })}
      />
      {settings.enabled && startsAfterBeat && (
        <p className="field-error">The start time is at or past the end of the beat, so the tag won't play.</p>
      )}

      <label className="text-field">
        <span className="text-field__label">Tag Playback</span>
        <select
          value={settings.mode}
          disabled={disabled}
          onChange={(e) => setSettings({ mode: e.target.value as ProducerTagMode })}
        >
          <option value="once">Play once</option>
          <option value="repeat">Repeat</option>
        </select>
      </label>
      {settings.mode === 'repeat' && (
        <Slider
          label="Repeat Every"
          min={minInterval}
          max={Math.max(120, minInterval)}
          step={1}
          value={Math.max(settings.intervalSec, minInterval)}
          formatValue={(v) => `${v}s`}
          disabled={disabled}
          onChange={(intervalSec) => setSettings({ intervalSec })}
        />
      )}
    </Section>
  );
}
