import { useCallback, useEffect, useRef } from 'react';

export type SoundName =
  | 'tap'
  | 'gavel'
  | 'chime'
  | 'vote'
  | 'verdict'
  | 'achievement';

type SoundApi = {
  play: (name: SoundName) => void;
  unlock: () => void;
};

type AmbientApi = {
  start: () => void;
  stop: () => void;
};

type ToneSpec = {
  type: OscillatorType;
  frequency: number;
  endFrequency?: number;
  at: number;
  attack: number;
  duration: number;
  peak: number;
  hold?: number;
  lowpass?: number;
};

type NoiseSpec = {
  at: number;
  duration: number;
  attack: number;
  peak: number;
  filterType: BiquadFilterType;
  frequency: number;
  q: number;
};

type AmbientGraph = {
  oscillators: OscillatorNode[];
  lfo: OscillatorNode;
  lfoDepth: GainNode;
  tremolo: GainNode;
  fade: GainNode;
  filter: BiquadFilterNode;
};

type SfxRenderer = (
  context: AudioContext,
  destination: AudioNode,
  at: number
) => number;

const SFX_MASTER = 0.18;
const AMBIENT_MASTER = 0.02;
const SILENCE = 0.0001;
const LOOKAHEAD = 0.015;
const STOP_FADE = 0.8;
const START_FADE = 2;

let sharedContext: AudioContext | null = null;
let contextUnavailable = false;

function clamp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function getAudioContext(): AudioContext | null {
  if (sharedContext) return sharedContext;
  if (contextUnavailable) return null;
  if (typeof AudioContext === 'undefined') {
    contextUnavailable = true;
    return null;
  }
  try {
    sharedContext = new AudioContext({ latencyHint: 'interactive' });
  } catch {
    contextUnavailable = true;
    return null;
  }
  return sharedContext;
}

function resumeAudio(context: AudioContext): void {
  if (context.state === 'suspended') {
    void context.resume().catch(() => undefined);
  }
}

function scheduleTone(
  context: AudioContext,
  destination: AudioNode,
  spec: ToneSpec
): number {
  const { at, attack, duration, peak } = spec;
  const oscillator = context.createOscillator();
  oscillator.type = spec.type;
  oscillator.frequency.setValueAtTime(spec.frequency, at);
  if (spec.endFrequency !== undefined) {
    oscillator.frequency.exponentialRampToValueAtTime(
      spec.endFrequency,
      at + duration
    );
  }

  const envelope = context.createGain();
  envelope.gain.setValueAtTime(SILENCE, at);
  envelope.gain.linearRampToValueAtTime(peak, at + attack);
  const hold = spec.hold ?? 0;
  if (hold > 0) {
    envelope.gain.setValueAtTime(peak, at + attack + hold);
  }
  envelope.gain.exponentialRampToValueAtTime(SILENCE, at + duration);
  envelope.gain.setValueAtTime(0, at + duration + 0.01);

  if (spec.lowpass !== undefined) {
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(spec.lowpass, at);
    filter.Q.setValueAtTime(0.6, at);
    oscillator.connect(filter);
    filter.connect(envelope);
  } else {
    oscillator.connect(envelope);
  }

  envelope.connect(destination);
  oscillator.start(at);
  oscillator.stop(at + duration + 0.03);

  return duration + 0.03;
}

function scheduleNoise(
  context: AudioContext,
  destination: AudioNode,
  spec: NoiseSpec
): number {
  const frameCount = Math.max(
    1,
    Math.floor(context.sampleRate * spec.duration)
  );
  const buffer = context.createBuffer(1, frameCount, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < frameCount; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }

  const source = context.createBufferSource();
  source.buffer = buffer;

  const filter = context.createBiquadFilter();
  filter.type = spec.filterType;
  filter.frequency.setValueAtTime(spec.frequency, spec.at);
  filter.Q.setValueAtTime(spec.q, spec.at);

  const envelope = context.createGain();
  envelope.gain.setValueAtTime(SILENCE, spec.at);
  envelope.gain.linearRampToValueAtTime(spec.peak, spec.at + spec.attack);
  envelope.gain.exponentialRampToValueAtTime(SILENCE, spec.at + spec.duration);
  envelope.gain.setValueAtTime(0, spec.at + spec.duration + 0.01);

  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(destination);
  source.start(spec.at);
  source.stop(spec.at + spec.duration + 0.03);

  return spec.duration + 0.03;
}

