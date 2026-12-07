import React, { useEffect, useRef, useState } from 'react';
import { Renderer, Stave, StaveConnector, Voice, Formatter, Barline } from 'vexflow';
import type { ScoreDocument } from '../types/score';
import { eventToStaveNote } from '../engine/vexConverter';

export interface MeasureMarking {
  dynamic?: string;
  pedal?: boolean;
  expression?: string;
  pianoMarking?: string;
  repeat?: string;
  ending?: string;
  navigation?: string;
  placementOffset?: number;
  barline?: 'single' | 'double' | 'final' | 'dashed';
}

export interface MeasureNumberingOptions {
  show?: boolean;
  interval?: number;
  startOffset?: number;
}

export interface ChordSymbolEntry {
  measureIndex: number;
  symbol: string;
  inversionLabel?: string;
}

export interface ScoreTextConfig {
  title: string;
  subtitle: string;
  composer: string;
  lyricist: string;
  systemText: string;
  staffText: string;
  tempoMarking: string;
  rehearsalMark: string;
  expressionText: string;
  techniqueText: string;
  markingMeasure: number;
  verseIndex: number;
  lyricsByMeasure: Record<number, string>;
  fontFamily: 'serif' | 'sans' | 'mono';
  fontSizePx: number;
  titleFontSizePx?: number;
  lyricFontSizePx?: number;
  textAlign: 'left' | 'center' | 'right';
}

export interface PageLayoutConfig {
  pageSize: 'letter' | 'a4' | 'tabloid';
  orientation: 'portrait' | 'landscape';
  marginPx: number;
  staffGapPx: number;
  systemGapPx: number;
  measuresPerSystem: number | 'auto';
  breakEveryMeasures: number;
  headerText: string;
  showPageNumbers: boolean;
  scalePct: number;
}

interface Props {
  score: ScoreDocument;
  width: number;
  showNoteLabels?: boolean;
  highlightedEventIds?: string[];
  measureMarkings?: Record<number, MeasureMarking>;
  measureNumbering?: MeasureNumberingOptions;
  layoutConfig?: PageLayoutConfig;
  textConfig?: ScoreTextConfig;
}

