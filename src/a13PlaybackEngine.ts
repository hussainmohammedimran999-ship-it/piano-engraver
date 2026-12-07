export type A13VoiceFocusMode = 'all' | 'right-hand' | 'left-hand';
export type A13DamperPedalMode = 'auto' | 'always-on' | 'dry';

export interface A13PlaybackConfig {
  measureLoopEnabled: boolean;
  loopStartMeasure: number;
  loopEndMeasure: number;
  loopCountInEnabled: boolean;
  returnToLoopStartOnStop: boolean;
  targetLoopCycles: number;
  transposeSemitones: number;
  velocityScalePct: number;
  countInBars: number;
  gateScalePct: number;
  metronomeGainPct: number;
  downbeatAccentEnabled: boolean;
  headroomDb: number;
  tempoScalePct: number;
  voiceFocusMode: A13VoiceFocusMode;
  leadInClickEnabled: boolean;
  humanizeMs: number;
  damperPedalMode: A13DamperPedalMode;
  masterGainPct: number;
  stereoPanPct: number;
  maxVoices: number;
  reverbMixPct: number;
  toneCutoffPct: number;
}

export const DEFAULT_A13_PLAYBACK_CONFIG: A13PlaybackConfig = {
  measureLoopEnabled: false,
  loopStartMeasure: 1,
  loopEndMeasure: 4,
  loopCountInEnabled: false,
  returnToLoopStartOnStop: true,
  targetLoopCycles: 0,
  transposeSemitones: 0,
  velocityScalePct: 100,
  countInBars: 0,
  gateScalePct: 100,
  metronomeGainPct: 70,
  downbeatAccentEnabled: true,
  headroomDb: 0,
  tempoScalePct: 100,
  voiceFocusMode: 'all',
  leadInClickEnabled: true,
  humanizeMs: 0,
  damperPedalMode: 'auto',
  masterGainPct: 100,
  stereoPanPct: 0,
  maxVoices: 64,
  reverbMixPct: 20,
  toneCutoffPct: 80,
};

function clampInt(value: number, min: number, max: number): number {
  const rounded = Number.isFinite(value) ? Math.round(value) : min;
  return Math.max(min, Math.min(max, rounded));
}

export function normalizeA13Config(raw: A13PlaybackConfig): A13PlaybackConfig {
  const loopStartMeasure = Math.max(1, clampInt(raw.loopStartMeasure, 1, 9999));
  const loopEndMeasure = Math.max(loopStartMeasure, clampInt(raw.loopEndMeasure, loopStartMeasure, 9999));

  return {
    measureLoopEnabled: Boolean(raw.measureLoopEnabled),
    loopStartMeasure,
    loopEndMeasure,
    loopCountInEnabled: Boolean(raw.loopCountInEnabled),
    returnToLoopStartOnStop: Boolean(raw.returnToLoopStartOnStop),
    targetLoopCycles: clampInt(raw.targetLoopCycles, 0, 16),
    transposeSemitones: clampInt(raw.transposeSemitones, -12, 12),
    velocityScalePct: clampInt(raw.velocityScalePct, 25, 150),
    countInBars: clampInt(raw.countInBars, 0, 4),
    gateScalePct: clampInt(raw.gateScalePct, 25, 150),
    metronomeGainPct: clampInt(raw.metronomeGainPct, 0, 150),
    downbeatAccentEnabled: Boolean(raw.downbeatAccentEnabled),
    headroomDb: clampInt(raw.headroomDb, -12, 0),
    tempoScalePct: clampInt(raw.tempoScalePct, 50, 150),
    voiceFocusMode: raw.voiceFocusMode,
    leadInClickEnabled: Boolean(raw.leadInClickEnabled),
    humanizeMs: clampInt(raw.humanizeMs, 0, 35),
    damperPedalMode: raw.damperPedalMode,
    masterGainPct: clampInt(raw.masterGainPct, 0, 150),
    stereoPanPct: clampInt(raw.stereoPanPct, -100, 100),
    maxVoices: clampInt(raw.maxVoices, 16, 128),
    reverbMixPct: clampInt(raw.reverbMixPct, 0, 100),
    toneCutoffPct: clampInt(raw.toneCutoffPct, 10, 100),
  };
}

