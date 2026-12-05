import type { ScoreDocument, ScoreEvent } from '../types/score';

export interface MotifMatch {
  partIndex: number;
  staffIndex: 0 | 1;
  measureNumber: number;
  eventIds: string[];
  startTick: number;
  pitches: number[];
}

export interface MotifSearchOptions {
  transposed?: boolean;
  sameOctave?: boolean;
  staffIndex?: 0 | 1;
}

function getEvents(score: ScoreDocument, staffIndex?: 0 | 1) {
  const result: {
    event: ScoreEvent;
    partIndex: number;
    measureNumber: number;
  }[] = [];

  score.parts.forEach((part, partIndex) => {
    part.measures.forEach((measure) => {
      measure.events.forEach((event) => {
        if (event.isRest || event.notes.length === 0) return;
        if (staffIndex !== undefined && event.staffIndex !== staffIndex) return;

        result.push({
          event,
          partIndex,
          measureNumber: measure.number,
        });
      });
    });
  });

  return result.sort((a, b) => {
    if (a.partIndex !== b.partIndex) return a.partIndex - b.partIndex;
    if (a.measureNumber !== b.measureNumber) {
      return a.measureNumber - b.measureNumber;
    }
    if (a.event.staffIndex !== b.event.staffIndex) {
      return a.event.staffIndex - b.event.staffIndex;
    }
    if (a.event.voice !== b.event.voice) {
      return a.event.voice - b.event.voice;
    }
    return a.event.startTick - b.event.startTick;
  });
}

function getPitchSequence(events: ReturnType<typeof getEvents>) {
  return events.map(({ event }) => {
    return [...event.notes]
      .map((note) => note.midi)
      .sort((a, b) => a - b);
  });
}

export function searchMotif(
  score: ScoreDocument,
  motif: number[],
  options: MotifSearchOptions = {},
): MotifMatch[] {
  if (motif.length === 0 || motif.some((pitch) => !Number.isFinite(pitch))) {
    return [];
  }

  const transposed = options.transposed ?? false;
  const sameOctave = options.sameOctave ?? false;
  const events = getEvents(score, options.staffIndex);
  const matches: MotifMatch[] = [];

  const groups = new Map<string, typeof events>();

  for (const item of events) {
    const key = `${item.partIndex}:${item.event.staffIndex}:${item.event.voice}`;
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    const sequences = getPitchSequence(group);

    for (let start = 0; start <= group.length - motif.length; start++) {
      const candidate = sequences.slice(start, start + motif.length);

      const matchesExactly = candidate.every((chord, index) => {
        return chord.length === 1 && chord[0] === motif[index];
      });

      const matchesTransposed =
        transposed &&
        candidate.every((chord, index) => {
          if (chord.length !== 1) return false;

          const interval = motif[index] - motif[0];
          const candidateInterval = chord[0] - candidate[0][0];

          if (sameOctave) {
            return candidateInterval === interval;
          }

          return ((candidateInterval - interval) % 12 + 12) % 12 === 0;
        });

      if (!matchesExactly && !matchesTransposed) continue;

      const matchedItems = group.slice(start, start + motif.length);

      matches.push({
        partIndex: matchedItems[0].partIndex,
        staffIndex: matchedItems[0].event.staffIndex,
        measureNumber: matchedItems[0].measureNumber,
        eventIds: matchedItems.map((item) => item.event.id),
        startTick: matchedItems[0].event.startTick,
        pitches: candidate.map((chord) => chord[0]),
      });
    }
  }

  return matches;
}
export interface RhythmSearchOptions {
  proportional?: boolean;
  staffIndex?: 0 | 1;
}

export function searchRhythm(
  score: ScoreDocument,
  rhythm: number[],
  options: RhythmSearchOptions = {},
): MotifMatch[] {
  if (
    rhythm.length === 0 ||
    rhythm.some((duration) => !Number.isFinite(duration) || duration <= 0)
  ) {
    return [];
  }

  const events = getEvents(score, options.staffIndex);
  const groups = new Map<string, typeof events>();

  for (const item of events) {
    const key = `${item.partIndex}:${item.event.staffIndex}:${item.event.voice}`;
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  const matches: MotifMatch[] = [];

  for (const group of groups.values()) {
    for (let start = 0; start <= group.length - rhythm.length; start++) {
      const candidate = group
        .slice(start, start + rhythm.length)
        .map((item) => item.event.durationTicks);

      const matchesExactly = candidate.every(
        (duration, index) => duration === rhythm[index],
      );

      const matchesProportionally =
        options.proportional === true &&
        rhythm.length > 1 &&
        candidate.every((duration, index) => {
          const candidateRatio = duration / candidate[0];
          const motifRatio = rhythm[index] / rhythm[0];

          return Math.abs(candidateRatio - motifRatio) < 0.000001;
        });

      if (!matchesExactly && !matchesProportionally) continue;

      const matchedItems = group.slice(start, start + rhythm.length);

      matches.push({
        partIndex: matchedItems[0].partIndex,
        staffIndex: matchedItems[0].event.staffIndex,
        measureNumber: matchedItems[0].measureNumber,
        eventIds: matchedItems.map((item) => item.event.id),
        startTick: matchedItems[0].event.startTick,
        pitches: matchedItems.map((item) => item.event.notes[0]?.midi ?? 0),
      });
    }
  }

  return matches;
}