function renderTap(
  context: AudioContext,
  destination: AudioNode,
  at: number
): number {
  return scheduleTone(context, destination, {
    type: 'sine',
    frequency: 420,
    endFrequency: 520,
    at,
    attack: 0.006,
    duration: 0.04,
    peak: 0.35,
  });
}

function renderGavel(
  context: AudioContext,
  destination: AudioNode,
  at: number
): number {
  const noiseTail = scheduleNoise(context, destination, {
    at,
    duration: 0.07,
    attack: 0.008,
    peak: 0.16,
    filterType: 'lowpass',
    frequency: 650,
    q: 0.7,
  });
  const thudTail = scheduleTone(context, destination, {
    type: 'sine',
    frequency: 90,
    at: at + 0.004,
    attack: 0.01,
    duration: 0.25,
    peak: 0.4,
  });
  return Math.max(noiseTail, thudTail + 0.004);
}

function renderChime(
  context: AudioContext,
  destination: AudioNode,
  at: number
): number {
  const first = scheduleTone(context, destination, {
    type: 'sine',
    frequency: 660,
    at,
    attack: 0.012,
    duration: 0.3,
    peak: 0.28,
    lowpass: 2400,
  });
  const second = scheduleTone(context, destination, {
    type: 'sine',
    frequency: 880,
    at: at + 0.05,
    attack: 0.012,
    duration: 0.3,
    peak: 0.28,
    lowpass: 2400,
  });
  return Math.max(first, second + 0.05);
}

function renderVote(
  context: AudioContext,
  destination: AudioNode,
  at: number
): number {
  const blip = scheduleTone(context, destination, {
    type: 'sine',
    frequency: 520,
    endFrequency: 720,
    at,
    attack: 0.005,
    duration: 0.06,
    peak: 0.3,
    hold: 0.012,
  });
  const click = scheduleNoise(context, destination, {
    at: at + 0.008,
    duration: 0.014,
    attack: 0.002,
    peak: 0.05,
    filterType: 'highpass',
    frequency: 1800,
    q: 0.8,
  });
  return Math.max(blip, click + 0.008);
}

function renderVerdict(
  context: AudioContext,
  destination: AudioNode,
  at: number
): number {
  const notes: readonly number[] = [392, 523, 659, 784];
  let tail = 0;
  notes.forEach((frequency, index) => {
    const offset = index * 0.08;
    const noteTail = scheduleTone(context, destination, {
      type: 'triangle',
      frequency,
      at: at + offset,
      attack: 0.012,
      duration: 0.6,
      peak: 0.22,
      lowpass: 3000,
    });
    tail = Math.max(tail, offset + noteTail);
  });
  return tail;
}

function renderAchievement(
  context: AudioContext,
  destination: AudioNode,
  at: number
): number {
  const notes: readonly number[] = [880, 1174, 1568];
  let tail = 0;
  notes.forEach((frequency, index) => {
    const offset = index * 0.06;
    const noteTail = scheduleTone(context, destination, {
      type: 'sine',
      frequency,
      at: at + offset,
      attack: 0.008,
      duration: 0.18,
      peak: 0.2,
    });
    tail = Math.max(tail, offset + noteTail);
  });
  return tail;
}

const SFX_RENDERERS: Record<SoundName, SfxRenderer> = {
  tap: renderTap,
  gavel: renderGavel,
  chime: renderChime,
  vote: renderVote,
  verdict: renderVerdict,
  achievement: renderAchievement,
};

function buildAmbient(
  context: AudioContext,
  level: number
): AmbientGraph | null {
  try {
    const now = context.currentTime;
    const master = AMBIENT_MASTER * level;

    const fade = context.createGain();
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + START_FADE);
    fade.connect(context.destination);

    const tremolo = context.createGain();
    tremolo.gain.setValueAtTime(master * 0.85, now);
    tremolo.connect(fade);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, now);
    filter.Q.setValueAtTime(0.7, now);
    filter.connect(tremolo);

    const oscillators: OscillatorNode[] = [];
    const voices: readonly number[] = [110, 164.81];
    voices.forEach((frequency) => {
      const oscillator = context.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(frequency, now);
      const voice = context.createGain();
      voice.gain.setValueAtTime(0.5, now);
      oscillator.connect(voice);
      voice.connect(filter);
      oscillator.start(now);
      oscillators.push(oscillator);
    });

    const lfo = context.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.07, now);
    const lfoDepth = context.createGain();
    lfoDepth.gain.setValueAtTime(master * 0.25, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(tremolo.gain);
    lfo.start(now);

    return { oscillators, lfo, lfoDepth, tremolo, fade, filter };
  } catch {
    return null;
  }
}