export function formatA13PanLabel(panPct: number): string {
  const clamped = clampInt(panPct, -100, 100);
  if (clamped === 0) return 'C';
  return clamped < 0 ? `L${Math.abs(clamped)}` : `R${clamped}`;
}

export function formatA13EngineSummary(cfg: A13PlaybackConfig): string {
  const norm = normalizeA13Config(cfg);
  const semitoneStr = norm.transposeSemitones > 0 ? `+${norm.transposeSemitones}` : `${norm.transposeSemitones}`;
  const accentMark = norm.downbeatAccentEnabled ? '!' : '';
  return `T:${semitoneStr}st | V:${norm.velocityScalePct}% | G:${norm.gateScalePct}% | CI:${norm.countInBars} | Met:${norm.metronomeGainPct}%${accentMark} | Lim:${norm.headroomDb}dB`;
}

export function formatA13AudioDiagnostics(cfg: A13PlaybackConfig): string {
  const norm = normalizeA13Config(cfg);
  return `Hum:${norm.humanizeMs}ms | Ped:${norm.damperPedalMode} | Rate:${norm.tempoScalePct}% | Voice:${norm.voiceFocusMode}`;
}

export function formatA13OutputBusReadout(cfg: A13PlaybackConfig): string {
  const norm = normalizeA13Config(cfg);
  return `Gain:${norm.masterGainPct}% | Pan:${formatA13PanLabel(norm.stereoPanPct)} | Voices:${norm.maxVoices} | LoopCI:${norm.loopCountInEnabled ? 'ON' : 'OFF'}`;
}

export function formatA13DspTelemetry(cfg: A13PlaybackConfig): string {
  const norm = normalizeA13Config(cfg);
  const cyclesLabel = norm.targetLoopCycles === 0 ? 'Inf' : `${norm.targetLoopCycles}`;
  return `Rev:${norm.reverbMixPct}% | Tone:${norm.toneCutoffPct}% | TargetCycles:${cyclesLabel} | Gain:${norm.masterGainPct}%`;
}

export type A13VoiceRole = 'right-hand' | 'left-hand' | 'other';

export interface A13EffectivePlaybackParams {
  transposeSemitones: number;
  tempoMultiplier: number;
  velocityMultiplier: number;
  gateMultiplier: number;
  humanizeSeconds: number;
  masterGainLinear: number;
  panValue: number;
  maxVoices: number;
  reverbSend: number;
  toneCutoffHz: number;
  damperPedalMode: A13DamperPedalMode;
  voiceFocusMode: A13VoiceFocusMode;
}

export function computeA13EffectivePlayback(cfg: A13PlaybackConfig): A13EffectivePlaybackParams {
  const norm = normalizeA13Config(cfg);
  const headroomLinear = Math.pow(10, norm.headroomDb / 20);
  const masterGainLinear = Math.max(0, Math.min(2.25, (norm.masterGainPct / 100) * headroomLinear));
  const toneCutoffHz = Math.round(280 + (norm.toneCutoffPct / 100) * 15720);

  return {
    transposeSemitones: norm.transposeSemitones,
    tempoMultiplier: norm.tempoScalePct / 100,
    velocityMultiplier: norm.velocityScalePct / 100,
    gateMultiplier: norm.gateScalePct / 100,
    humanizeSeconds: norm.humanizeMs / 1000,
    masterGainLinear,
    panValue: Math.max(-1, Math.min(1, norm.stereoPanPct / 100)),
    maxVoices: norm.maxVoices,
    reverbSend: Math.max(0, Math.min(1, norm.reverbMixPct / 100)),
    toneCutoffHz,
    damperPedalMode: norm.damperPedalMode,
    voiceFocusMode: norm.voiceFocusMode,
  };
}

