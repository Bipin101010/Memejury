import { useCallback, useEffect, useState, type SetStateAction } from 'react';
import {
  DEFAULT_COMFORT,
  type ComfortPreferences,
} from '../components/ComfortPanel';

const STORAGE_KEY = 'memecourt:comfort:v1';

type PreferenceAction = SetStateAction<ComfortPreferences>;

export type UsePreferencesResult = {
  prefs: ComfortPreferences;
  setPrefs: (action: PreferenceAction) => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_COMFORT.volume;
  }
  return Math.min(1, Math.max(0, value));
}

function isMood(value: unknown): value is ComfortPreferences['mood'] {
  return value === 'cozy' || value === 'classic' || value === 'focus';
}

function isMotion(value: unknown): value is ComfortPreferences['motion'] {
  return value === 'full' || value === 'calm';
}

function isSound(value: unknown): value is ComfortPreferences['sound'] {
  return value === 'off' || value === 'gentle';
}

function isMusic(value: unknown): value is ComfortPreferences['music'] {
  return value === 'off' || value === 'ambient';
}

function normalize(value: unknown): ComfortPreferences {
  const candidate = isRecord(value) ? value : {};
  return {
    mood: isMood(candidate.mood) ? candidate.mood : DEFAULT_COMFORT.mood,
    motion: isMotion(candidate.motion)
      ? candidate.motion
      : DEFAULT_COMFORT.motion,
    sound: isSound(candidate.sound) ? candidate.sound : DEFAULT_COMFORT.sound,
    music: isMusic(candidate.music) ? candidate.music : DEFAULT_COMFORT.music,
    volume:
      typeof candidate.volume === 'number'
        ? clampVolume(candidate.volume)
        : DEFAULT_COMFORT.volume,
  };
}

function readPreferences(): ComfortPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_COMFORT };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return { ...DEFAULT_COMFORT };
    }
    return normalize(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_COMFORT };
  }
}

export function usePreferences(): UsePreferencesResult {
  const [prefs, setState] = useState<ComfortPreferences>(readPreferences);

  const setPrefs = useCallback((action: PreferenceAction): void => {
    setState((current) => {
      const next = typeof action === 'function' ? action(current) : action;
      return normalize(next);
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      return;
    }
  }, [prefs]);

  return { prefs, setPrefs };
}
