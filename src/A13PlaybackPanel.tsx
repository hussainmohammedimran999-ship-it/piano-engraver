import React from 'react';
import {
  formatA13AudioDiagnostics,
  formatA13DspTelemetry,
  formatA13EngineSummary,
  formatA13OutputBusReadout,
  formatA13PanLabel,
  normalizeA13Config,
} from './a13PlaybackEngine';
import type {
  A13DamperPedalMode,
  A13PlaybackConfig,
  A13VoiceFocusMode,
} from './a13PlaybackEngine';

interface A13PlaybackPanelProps {
  config: A13PlaybackConfig;
  loopCycles: number;
  abLoopStatus: string;
  perfStatus: string;
  tapStatus: string;
  diagnosticsStatus: string;
  outputBusStatus: string;
  dspStatus: string;
  onPatchConfig: (patch: Partial<A13PlaybackConfig>, statusLabel?: string) => void;
  onToggleMeasureLoop: () => void;
  onSetLoopStartFromCurrent: () => void;
  onSetLoopEndFromCurrent: () => void;
  onStepMeasureBy: (deltaMeasures: number) => void;
  onRecordLoopCycle: () => void;
  onResetLoopCycles: () => void;
  onTapTempo: () => void;
  onJumpToAdjacentCue: (direction: -1 | 1) => void;
  onResetAll: () => void;
}

const rowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  flexWrap: 'wrap',
  marginTop: '8px',
};