export function shouldPlayA13Voice(mode: A13VoiceFocusMode, role: A13VoiceRole): boolean {
  if (mode === 'all') return true;
  if (mode === 'right-hand') return role !== 'left-hand';
  return role !== 'right-hand';
}

export function applyA13NotePitch(midiNote: number, transposeSemitones: number): number {
  const norm = normalizeA13Config({ ...DEFAULT_A13_PLAYBACK_CONFIG, transposeSemitones });
  return Math.max(21, Math.min(108, Math.round(midiNote + norm.transposeSemitones)));
}

export function applyA13NoteVelocity(velocity: number, cfg: A13PlaybackConfig): number {
  const eff = computeA13EffectivePlayback(cfg);
  return Math.max(1, Math.min(127, Math.round(velocity * eff.velocityMultiplier)));
}

export function computeA13EffectiveBpm(baseBpm: number, tempoScalePct: number): number {
  const norm = normalizeA13Config({ ...DEFAULT_A13_PLAYBACK_CONFIG, tempoScalePct });
  const scaled = baseBpm * (norm.tempoScalePct / 100);
  return Math.max(20, Math.min(360, Math.round(scaled * 10) / 10));
}

export interface A13LoopTransportInput {
  measureLoopEnabled: boolean;
  loopStartMeasure: number;
  loopEndMeasure: number;
  loopCountInEnabled: boolean;
  returnToLoopStartOnStop: boolean;
  targetLoopCycles: number;
  currentMeasure: number;
  completedCycles: number;
  inCountIn: boolean;
  isPlaying: boolean;
}

export interface A13LoopTransportState {
  startMeasure: number;
  endMeasure: number;
  shouldCountIn: boolean;
  nextMeasure: number;
  nextCompletedCycles: number;
  reachedCycleLimit: boolean;
  stopTargetMeasure: number | null;
}

export function computeA13LoopTransportState(
  input: A13LoopTransportInput,
): A13LoopTransportState {
  const startMeasure = Math.max(1, Math.floor(input.loopStartMeasure));
  const endMeasure = Math.max(startMeasure, Math.floor(input.loopEndMeasure));
  const shouldCountIn = Boolean(input.measureLoopEnabled && input.loopCountInEnabled);
  const hasCycleLimit = Number.isFinite(input.targetLoopCycles) && input.targetLoopCycles > 0;
  const maxCycles = hasCycleLimit ? Math.floor(input.targetLoopCycles) : Infinity;

  if (!input.measureLoopEnabled) {
    return {
      startMeasure,
      endMeasure,
      shouldCountIn: false,
      nextMeasure: input.currentMeasure + 1,
      nextCompletedCycles: input.completedCycles,
      reachedCycleLimit: false,
      stopTargetMeasure: null,
    };
  }

  if (input.inCountIn && input.loopCountInEnabled) {
    return {
      startMeasure,
      endMeasure,
      shouldCountIn: true,
      nextMeasure: startMeasure,
      nextCompletedCycles: input.completedCycles,
      reachedCycleLimit: false,
      stopTargetMeasure: input.returnToLoopStartOnStop ? startMeasure : null,
    };
  }

  const wrappedToStart = input.currentMeasure >= endMeasure;
  const nextCompletedCycles = wrappedToStart
    ? input.completedCycles + 1
    : input.completedCycles;
  const reachedCycleLimit = hasCycleLimit && nextCompletedCycles >= maxCycles;
  const nextMeasure = wrappedToStart ? startMeasure : input.currentMeasure + 1;

  return {
    startMeasure,
    endMeasure,
    shouldCountIn,
    nextMeasure,
    nextCompletedCycles,
    reachedCycleLimit,
    stopTargetMeasure: input.returnToLoopStartOnStop ? startMeasure : null,
  };
}