export const GrandStaffCanvas: React.FC<Props> = ({
  score,
  width,
  showNoteLabels = true,
  highlightedEventIds = [],
  measureMarkings = {},
  measureNumbering = { show: true, interval: 1, startOffset: 0 },
  layoutConfig = {
    pageSize: 'letter',
    orientation: 'portrait',
    marginPx: 24,
    staffGapPx: 110,
    systemGapPx: 120,
    measuresPerSystem: 'auto',
    breakEveryMeasures: 0,
    headerText: '',
    showPageNumbers: true,
    scalePct: 100,
  },
  textConfig = {
    title: '',
    subtitle: '',
    composer: '',
    lyricist: '',
    systemText: '',
    staffText: '',
    tempoMarking: '',
    rehearsalMark: '',
    expressionText: '',
    techniqueText: '',
    markingMeasure: 0,
    verseIndex: 1,
    lyricsByMeasure: {},
    fontFamily: 'serif',
    fontSizePx: 12,
    titleFontSizePx: 22,
    lyricFontSizePx: 12,
    textAlign: 'left',
  },

  chordsByMeasure = {},

  activeEnsemblePart = "",
  ensembleParts = [],

  voiceLeadingMode = "smooth",

  transpositionMode = "concert",
  orchestrationNote = "",

  compositionTemplate = "freeform",

  isPlaying = false,
  tempoBpm = 120,
  playbackMeasure = 1,
  playbackBeat = 1,

  msPerBeat = 500,
  audioPulseEnabled = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  const pad = Math.max(12, Math.min(64, layoutConfig.marginPx || 24));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';
    setRenderError(null);

    try {
      const measures = score.parts[0]?.measures ?? [];

      const scale = Math.max(0.6, Math.min(1.5, (layoutConfig.scalePct || 100) / 100));
      const staffGap = Math.max(80, Math.min(170, layoutConfig.staffGapPx || 110));
      const rowStride = staffGap + Math.max(90, Math.min(220, layoutConfig.systemGapPx || 120));
      const canvasWidth = Math.max(320, (width - pad * 2) * scale);
      const effectiveCols =
        typeof layoutConfig.measuresPerSystem === 'number' && layoutConfig.measuresPerSystem > 0
          ? layoutConfig.measuresPerSystem
          : layoutConfig.breakEveryMeasures > 0
            ? layoutConfig.breakEveryMeasures
            : Math.max(1, Math.floor((canvasWidth - 24) / 260));
      const cols = Math.max(1, effectiveCols);
      const rows = Math.max(1, Math.ceil(Math.max(1, measures.length) / cols));

      const canvasHeight = Math.max(270, rows * rowStride + 48);
      const measureWidth = (canvasWidth - 40) / cols;
      const staveWidth = measureWidth - 12;

      const renderer = new Renderer(container, Renderer.Backends.SVG);
      renderer.resize(canvasWidth, canvasHeight);

      const context = renderer.getContext();
      const labelEntries: Array<string | null> = [];
      const highlightedEntries: boolean[] = [];

      const barlineMap: Record<string, unknown> = {
        single: Barline.type.SINGLE,
        double: Barline.type.DOUBLE,
        final: Barline.type.END,
        dashed: Barline.type.DASHED,
      };

      measures.forEach((measure, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);

        const staveX = 20 + col * measureWidth;
        const staveY = 30 + row * rowStride;
        const marking = measureMarkings[index] ?? {};

        const trebleStave = new Stave(staveX, staveY, staveWidth);
        trebleStave
          .addClef('treble')
          .addTimeSignature(
            `${measure.timeSignature.beats}/${measure.timeSignature.beatType}`
          );

        if (marking.repeat === 'start') {
          trebleStave.setBegBarType(Barline.type.REPEAT_BEGIN);
        }
        if (marking.repeat === 'end') {
          trebleStave.setEndBarType(Barline.type.REPEAT_END);
        } else if (marking.barline && barlineMap[marking.barline]) {
          trebleStave.setEndBarType(barlineMap[marking.barline] as never);
        } else if (index === measures.length - 1) {
          trebleStave.setEndBarType(Barline.type.END);
        }
        trebleStave.setContext(context).draw();

        const bassStave = new Stave(staveX, staveY + staffGap, staveWidth);
        bassStave
          .addClef('bass')
          .addTimeSignature(
            `${measure.timeSignature.beats}/${measure.timeSignature.beatType}`
          );

        if (marking.repeat === 'start') {
          bassStave.setBegBarType(Barline.type.REPEAT_BEGIN);
        }
        if (marking.repeat === 'end') {
          bassStave.setEndBarType(Barline.type.REPEAT_END);
        } else if (marking.barline && barlineMap[marking.barline]) {
          bassStave.setEndBarType(barlineMap[marking.barline] as never);
        } else if (index === measures.length - 1) {
          bassStave.setEndBarType(Barline.type.END);
        }
        bassStave.setContext(context).draw();

        const connectorType = (
          StaveConnector as unknown as {
            type?: Record<string, unknown>;
          }
        ).type;

        if (connectorType) {
          new StaveConnector(trebleStave, bassStave)
            .setType(connectorType.BRACE as never)
            .setContext(context)
            .draw();

          new StaveConnector(trebleStave, bassStave)
            .setType(connectorType.SINGLE_LEFT as never)
            .setContext(context)
            .draw();
        }

        const trebleEvents = measure.events
          .filter((e) => e.staffIndex === 0)
          .sort((a, b) => a.startTick - b.startTick);

        const bassEvents = measure.events
          .filter((e) => e.staffIndex === 1)
          .sort((a, b) => a.startTick - b.startTick);

        const voicesToFormat: Voice[] = [];
        let trebleVoice: Voice | null = null;
        let bassVoice: Voice | null = null;

        if (trebleEvents.length > 0) {
          const trebleNotes = trebleEvents.map((e) =>
            eventToStaveNote(e, 'treble')
          );
          trebleVoice = new Voice({
            numBeats: measure.timeSignature.beats,
            beat_value: measure.timeSignature.beatType,
          }).setStrict(false);
          trebleVoice.addTickables(trebleNotes);
          voicesToFormat.push(trebleVoice);
        }

        if (bassEvents.length > 0) {
          const bassNotes = bassEvents.map((e) =>
            eventToStaveNote(e, 'bass')
          );
          bassVoice = new Voice({
            num_beats: measure.timeSignature.beats,
            beat_value: measure.timeSignature.beatType,
          }).setStrict(false);
          bassVoice.addTickables(bassNotes);
          voicesToFormat.push(bassVoice);
        }

        if (voicesToFormat.length > 0) {
          new Formatter()
            .joinVoices(voicesToFormat)
            .format(voicesToFormat, Math.max(80, staveWidth - 85));
        }

        if (trebleVoice) {
          trebleVoice.draw(context, trebleStave);
        }
        trebleEvents.forEach((event) => {
          labelEntries.push(
            event.isRest || !event.notes?.length
              ? null
              : event.notes.map((note) => note.scientific).join('/')
          );
          highlightedEntries.push(highlightedEventIds.includes(event.id));
        });

        if (bassVoice) {
          bassVoice.draw(context, bassStave);
        }
        bassEvents.forEach((event) => {
          labelEntries.push(
            event.isRest || !event.notes?.length
              ? null
              : event.notes.map((note) => note.scientific).join('/')
          );
          highlightedEntries.push(highlightedEventIds.includes(event.id));
        });
      });

      const svg = container.querySelector('svg');

      if (svg) {
        const showNumbers = measureNumbering.show !== false;
        const interval = Math.max(1, measureNumbering.interval ?? 1);
        const offset = measureNumbering.startOffset ?? 0;

        measures.forEach((_, index) => {
          const col = index % cols;
          const row = Math.floor(index / cols);
          const displayNum = index + 1 + offset;
          const marking = measureMarkings[index] ?? {};

          if (showNumbers && (index === 0 || displayNum % interval === 0)) {
            const number = document.createElementNS(
              'http://www.w3.org/2000/svg',
              'text'
            );

            number.setAttribute('x', String(20 + col * measureWidth + 5));
            number.setAttribute('y', String(30 + row * rowStride + 16));
            number.setAttribute('font-size', '11');
            number.setAttribute('fill', '#64748b');
            number.textContent = String(displayNum);

            svg.appendChild(number);
          }

          if (marking.ending) {
            const bracket = document.createElementNS(
              'http://www.w3.org/2000/svg',
              'text'
            );
            bracket.setAttribute('x', String(20 + col * measureWidth + 32));
            bracket.setAttribute('y', String(30 + row * rowStride + 16));
            bracket.setAttribute('font-size', '11');
            bracket.setAttribute('font-weight', '700');
            bracket.setAttribute('fill', '#1e293b');
            bracket.textContent = `${marking.ending}.`;
            svg.appendChild(bracket);
          }
        });

        if (showNoteLabels) {
          const noteHeads = svg.querySelectorAll('.vf-stavenote');

          noteHeads.forEach((node, index) => {
            if (highlightedEntries[index]) {
              (node as SVGElement).style.filter = 'drop-shadow(0 0 4px #f59e0b)';
            }
            const pitch = labelEntries[index];
            if (!pitch) return;

            const bbox = (node as SVGGraphicsElement).getBBox?.();
            if (!bbox || !bbox.width) return;

            const textEl = document.createElementNS(
              'http://www.w3.org/2000/svg',
              'text'
            );

            textEl.setAttribute('class', 'note-label-overlay');
            textEl.setAttribute('x', String(bbox.x + bbox.width / 2));
            textEl.setAttribute('y', String(Math.max(12, bbox.y - 4)));
            textEl.setAttribute('text-anchor', 'middle');
            textEl.setAttribute('font-size', '10');
            textEl.setAttribute('font-weight', '700');
            textEl.setAttribute('fill', '#0f766e');
            textEl.textContent = pitch;

            svg.appendChild(textEl);
          });
        }
      }
    } catch (err) {
      setRenderError(
        err instanceof Error ? err.message : String(err)
      );
    }
  }, [score, width, showNoteLabels, highlightedEventIds, measureMarkings, measureNumbering, layoutConfig, textConfig]);

  return (
    <div className="score-stage">
      <div
        className="score-paper"
        style={{
          padding: `${pad}px`,
          maxWidth:
            layoutConfig.orientation === 'landscape'
              ? layoutConfig.pageSize === 'a4'
                ? '1122px'
                : '1056px'
              : layoutConfig.pageSize === 'a4'
                ? '794px'
                : '816px',
          margin: '0 auto',
        }}
      >
      {(layoutConfig.headerText || layoutConfig.showPageNumbers) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '11px',
            color: '#475569',
            marginBottom: '6px',
          }}
        >
          <span>{layoutConfig.headerText}</span>
          {layoutConfig.showPageNumbers && <span>Page 1</span>}
        </div>
      )}
      {(textConfig.title || textConfig.subtitle || textConfig.composer || textConfig.lyricist) && (
        <div
          style={{
            textAlign: 'center',
            marginBottom: '10px',
            fontFamily:
              textConfig.fontFamily === 'sans'
                ? 'system-ui, sans-serif'
                : textConfig.fontFamily === 'mono'
                  ? 'ui-monospace, monospace'
                  : 'Georgia, serif',
          }}
        >
          {textConfig.title && (
            <div style={{ fontSize: `${Math.max(16, textConfig.titleFontSizePx ?? (textConfig.fontSizePx + 8))}px`, fontWeight: 700 }}>
              {textConfig.title}
            </div>
          )}
          {textConfig.subtitle && (
            <div style={{ fontSize: `${Math.max(12, textConfig.fontSizePx + 1)}px`, fontStyle: 'italic', color: '#475569' }}>
              {textConfig.subtitle}
            </div>
          )}
          {(textConfig.composer || textConfig.lyricist) && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: `${Math.max(10, textConfig.fontSizePx - 1)}px`, marginTop: '4px' }}>
              <span>{textConfig.lyricist ? `Lyrics: ${textConfig.lyricist}` : ''}</span>
              <span>{textConfig.composer}</span>
            </div>
          )}
        </div>
      )}
      {Object.keys(chordsByMeasure || {}).length > 0 && (
        <div
          className="score-a11-chords"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '6px',
            fontWeight: 700,
            fontSize: '13px',
            color: '#0f172a',
          }}
        >
          {Object.entries(chordsByMeasure)
            .filter(([, sym]) => Boolean(sym && sym.trim()))
            .sort(([a], [b]) => Number(a) - Number(b))
            .map(([mIdx, sym]) => (
              <span
                key={mIdx}
                style={{
                  padding: '1px 6px',
                  borderRadius: '4px',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                }}
              >
                m.{Number(mIdx) + 1}: {sym}
              </span>
            ))}
        </div>
      )}
      {(textConfig.tempoMarking || textConfig.rehearsalMark || textConfig.systemText || textConfig.staffText || textConfig.expressionText || textConfig.techniqueText || Object.values(textConfig.lyricsByMeasure || {}).some(Boolean)) && (
        <div
          className="score-a10-annotations"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            justifyContent:
              textConfig.textAlign === 'center'
                ? 'center'
                : textConfig.textAlign === 'right'
                  ? 'flex-end'
                  : 'flex-start',
            fontSize: `${textConfig.fontSizePx}px`,
            fontFamily:
              textConfig.fontFamily === 'sans'
                ? 'system-ui, sans-serif'
                : textConfig.fontFamily === 'mono'
                  ? 'ui-monospace, monospace'
                  : 'Georgia, serif',
            marginBottom: '6px',
            color: '#1e293b',
          }}
        >
          {textConfig.tempoMarking && (
            <strong>
              m.{(textConfig.markingMeasure ?? 0) + 1}: {textConfig.tempoMarking}
            </strong>
          )}
          {textConfig.rehearsalMark && (
            <span style={{ border: '1px solid #334155', padding: '0 5px', fontWeight: 700 }}>
              [m.{(textConfig.markingMeasure ?? 0) + 1}] {textConfig.rehearsalMark}
            </span>
          )}
          {textConfig.systemText && (
            <span>
              [System m.{(textConfig.markingMeasure ?? 0) + 1}] {textConfig.systemText}
            </span>
          )}
          {textConfig.staffText && (
            <span>
              [Staff m.{(textConfig.markingMeasure ?? 0) + 1}] {textConfig.staffText}
            </span>
          )}
          {textConfig.expressionText && (
            <em style={{ fontStyle: 'italic' }}>
              m.{(textConfig.markingMeasure ?? 0) + 1}: {textConfig.expressionText}
            </em>
          )}
          {textConfig.techniqueText && (
            <span>
              m.{(textConfig.markingMeasure ?? 0) + 1}: {textConfig.techniqueText}
            </span>
          )}
          {Object.entries(textConfig.lyricsByMeasure || {})
            .filter(([, syl]) => syl && syl.trim().length > 0)
            .sort(([a], [b]) => Number(a) - Number(b))
            .map(([mIdx, syl]) => {
              const tokens = syl
                .trim()
                .split(/\s+/)
                .map((tok) => tok.replace(/_/g, '—'));
              return (
                <span
                  key={mIdx}
                  style={{ color: '#334155', fontSize: `${textConfig.lyricFontSizePx ?? textConfig.fontSizePx}px` }}
                >
                  v{textConfig.verseIndex ?? 1} m.{Number(mIdx) + 1}: 
                  {tokens.map((t, i) => (
                    <span key={i} style={{ marginRight: '4px' }}>
                      {t}
                    </span>
                  ))}
                </span>
              );
            })}
        </div>
      )}
      {renderError && (
        <div
          style={{
            color: '#b91c1c',
            fontSize: '0.85rem',
            padding: '8px',
          }}
        >
          Staff render error: {renderError}
        </div>
      )}

      <div ref={containerRef} />
      </div>
    </div>
  );
};
