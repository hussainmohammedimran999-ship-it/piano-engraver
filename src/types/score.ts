export type ClefType = 'treble' | 'bass' | 'alto' | 'tenor';

export interface Pitch {
  scientific: string;
  midi: number;
  accidental?: string;
}

export interface ScoreEvent {
  id: string;
  startTick: number;
  durationTicks: number;
  staffIndex: 0 | 1;
  voice: 1 | 2;
  notes: Pitch[];
  isRest?: boolean;
  tieStart?: boolean;
}

export interface Measure {
  number: number;
  timeSignature: { beats: number; beatType: number };
  keySignature: string;
  events: ScoreEvent[];
}

export interface ScorePart {
  id: string;
  name: string;
  instrument: 'piano' | 'guitar' | 'strings';
  staves: Array<{
    index: 0 | 1;
    clef: ClefType;
  }>;
  measures: Measure[];
}

export interface ScoreDocument {
  id: string;
  title: string;
  composer: string;
  tempoBpm: number;
  ppq: 960;
  parts: ScorePart[];
}