export const A13PlaybackPanel: React.FC<A13PlaybackPanelProps> = ({
  config,
  loopCycles,
  abLoopStatus,
  perfStatus,
  tapStatus,
  diagnosticsStatus,
  outputBusStatus,
  dspStatus,
  onPatchConfig,
  onToggleMeasureLoop,
  onSetLoopStartFromCurrent,
  onSetLoopEndFromCurrent,
  onStepMeasureBy,
  onRecordLoopCycle,
  onResetLoopCycles,
  onTapTempo,
  onJumpToAdjacentCue,
  onResetAll,
}) => {
  const cfg = normalizeA13Config(config);
  const panLabel = formatA13PanLabel(cfg.stereoPanPct);
  const transposeLabel = cfg.transposeSemitones > 0 ? `+${cfg.transposeSemitones}` : `${cfg.transposeSemitones}`;

  return (
    <section aria-label="Aspect 13 Playback Engine Controls">
      <div style={rowStyle}>
        <span>Measure A-B Loop (A13):</span>
        <button type="button" aria-pressed={cfg.measureLoopEnabled} onClick={onToggleMeasureLoop}>
          {cfg.measureLoopEnabled ? 'A-B Loop: ON' : 'A-B Loop: OFF'}
        </button>
        <label>
          Start M:{' '}
          <input
            type="number"
            min={1}
            value={cfg.loopStartMeasure}
            onChange={(e) => {
              const start = Math.max(1, Number(e.target.value) || 1);
              onPatchConfig(
                { loopStartMeasure: start, loopEndMeasure: Math.max(start, cfg.loopEndMeasure) },
                `Loop Start set to M${start}`
              );
            }}
            style={{ width: '64px' }}
          />
        </label>
        <label>
          End M:{' '}
          <input
            type="number"
            min={cfg.loopStartMeasure}
            value={cfg.loopEndMeasure}
            onChange={(e) => {
              const end = Math.max(cfg.loopStartMeasure, Number(e.target.value) || cfg.loopStartMeasure);
              onPatchConfig({ loopEndMeasure: end }, `Loop End set to M${end}`);
            }}
            style={{ width: '64px' }}
          />
        </label>
        <button type="button" onClick={onSetLoopStartFromCurrent}>Set A (Current)</button>
        <button type="button" onClick={onSetLoopEndFromCurrent}>Set B (Current)</button>
        <span>{abLoopStatus}</span>
      </div>

      <div style={rowStyle}>
        <span>Playback Performance & Articulation (A13):</span>
        <label>
          Transpose {transposeLabel} st:{' '}
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={cfg.transposeSemitones}
            onChange={(e) => {
              const val = Number(e.target.value) || 0;
              onPatchConfig({ transposeSemitones: val }, `Transpose ${val > 0 ? `+${val}` : val} st`);
            }}
          />
        </label>
        <label>
          Velocity {cfg.velocityScalePct}%:{' '}
          <input
            type="range"
            min={25}
            max={150}
            step={5}
            value={cfg.velocityScalePct}
            onChange={(e) => {
              const val = Number(e.target.value) || 100;
              onPatchConfig({ velocityScalePct: val }, `Velocity ${val}%`);
            }}
          />
        </label>
        <label>
          Count-In {cfg.countInBars} bar(s):{' '}
          <select
            value={cfg.countInBars}
            onChange={(e) => {
              const val = Number(e.target.value) || 0;
              onPatchConfig({ countInBars: val }, `Count-In ${val} bar(s)`);
            }}
          >
            {[0, 1, 2, 3, 4].map((bars) => (
              <option key={bars} value={bars}>{bars === 0 ? 'Off (0)' : `${bars} Bar${bars > 1 ? 's' : ''}`}</option>
            ))}
          </select>
        </label>
        <label>
          Gate {cfg.gateScalePct}%:{' '}
          <input
            type="range"
            min={25}
            max={150}
            step={5}
            value={cfg.gateScalePct}
            onChange={(e) => {
              const val = Number(e.target.value) || 100;
              onPatchConfig({ gateScalePct: val }, `Gate ${val}%`);
            }}
          />
        </label>
        <button type="button" onClick={onResetAll}>Reset Engine</button>
        <span>{perfStatus}</span>
      </div>

      <div style={rowStyle}>
        <span>Metronome, Headroom & Transport Step (A13):</span>
        <label>
          Metronome {cfg.metronomeGainPct}%:{' '}
          <input
            type="range"
            min={0}
            max={150}
            step={5}
            value={cfg.metronomeGainPct}
            onChange={(e) => onPatchConfig({ metronomeGainPct: Number(e.target.value) })}
          />
        </label>
        <button
          type="button"
          aria-pressed={cfg.downbeatAccentEnabled}
          onClick={() => onPatchConfig({ downbeatAccentEnabled: !cfg.downbeatAccentEnabled })}
        >
          {cfg.downbeatAccentEnabled ? 'Downbeat Accent: ON' : 'Downbeat Accent: OFF'}
        </button>
        <label>
          Headroom {cfg.headroomDb} dB:{' '}
          <input
            type="range"
            min={-12}
            max={0}
            step={1}
            value={cfg.headroomDb}
            onChange={(e) => onPatchConfig({ headroomDb: Number(e.target.value) })}
          />
        </label>
        <button type="button" onClick={() => onStepMeasureBy(-1)}>Prev Measure (-1)</button>
        <button type="button" onClick={() => onStepMeasureBy(1)}>Next Measure (+1)</button>
        <button type="button" onClick={onRecordLoopCycle}>Loop Cycles: {loopCycles}</button>
        <button type="button" onClick={onResetLoopCycles}>Reset Cycles</button>
        <span>{formatA13EngineSummary(cfg)}</span>
      </div>

      <div style={rowStyle}>
        <span>Tap Tempo, Rate Scale & Voice Focus (A13):</span>
        <button type="button" onClick={onTapTempo}>Tap Tempo</button>
        <label>
          Tempo Scale {cfg.tempoScalePct}%:{' '}
          <input
            type="range"
            min={50}
            max={150}
            step={5}
            value={cfg.tempoScalePct}
            onChange={(e) => {
              const nextScale = Number(e.target.value) || 100;
              onPatchConfig({ tempoScalePct: nextScale }, `Tempo scale ${nextScale}%`);
            }}
          />
        </label>
        <label>
          Voice Focus:{' '}
          <select
            value={cfg.voiceFocusMode}
            onChange={(e) => {
              const nextMode = e.target.value as A13VoiceFocusMode;
              onPatchConfig({ voiceFocusMode: nextMode }, `Voice focus: ${nextMode}`);
            }}
          >
            <option value="all">All Hands</option>
            <option value="right-hand">Right Hand</option>
            <option value="left-hand">Left Hand</option>
          </select>
        </label>
        <button
          type="button"
          aria-pressed={cfg.leadInClickEnabled}
          onClick={() => onPatchConfig({ leadInClickEnabled: !cfg.leadInClickEnabled })}
        >
          {cfg.leadInClickEnabled ? 'Lead-In Click: ON' : 'Lead-In Click: OFF'}
        </button>
        <span>{tapStatus}</span>
      </div>

      <div style={rowStyle}>
        <span>Humanize, Pedal, Cue Step & Diagnostics (A13):</span>
        <label>
          Humanize ±{cfg.humanizeMs}ms:{' '}
          <input
            type="range"
            min={0}
            max={35}
            step={1}
            value={cfg.humanizeMs}
            onChange={(e) => {
              const val = Number(e.target.value) || 0;
              onPatchConfig({ humanizeMs: val }, `Humanize ±${val}ms`);
            }}
          />
        </label>
        <label>
          Damper Pedal:{' '}
          <select
            value={cfg.damperPedalMode}
            onChange={(e) => {
              const mode = e.target.value as A13DamperPedalMode;
              onPatchConfig({ damperPedalMode: mode }, `Damper pedal: ${mode}`);
            }}
          >
            <option value="auto">Auto</option>
            <option value="always-on">Always On</option>
            <option value="dry">Dry</option>
          </select>
        </label>
        <button
          type="button"
          aria-pressed={cfg.returnToLoopStartOnStop}
          onClick={() => onPatchConfig({ returnToLoopStartOnStop: !cfg.returnToLoopStartOnStop })}
        >
          {cfg.returnToLoopStartOnStop ? 'Loop Stop -> Start A: ON' : 'Loop Stop -> Start A: OFF'}
        </button>
        <button type="button" onClick={() => onJumpToAdjacentCue(-1)}>Prev Cue</button>
        <button type="button" onClick={() => onJumpToAdjacentCue(1)}>Next Cue</button>
        <span>{formatA13AudioDiagnostics(cfg)}</span>
        <span>({diagnosticsStatus})</span>
      </div>

      <div style={rowStyle}>
        <span>Output Bus, Pan, Voices & Loop Count-In (A13):</span>
        <label>
          Master Gain {cfg.masterGainPct}%:{' '}
          <input
            type="range"
            min={0}
            max={150}
            step={5}
            value={cfg.masterGainPct}
            onChange={(e) => {
              const val = Number(e.target.value) || 0;
              onPatchConfig({ masterGainPct: val }, `Master gain ${val}%`);
            }}
          />
        </label>
        <label>
          Pan {panLabel}:{' '}
          <input
            type="range"
            min={-100}
            max={100}
            step={5}
            value={cfg.stereoPanPct}
            onChange={(e) => {
              const val = Number(e.target.value) || 0;
              onPatchConfig({ stereoPanPct: val }, `Pan set to ${val}`);
            }}
          />
        </label>
        <label>
          Voice Cap:{' '}
          <select
            value={cfg.maxVoices}
            onChange={(e) => {
              const val = Number(e.target.value) || 64;
              onPatchConfig({ maxVoices: val }, `Max voices: ${val}`);
            }}
          >
            {[16, 32, 64, 96, 128].map((cap) => (
              <option key={cap} value={cap}>{cap} Voices</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          aria-pressed={cfg.loopCountInEnabled}
          onClick={() => {
            const next = !cfg.loopCountInEnabled;
            onPatchConfig({ loopCountInEnabled: next }, `Loop count-in ${next ? 'enabled' : 'disabled'}`);
          }}
        >
          {cfg.loopCountInEnabled ? 'Loop Count-In: ON' : 'Loop Count-In: OFF'}
        </button>
        <span>{formatA13OutputBusReadout(cfg)}</span>
        <span>({outputBusStatus})</span>
      </div>

      <div style={rowStyle}>
        <span>Reverb, Tone, Cycle Limit & Full Engine Reset (A13):</span>
        <label>
          Reverb {cfg.reverbMixPct}%:{' '}
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={cfg.reverbMixPct}
            onChange={(e) => {
              const val = Number(e.target.value) || 0;
              onPatchConfig({ reverbMixPct: val }, `Reverb mix ${val}%`);
            }}
          />
        </label>
        <label>
          Tone {cfg.toneCutoffPct}%:{' '}
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={cfg.toneCutoffPct}
            onChange={(e) => {
              const val = Number(e.target.value) || 80;
              onPatchConfig({ toneCutoffPct: val }, `Tone cutoff ${val}%`);
            }}
          />
        </label>
        <label>
          Cycle Limit:{' '}
          <input
            type="number"
            min={0}
            max={16}
            value={cfg.targetLoopCycles}
            onChange={(e) => {
              const val = Number(e.target.value) || 0;
              onPatchConfig({ targetLoopCycles: val }, val === 0 ? 'Infinite loop cycles' : `Target cycles: ${val}`);
            }}
            style={{ width: '64px' }}
          />
        </label>
        <button type="button" onClick={onResetAll}>Reset All A13</button>
        <span>{formatA13DspTelemetry(cfg)}</span>
        <span>({dspStatus})</span>
      </div>
    </section>
  );
};
