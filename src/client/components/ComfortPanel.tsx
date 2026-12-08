import { useEffect, useId, useRef } from 'react';
import './comfort.css';

export type ComfortPreferences = {
  mood: 'cozy' | 'classic' | 'focus';
  motion: 'full' | 'calm';
  sound: 'off' | 'gentle';
  music: 'off' | 'ambient';
  volume: number;
};

// eslint-disable-next-line react-refresh/only-export-components
export const DEFAULT_COMFORT: ComfortPreferences = {
  mood: 'cozy',
  motion: 'full',
  sound: 'off',
  music: 'off',
  volume: 0.35,
};

type ComfortPanelProps = {
  open: boolean;
  prefs: ComfortPreferences;
  onChange: (p: ComfortPreferences) => void;
  onClose: () => void;
};

type MoodOption = {
  id: ComfortPreferences['mood'];
  label: string;
  hint: string;
  swatches: readonly string[];
};

const MOODS: readonly MoodOption[] = [
  {
    id: 'cozy',
    label: 'Cozy',
    hint: 'Warm parchment and soft contrast.',
    swatches: ['#f6ecd8', '#e6d2ad', '#7a6252'],
  },
  {
    id: 'classic',
    label: 'Classic',
    hint: 'Higher contrast wood and brass.',
    swatches: ['#5b3620', '#c08a2e', '#f6ecd8'],
  },
  {
    id: 'focus',
    label: 'Focus',
    hint: 'Low decoration, high contrast.',
    swatches: ['#241711', '#f6ecd8', '#c08a2e'],
  },
];

const MOTION_OPTIONS = [
  { value: 'full', label: 'Full' },
  { value: 'calm', label: 'Calm' },
] satisfies ReadonlyArray<{
  value: ComfortPreferences['motion'];
  label: string;
}>;

const SOUND_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'gentle', label: 'Gentle' },
] satisfies ReadonlyArray<{
  value: ComfortPreferences['sound'];
  label: string;
}>;

const MUSIC_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'ambient', label: 'Ambient' },
] satisfies ReadonlyArray<{
  value: ComfortPreferences['music'];
  label: string;
}>;

function percentFromVolume(volume: number): number {
  return Math.round(Math.min(1, Math.max(0, volume)) * 100);
}

export const ComfortPanel = ({
  open,
  prefs,
  onChange,
  onClose,
}: ComfortPanelProps) => {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${id}-title`;
  const subId = `${id}-sub`;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const audioOff = prefs.sound === 'off' && prefs.music === 'off';
  const volume = percentFromVolume(prefs.volume);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    headingRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="mc-sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="mc-sheet mc-sheet--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subId}
      >
        <div className="mc-sheet__head">
          <div className="mc-sheet__heading">
            <p className="mc-kicker">Comfort</p>
            <h2
              className="mc-sheet__title"
              id={titleId}
              ref={headingRef}
              tabIndex={-1}
            >
              Set the room
            </h2>
            <p className="mc-sheet__sub" id={subId}>
              These choices change presentation only — never fairness or
              scores.
            </p>
          </div>
          <button
            type="button"
            className="mc-sheet__close"
            aria-label="Close comfort settings"
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="mc-sheet__body">
          <fieldset className="mc-field">
            <legend className="mc-field__legend">Visual mood</legend>
            <div className="mc-choice-grid">
              {MOODS.map((mood) => {
                const active = prefs.mood === mood.id;
                return (
                  <label
                    key={mood.id}
                    className={`mc-choice${active ? ' mc-choice--active' : ''}`}
                  >
                    <input
                      className="mc-choice__input mc-visually-hidden"
                      type="radio"
                      name={`${id}-mood`}
                      value={mood.id}
                      checked={active}
                      onChange={() =>
                        onChange({ ...prefs, mood: mood.id })
                      }
                    />
                    <span
                      className="mc-choice__swatches"
                      aria-hidden="true"
                    >
                      {mood.swatches.map((swatch) => (
                        <span
                          key={swatch}
                          className="mc-choice__swatch"
                          style={{ backgroundColor: swatch }}
                        />
                      ))}
                    </span>
                    <span className="mc-choice__label">{mood.label}</span>
                    <span className="mc-choice__hint">{mood.hint}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mc-toggle-row">
            <div className="mc-toggle-row__copy">
              <p className="mc-toggle-row__title">Motion</p>
              <p className="mc-note">
                Calm respects your device&apos;s reduced-motion setting.
              </p>
            </div>
            <div className="mc-toggle" role="group" aria-label="Motion">
              {MOTION_OPTIONS.map((option) => {
                const active = prefs.motion === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`mc-toggle__option${active ? ' mc-toggle__option--active' : ''}`}
                    aria-pressed={active}
                    onClick={() =>
                      onChange({ ...prefs, motion: option.value })
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mc-toggle-row">
            <div className="mc-toggle-row__copy">
              <p className="mc-toggle-row__title">Sound</p>
              <p className="mc-note">
                Sound is off until you choose it; nothing autoplays.
              </p>
            </div>
            <div className="mc-toggle" role="group" aria-label="Sound">
              {SOUND_OPTIONS.map((option) => {
                const active = prefs.sound === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`mc-toggle__option${active ? ' mc-toggle__option--active' : ''}`}
                    aria-pressed={active}
                    onClick={() =>
                      onChange({ ...prefs, sound: option.value })
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mc-toggle-row">
            <div className="mc-toggle-row__copy">
              <p className="mc-toggle-row__title">Music</p>
              <p className="mc-note">Ambient music is opt-in and gentle.</p>
            </div>
            <div className="mc-toggle" role="group" aria-label="Music">
              {MUSIC_OPTIONS.map((option) => {
                const active = prefs.music === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`mc-toggle__option${active ? ' mc-toggle__option--active' : ''}`}
                    aria-pressed={active}
                    onClick={() =>
                      onChange({ ...prefs, music: option.value })
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className={`mc-slider${audioOff ? ' mc-slider--disabled' : ''}`}>
            <span className="mc-slider__label">Volume</span>
            <input
              className="mc-slider__input"
              type="range"
              min={0}
              max={100}
              step={1}
              value={volume}
              disabled={audioOff}
              aria-valuetext={`${volume} percent`}
              onChange={(event) =>
                onChange({
                  ...prefs,
                  volume: Number(event.target.value) / 100,
                })
              }
            />
            <output className="mc-slider__value">{volume}%</output>
          </label>

          <details className="mc-why">
            <summary className="mc-why__summary">Why these defaults?</summary>
            <p className="mc-why__text">
              Low-arousal warm palettes keep attention on the caption, not the
              chrome. One primary action and predictable, opt-in audio reduce
              surprise. Motion control and readable type let you stay as long as
              you like.
            </p>
          </details>
        </div>

        <div className="mc-sheet__foot">
          <button
            type="button"
            className="mc-sheet__reset"
            onClick={() => onChange({ ...DEFAULT_COMFORT })}
          >
            Reset to cozy defaults
          </button>
          <button
            type="button"
            className="mc-sheet-btn mc-sheet-btn--primary"
            onClick={onClose}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
