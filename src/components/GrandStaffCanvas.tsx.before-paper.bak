import React, { useEffect, useRef, useState } from 'react';
import { Renderer, Stave, StaveConnector, Voice, Formatter } from 'vexflow';
import type { ScoreDocument } from '../types/score';
import { eventToStaveNote } from '../engine/vexConverter';

interface Props {
  score: ScoreDocument;
  width: number;
  showNoteLabels?: boolean;
  highlightedEventIds?: string[];
}

export const GrandStaffCanvas: React.FC<Props> = ({
  score,
  width,
  showNoteLabels = true,
  highlightedEventIds = [],
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';
    setRenderError(null);

    try {
      const measures = score.parts[0]?.measures ?? [];

      const canvasWidth = Math.max(320, width - 24);
      const cols = Math.max(1, Math.floor((canvasWidth - 24) / 260));
      const rows = Math.max(1, Math.ceil(Math.max(1, measures.length) / cols));

      const canvasHeight = Math.max(270, rows * 230 + 40);
      const measureWidth = (canvasWidth - 40) / cols;
      const staveWidth = measureWidth - 12;

      const renderer = new Renderer(container, Renderer.Backends.SVG);
      renderer.resize(canvasWidth, canvasHeight);

      const context = renderer.getContext();
      const labelEntries: Array<string | null> = [];
      const highlightedEntries: boolean[] = [];

      measures.forEach((measure, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);

        const staveX = 20 + col * measureWidth;
        const staveY = 30 + row * 230;

        const trebleStave = new Stave(staveX, staveY, staveWidth);
        trebleStave
          .addClef('treble')
          .addTimeSignature(
            `${measure.timeSignature.beats}/${measure.timeSignature.beatType}`
          );
        trebleStave.setContext(context).draw();

        const bassStave = new Stave(staveX, staveY + 110, staveWidth);
        bassStave
          .addClef('bass')
          .addTimeSignature(
            `${measure.timeSignature.beats}/${measure.timeSignature.beatType}`
          );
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

        if (trebleEvents.length > 0) {
          const trebleNotes = trebleEvents.map((e) =>
            eventToStaveNote(e, 'treble')
          );

          const trebleVoice = new Voice({
            numBeats: measure.timeSignature.beats,
            beat_value: measure.timeSignature.beatType,
          }).setStrict(false);

          trebleVoice.addTickables(trebleNotes);

          new Formatter()
            .joinVoices([trebleVoice])
            .format([trebleVoice], staveWidth - 75);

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

        if (bassEvents.length > 0) {
          const bassNotes = bassEvents.map((e) =>
            eventToStaveNote(e, 'bass')
          );

          const bassVoice = new Voice({
            num_beats: measure.timeSignature.beats,
            beat_value: measure.timeSignature.beatType,
          }).setStrict(false);

          bassVoice.addTickables(bassNotes);

          new Formatter()
            .joinVoices([bassVoice])
            .format([bassVoice], staveWidth - 75);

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
        measures.forEach((_, index) => {
          const col = index % cols;
          const row = Math.floor(index / cols);

          const number = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'text'
          );

          number.setAttribute('x', String(20 + col * measureWidth + 5));
          number.setAttribute('y', String(30 + row * 230 + 20));
          number.setAttribute('font-size', '11');
          number.setAttribute('fill', '#64748b');
          number.textContent = String(index + 1);

          svg.appendChild(number);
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
  }, [score, width, showNoteLabels, highlightedEventIds]);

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
  );
};
