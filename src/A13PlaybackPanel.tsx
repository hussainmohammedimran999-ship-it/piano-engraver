function A13SelectControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: A13SelectControlProps<T>) {
  return (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </label>
  );
}

interface A13SelectOption<T extends string> {
                value: T;
                label: string;
              }

interface A13SelectControlProps<T extends string> {
                label: string;
                value: T;
                options: ReadonlyArray<A13SelectOption<T>>;
                onChange: (nextValue: T) => void;
              }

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
        <A13RangeControl
          label={abLoopStatus}
          value={cfg.loopStartMeasure}
          min={1}
          max={12}
          step={1}
          onChange={(nextValue) => {
            const start = Math.max(1, nextValue || 1);
            onPatchConfig({ loopStartMeasure: start, loopEndMeasure: Math.max(start, cfg.loopEndMeasure) });
          }}
        />
        <A13RangeControl
          label="Velocity Scale"
          value={cfg.velocityScalePct}
          min={25}
          max={150}
          step={5}
          valueLabel={`${cfg.velocityScalePct}%`}
          onChange={(nextValue) => {
            const val = nextValue || 100;
            onPatchConfig({ velocityScalePct: val });
          }}
        />
        <A13RangeControl
          label="Count-In Bars"
          value={cfg.countInBars}
          min={0}
          max={8}
          step={1}
          valueLabel={`${cfg.countInBars} bars`}
          onChange={(nextValue) => {
            const val = Math.max(0, nextValue || 0);
            onPatchConfig({ countInBars: val });
          }}
        />
        <span>{perfStatus}</span>
      </div>

      <div style={rowStyle}>
        <span>Metronome, Headroom & Transport Step (A13):</span>
        <A13RangeControl
          label="Value"
          value={cfg.metronomeGainPct}
          min={0}
          max={150}
          step={5}
          onChange={(nextValue) => onPatchConfig({ metronomeGainPct: nextValue })}
        />
        <button
          type="button"
          aria-pressed={cfg.downbeatAccentEnabled}
          onClick={() => onPatchConfig({ downbeatAccentEnabled: !cfg.downbeatAccentEnabled })}
        >
          {cfg.downbeatAccentEnabled ? 'Downbeat Accent: ON' : 'Downbeat Accent: OFF'}
        </button>
        <A13RangeControl
          label="Value"
          value={cfg.headroomDb}
          min={-12}
          max={0}
          step={1}
          onChange={(nextValue) => onPatchConfig({ headroomDb: nextValue })}
        />
        <button type="button" onClick={() => onStepMeasureBy(1)}>Next Measure (+1)</button>
        <button type="button" onClick={onRecordLoopCycle}>Loop Cycles: {loopCycles}</button>
        <button type="button" onClick={onResetLoopCycles}>Reset Cycles</button>
        <span>{formatA13EngineSummary(cfg)}</span>
      </div>

      <div style={rowStyle}>
        <span>Tap Tempo, Rate Scale & Voice Focus (A13):</span>
        <button type="button" onClick={onTapTempo}>Tap Tempo</button>
        <A13RangeControl
          label="Value"
          value={cfg.tempoScalePct}
          min={50}
          max={150}
          step={5}
          onChange={(nextValue) => {
            const nextScale = nextValue || 100;
            onPatchConfig({ tempoScalePct: nextScale });
          }}
        />
        <A13RangeControl
          label={tapStatus}
          value={cfg.voiceFocusMode}
          min={0}
          max={35}
          step={1}
          onChange={(nextValue) => {
            const nextMode = nextValue;
            onPatchConfig({ voiceFocusMode: nextMode });
          }}
        />
        <A13RangeControl
          label={formatA13AudioDiagnostics(cfg)}
          value={cfg.damperPedalMode}
          min={0}
          max={150}
          step={5}
          onChange={(nextValue) => {
            const mode = nextValue;
            onPatchConfig({ damperPedalMode: mode });
          }}
        />
        <A13RangeControl
          label="Value"
          value={cfg.stereoPanPct}
          min={-100}
          max={100}
          step={5}
          onChange={(nextValue) => {
            onPatchConfig({ stereoPanPct: nextValue });
          }}
        />
        <A13RangeControl
          label={formatA13OutputBusReadout(cfg)}
          value={cfg.maxVoices}
          min={0}
          max={100}
          step={5}
          onChange={(nextValue) => {
            const val = nextValue || 64;
            onPatchConfig({ maxVoices: val });
          }}
        />


              <A13RangeControl
                label="Value"
                value={cfg.toneCutoffPct}
                min={10}
                max={100}
                step={5}
                onChange={(nextValue) => {
                  const val = nextValue || 80;
                  onPatchConfig({ toneCutoffPct: val });
                }}
              />

                <A13RangeControl
                  label={formatA13DspTelemetry(cfg)}
                  value={cfg.targetLoopCycles}
                  min={0}
                  max={16}
                  step={1}
                  onChange={(nextValue) => {
                    onPatchConfig({ targetLoopCycles: nextValue || 0 });
                  }}
                />
      </div>
    </section>
  );
}
