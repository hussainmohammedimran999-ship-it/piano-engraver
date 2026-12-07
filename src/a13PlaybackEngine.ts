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