function retuneAmbient(graph: AmbientGraph, level: number): void {
  const context = graph.fade.context;
  const now = context.currentTime;
  const master = AMBIENT_MASTER * level;

  graph.tremolo.gain.cancelScheduledValues(now);
  graph.tremolo.gain.setValueAtTime(graph.tremolo.gain.value, now);
  graph.tremolo.gain.linearRampToValueAtTime(master * 0.85, now + 0.3);

  graph.lfoDepth.gain.cancelScheduledValues(now);
  graph.lfoDepth.gain.setValueAtTime(graph.lfoDepth.gain.value, now);
  graph.lfoDepth.gain.linearRampToValueAtTime(master * 0.25, now + 0.3);
}

function disposeAmbient(graph: AmbientGraph, fadeSeconds: number): void {
  const context = graph.fade.context;
  const now = context.currentTime;
  const end = now + fadeSeconds;

  graph.fade.gain.cancelScheduledValues(now);
  graph.fade.gain.setValueAtTime(graph.fade.gain.value, now);
  graph.fade.gain.linearRampToValueAtTime(0, end);

  const stopAt = end + 0.05;
  graph.oscillators.forEach((oscillator) => {
    oscillator.stop(stopAt);
  });
  graph.lfo.stop(stopAt);

  setTimeout(
    () => {
      graph.oscillators.forEach((oscillator) => {
        oscillator.disconnect();
      });
      graph.lfo.disconnect();
      graph.lfoDepth.disconnect();
      graph.tremolo.disconnect();
      graph.filter.disconnect();
      graph.fade.disconnect();
    },
    Math.max(0, (fadeSeconds + 0.2) * 1000)
  );
}

export function useSound(enabled: boolean, volume: number): SoundApi {
  const enabledRef = useRef(enabled);
  const volumeRef = useRef(volume);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const unlock = useCallback(() => {
    const context = getAudioContext();
    if (!context) return;
    resumeAudio(context);
  }, []);

  const play = useCallback((name: SoundName) => {
    if (!enabledRef.current) return;
    const level = clamp(volumeRef.current);
    if (level <= 0) return;

    const context = getAudioContext();
    if (!context) return;
    resumeAudio(context);
    if (context.state === 'closed') return;

    const now = context.currentTime + LOOKAHEAD;
    const master = context.createGain();
    master.gain.setValueAtTime(level * SFX_MASTER, now);
    master.connect(context.destination);

    const tail = SFX_RENDERERS[name](context, master, now);
    setTimeout(() => {
      master.disconnect();
    }, (tail + 0.2) * 1000);
  }, []);

  return { play, unlock };
}

export function useAmbient(enabled: boolean, volume: number): AmbientApi {
  const enabledRef = useRef(enabled);
  const volumeRef = useRef(volume);
  const graphRef = useRef<AmbientGraph | null>(null);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const start = useCallback(() => {
    if (!enabledRef.current) return;
    const level = clamp(volumeRef.current);
    if (level <= 0) return;
    if (graphRef.current) return;

    const context = getAudioContext();
    if (!context) return;
    resumeAudio(context);
    if (context.state === 'closed') return;

    const graph = buildAmbient(context, level);
    if (graph) {
      graphRef.current = graph;
    }
  }, []);

  const stop = useCallback(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graphRef.current = null;
    disposeAmbient(graph, STOP_FADE);
  }, []);

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const level = clamp(volume);
    if (!enabled || level <= 0) {
      stop();
      return;
    }
    retuneAmbient(graph, level);
  }, [enabled, volume, stop]);

  useEffect(() => {
    return () => {
      const graph = graphRef.current;
      if (!graph) return;
      graphRef.current = null;
      disposeAmbient(graph, 0.05);
    };
  }, []);

  return { start, stop };
}
