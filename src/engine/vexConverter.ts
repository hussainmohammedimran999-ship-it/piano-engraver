import { StaveNote, Accidental } from 'vexflow';
import type { ScoreEvent, ClefType } from '../types/score';

const TICKS_TO_VEX_DURATION: Record<number, string> = {
  3840: 'w',
  2880: 'hd',
  1920: 'h',
  1440: 'qd',
  960: 'q',
  720: '8d',
  480: '8',
  240: '16',
  120: '32',
};

export function toVexKey(scientific: string): string {
  const match = scientific.match(/^([A-Ga-g][#b]{0,2})(-?\d+)$/);
  if (!match) return 'c/4';
  return `${match[1].toLowerCase()}/${match[2]}`;
}

export function eventToStaveNote(event: ScoreEvent, clef: ClefType): StaveNote {
  const isRest = event.notes.length === 0;
  const baseDur = TICKS_TO_VEX_DURATION[event.durationTicks] || 'q';
  const duration = isRest ? `${baseDur}r` : baseDur;

  const keys = isRest
    ? [clef === 'treble' ? 'b/4' : 'd/3']
    : event.notes.map((n) => toVexKey(n.scientific));

  const staveNote = new StaveNote({
    keys,
    duration,
    clef,
    autoStem: true,
  });

  if (!isRest) {
    event.notes.forEach((note, index) => {
      const accMatch = note.scientific.match(/^[A-Ga-g]([#b]{1,2}|n)/);
      if (accMatch) {
        staveNote.addModifier(new Accidental(accMatch[1]), index);
      }
    });
  }

  return staveNote;
}
