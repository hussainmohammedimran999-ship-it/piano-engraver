import React, { useEffect, useRef, useState } from 'react';
import { Renderer, Stave, StaveConnector, Voice, Formatter } from 'vexflow';
import type { ScoreDocument } from '../types/score';
import { eventToStaveNote } from '../engine/vexConverter';

interface Props {
  score: ScoreDocument;
  width: number;
  showNoteLabels?: boolean;
}

export const GrandStaffCanvas: React.FC<Props> = ({ score, width, showNoteLabels = true }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = '';
    setRenderError(null);

    try {
      const renderer = new Renderer(container, Renderer.Backends.SVG);
      const canvasWidth = Math.max(320, width - 24);
      renderer.resize(canvasWidth, 270);
      const context = renderer.getContext();

      const part = score.parts[0];
      const measure = part.measures[0];

      const staveX = 20;
      const staveWidth = canvasWidth - 40;

      const trebleStave = new Stave(staveX, 30, staveWidth);
      trebleStave
        .addClef('treble')
        .addTimeSignature(`${measure.timeSignature.beats}/${measure.timeSignature.beatType}`);
      trebleStave.setContext(context).draw();

      const bassStave = new Stave(staveX, 140, staveWidth);
      bassStave
        .addClef('bass')
        .addTimeSignature(`${measure.timeSignature.beats}/${measure.timeSignature.beatType}`);
      bassStave.setContext(context).draw();

      const connectorType = (StaveConnector as unknown as { type?: Record<string, unknown> }).type;
      if (connectorType) {
        new StaveConnector(trebleStave, bassStave)
          .setType(connectorType.BRACE as never)
          .setContext(context)
          .draw();
        new StaveConnector(trebleStave, bassStave)
          .setType(connectorType.SINGLE_LEFT as never)
          .setContext(context)
          .draw();
        new StaveConnector(trebleStave, bassStave)
          .setType(connectorType.SINGLE_RIGHT as never)
          .setContext(context)
          .draw();
      }

      const trebleEvents = measure.events
        .filter((e) => e.staffIndex === 0)
        .sort((a, b) => a.startTick - b.startTick);
      const bassEvents = measure.events
        .filter((e) => e.staffIndex === 1)
        .sort((a, b) => a.startTick - b.startTick);

      if (trebleEvents.length > 0) {
        const trebleNotes = trebleEvents.map((e) => eventToStaveNote(e, 'treble'));
        const trebleVoice = new Voice({
          numBeats: measure.timeSignature.beats,
          beat_value: measure.timeSignature.beatType,
        }).setStrict(false);
        trebleVoice.addTickables(trebleNotes);
        new Formatter().joinVoices([trebleVoice]).format([trebleVoice], staveWidth - 75);
        trebleVoice.draw(context, trebleStave);
      }

      if (bassEvents.length > 0) {
        const bassNotes = bassEvents.map((e) => eventToStaveNote(e, 'bass'));
        const bassVoice = new Voice({
          num_beats: measure.timeSignature.beats,
          beat_value: measure.timeSignature.beatType,
        }).setStrict(false);
        bassVoice.addTickables(bassNotes);
        new Formatter().joinVoices([bassVoice]).format([bassVoice], staveWidth - 75);
        bassVoice.draw(context, bassStave);
      }
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : String(err));
    }
  }, [score, width]);

  
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const svg = container.querySelector('svg');
    if (!svg) return;
    const measureCount = Math.max(1, score.parts[0]?.measures?.length ?? 1);
    const cols = Math.max(1, Math.floor(Math.max(320, width - 24) / 260));
    const rows = Math.ceil(measureCount / cols);
    svg.setAttribute('height', String(Math.max(260, rows * 230 + 40)));
    svg.querySelectorAll('.note-label-overlay').forEach((el) => el.remove());
    if (!showNoteLabels) return;

    const noteHeads = svg.querySelectorAll('.vf-stavenote');
    const flatNotes: string[] = [];
    score.parts[0]?.measures?.[0]?.events?.forEach((ev) => {
      if (!ev.isRest) {
        ev.notes?.forEach((n) => flatNotes.push(n.scientific));
      }
    });

    noteHeads.forEach((node, idx) => {
      const pitch = flatNotes[idx];
      if (!pitch) return;
      const bbox = (node as SVGGraphicsElement).getBBox?.();
      if (!bbox || !bbox.width) return;
      const textEl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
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
  }, [score, showNoteLabels]);

  return (
    <div
      style={{
        background: '#ffffff',
        color: '#111827',
        borderRadius: '12px',
        boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
        overflowX: 'auto',
        padding: '8px',
        minHeight: '120px',
      }}
    >
      {renderError && (
        <div style={{ color: '#b91c1c', fontSize: '0.85rem', padding: '8px' }}>
          Staff render error: {renderError}
        </div>
      )}
      <div ref={containerRef} />
    </div>
  );
};
