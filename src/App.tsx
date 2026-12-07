import * as Tone from 'tone';
import React, { useState, useEffect, useRef } from 'react';
import { Note, Chord } from 'tonal';
import type { ScoreDocument, ScoreEvent } from './types/score';
import { GrandStaffCanvas, type PageLayoutConfig, type ScoreTextConfig } from './components/GrandStaffCanvas';
import { audioEngine } from './engine/audioEngine';
import { searchMotif, searchRhythm } from './engine/motifSearch';
import { DevelopmentCenter } from './components/development/DevelopmentCenter';
let rangeStartBar = 0;
let rangeEndBar = 999;
const createEventId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `event-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
};

const INITIAL_SCORE: ScoreDocument = {
  id: 'proto-1',
  title: 'Grand Staff Prototype',
  composer: 'Teacher & Student',
  tempoBpm: 100,
  ppq: 960,
  parts: [
    {
      id: 'piano-1',
      name: 'Piano',
      instrument: 'piano',
      staves: [
        { index: 0, clef: 'treble' },
        { index: 1, clef: 'bass' },
      ],
      measures: [
        {
          number: 1,
          timeSignature: { beats: 4, beatType: 4 },
          keySignature: 'C',
          events: [
            {
              id: 'e1',
              startTick: 0,
              durationTicks: 1920,
              staffIndex: 0,
              voice: 1,
              notes: [
                { scientific: 'C4', midi: 60 },
                { scientific: 'E4', midi: 64 },
                { scientific: 'G4', midi: 67 },
              ],
            },
            {
              id: 'b1',
              startTick: 0,
              durationTicks: 1920,
              staffIndex: 1,
              voice: 1,
              notes: [
                { scientific: 'C3', midi: 48 },
                { scientific: 'G3', midi: 55 },
              ],
            },
          ],
        },
      ],
    },
  ],
};

type ScoreLibraryDocument = {
  id: string;
  title: string;
  composer: string;
  tempoBpm: number;
  measureMarkings: Record<number, { dynamic?: string; pedal?: boolean; expression?: string; pianoMarking?: string; repeat?: string; ending?: string; navigation?: string; placementOffset?: number }>;
  score: ScoreDocument;
  updatedAt: string;
};

const createDocumentId = () =>
  `score-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const PITCH_CLASSES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const DURATIONS = [
  { label: 'Whole', ticks: 3840 },
  { label: 'Dotted Half', ticks: 2880 },
  { label: 'Half', ticks: 1920 },
  { label: 'Dotted Quarter', ticks: 1440 },
  { label: 'Quarter', ticks: 960 },
  { label: 'Quarter Triplet', ticks: 640 },
  { label: 'Dotted Eighth', ticks: 720 },
  { label: 'Eighth', ticks: 480 },
  { label: 'Eighth Triplet', ticks: 320 },
  { label: 'Sixteenth', ticks: 240 },
];

const REST_SYMBOLS: Record<number, string> = {
  3840: '𝄻',
  1920: '𝄼',
  960: '𝄽',
  480: '𝄾',
};

export default function App() {
  const [showDevelopmentCenter, setShowDevelopmentCenter] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark' | 'amoled' | 'system'>(() => {
    const saved = localStorage.getItem('piano-engraver-theme');
    return saved === 'light' || saved === 'dark' || saved === 'amoled' || saved === 'system'
      ? saved : 'light';
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('piano-engraver-theme', theme);
  }, [theme]);
  // @ts-nocheck

  const setRangeStartBar = (v: number) => { rangeStartBar = v; };
  const setRangeEndBar = (v: number) => { rangeEndBar = v; };
  const [score, setScoreState] = useState<ScoreDocument>((() => {
      for (const storageKey of ['piano-engraver:v1', 'piano-engraver:v1:backup']) {
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.parts?.[0]?.measures?.length > 0) {
              return parsed;
            }
          }
        } catch {
          // Try next recovery key
        }
      }
      return INITIAL_SCORE;
    }));
  const scoreRef = useRef<ScoreDocument>(score);
  const pastRef = useRef<ScoreDocument[]>([]);
  const futureRef = useRef<ScoreDocument[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const quizModeRef = useRef(false);

  const syncHistoryFlags = () => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  };

  const setScore = (
    update: ScoreDocument | ((prev: ScoreDocument) => ScoreDocument)
  ) => {
    const current = scoreRef.current;
    const next = typeof update === 'function' ? update(current) : update;

    if (next === current) return;

    if (!quizModeRef.current) {
      pastRef.current.push(structuredClone(current));
      if (pastRef.current.length > 100) pastRef.current.shift();
      futureRef.current = [];
      syncHistoryFlags();
    }

    scoreRef.current = next;
    setScoreState(next);
  };

  const scoreMeasures = score.parts?.[0]?.measures ?? [];
  const [motifInput, setMotifInput] = useState('60, 62, 64');
  const [findTransposed, setFindTransposed] = useState(false);
const [motifMatches, setMotifMatches] = useState<ReturnType<typeof searchMotif>>([]);
const [motifMessage, setMotifMessage] = useState('');
const [rhythmInput, setRhythmInput] = useState('960, 480, 480');
const [rhythmSequence, setRhythmSequence] = useState<number[]>([]);
const [proportionalRhythm, setProportionalRhythm] = useState(false);
const [rhythmMatches, setRhythmMatches] = useState<ReturnType<typeof searchRhythm>>([]);
const [rhythmMessage, setRhythmMessage] = useState('');
  const totalScoreNotes = scoreMeasures.reduce(
    (sum, measure) => sum + measure.events.reduce(
      (count, event) => count + event.notes.length, 0
    ), 0
  );

  const keySignature = scoreMeasures[0]?.keySignature ?? "C";
  const setKeySignature = (nextKey: string) => {
    if (!nextKey) return;
    setScore((prev) => {
      const next = structuredClone(prev);
      if (!next.parts?.[0]?.measures) return prev;
      next.parts[0].measures.forEach((measure) => {
        measure.keySignature = nextKey;
      });
      return next;
    });
  };

  const meter = scoreMeasures[0]?.timeSignature ?? { beats: 4, beatType: 4 };
  const timeSignature = `${meter.beats}/${meter.beatType}`;
  const setTimeSignature = (nextMeter: string) => {
    const [beats, beatType] = nextMeter.split("/").map(Number);
    if (!Number.isFinite(beats) || !Number.isFinite(beatType) || beats <= 0 || beatType <= 0) {
      return;
    }
    setScore((prev) => {
      const next = structuredClone(prev);
      if (!next.parts?.[0]?.measures) return prev;
      next.parts[0].measures.forEach((measure) => {
        measure.timeSignature = { beats, beatType };
      });
      return next;
    });
  };
  const [tempoBpm, setTempoBpm] = useState<number>(INITIAL_SCORE.tempoBpm);
  const updateTempoBpm = (nextTempo: number) => {
    if (!Number.isFinite(nextTempo)) return;
    const clamped = Math.min(320, Math.max(20, Math.round(nextTempo)));
    setTempoBpm(clamped);
    setScore((prev) => {
      if (prev.tempoBpm === clamped) return prev;
      const next = structuredClone(prev);
      next.tempoBpm = clamped;
      return next;
    });
  };
  const [quizScore, setQuizScore] = useState<number>(0);
  const [quizStreak, setQuizStreak] = useState<number>(0);
  const [quizAttempts, setQuizAttempts] = useState<number>(0);
  const [activeArticulation, setActiveArticulation] = useState<"none" | "staccato" | "accent" | "tenuto">("none");
  const [tieNextNote, setTieNextNote] = useState<boolean>(false);
  const [keyboardInsertMode, setKeyboardInsertMode] = useState<boolean>(true);
  const [activeKeyPitch, setActiveKeyPitch] = useState<string | null>(null);
  const [keyboardOctaveOffset, setKeyboardOctaveOffset] = useState<number>(0);
  const baseOctave = 4 + keyboardOctaveOffset;
  const noteDefs = [
    { note: 'C', isSharp: false, octAdd: 0 },
    { note: 'C#', isSharp: true, octAdd: 0 },
    { note: 'D', isSharp: false, octAdd: 0 },
    { note: 'D#', isSharp: true, octAdd: 0 },
    { note: 'E', isSharp: false, octAdd: 0 },
    { note: 'F', isSharp: false, octAdd: 0 },
    { note: 'F#', isSharp: true, octAdd: 0 },
    { note: 'G', isSharp: false, octAdd: 0 },
    { note: 'G#', isSharp: true, octAdd: 0 },
    { note: 'A', isSharp: false, octAdd: 0 },
    { note: 'A#', isSharp: true, octAdd: 0 },
    { note: 'B', isSharp: false, octAdd: 0 },
    { note: 'C', isSharp: false, octAdd: 1 },
    { note: 'C#', isSharp: true, octAdd: 1 },
    { note: 'D', isSharp: false, octAdd: 1 },
    { note: 'D#', isSharp: true, octAdd: 1 },
    { note: 'E', isSharp: false, octAdd: 1 },
    { note: 'F', isSharp: false, octAdd: 1 },
    { note: 'F#', isSharp: true, octAdd: 1 },
    { note: 'G', isSharp: false, octAdd: 1 },
    { note: 'G#', isSharp: true, octAdd: 1 },
    { note: 'A', isSharp: false, octAdd: 1 },
    { note: 'A#', isSharp: true, octAdd: 1 },
    { note: 'B', isSharp: false, octAdd: 1 },
  ];
  const pianoKeys = noteDefs.map((d) => ({
    note: d.note,
    pitch: `${d.note}${baseOctave + d.octAdd}`,
    isSharp: d.isSharp,
  }));
  const INSTRUMENT_DEFINITIONS = [
  { id: 'grand-piano', label: 'Grand Piano', minMidi: 21, maxMidi: 108, rangeLabel: 'A0–C8', defaultClef: undefined },
  { id: 'harp', label: 'Concert Harp', minMidi: 24, maxMidi: 103, rangeLabel: 'C1–G7', defaultClef: undefined },
  { id: 'cello', label: 'Cello', minMidi: 36, maxMidi: 76, rangeLabel: 'C2–E5', defaultClef: 'bass' },
  { id: 'violin', label: 'Violin', minMidi: 55, maxMidi: 103, rangeLabel: 'G3–G7', defaultClef: 'treble' },
] as const;

const TRANSPOSING_PROFILES = [
  { id: 'concert', label: 'Concert Pitch (C)', semitones: 0 },
  { id: 'bb', label: 'Bb Instrument (+2)', semitones: 2 },
  { id: 'eb', label: 'Eb Instrument (-3)', semitones: -3 },
  { id: 'f-horn', label: 'F Instrument (+7)', semitones: 7 },
] as const;

const TIME_SIGNATURE_PRESETS = [
  { id: '4/4', label: '4/4', beats: 4, beatType: 4, grouping: '2+2' },
  { id: '3/4', label: '3/4', beats: 3, beatType: 4, grouping: '1+1+1' },
  { id: '6/8', label: '6/8', beats: 6, beatType: 8, grouping: '3+3' },
  { id: '5/4', label: '5/4', beats: 5, beatType: 4, grouping: '3+2' },
  { id: '7/8', label: '7/8', beats: 7, beatType: 8, grouping: '2+2+3' },
] as const;

const TUPLET_PRESETS = [
  { id: '3:2', label: '3:2 Triplet', actual: 3, normal: 2 },
  { id: '5:4', label: '5:4 Quintuplet', actual: 5, normal: 4 },
  { id: '6:4', label: '6:4 Sextuplet', actual: 6, normal: 4 },
  { id: '7:4', label: '7:4 Septuplet', actual: 7, normal: 4 },
] as const;

const PICKUP_PRESETS = [
  { id: '1/8', label: '1/8 Pickup', beats: 1, beatType: 8 },
  { id: '1/4', label: '1/4 Pickup', beats: 1, beatType: 4 },
  { id: '3/8', label: '3/8 Pickup', beats: 3, beatType: 8 },
  { id: '1/2', label: '1/2 Pickup', beats: 1, beatType: 2 },
] as const;

const [activeStaff, setActiveStaff] = useState<number>(0);
  const [activeVoice, setActiveVoice] = useState<1 | 2>(1);
  const [selectedDuration, setSelectedDuration] = useState<number>(960);
  const [chordStackMode, setChordStackMode] = useState<boolean>(false);
  const [chordsByMeasure, setChordsByMeasure] = useState<Record<number, string>>({});
  const [selectedAccidental, setSelectedAccidental] = useState<'' | '#' | 'b'>('');
  const [showNoteLabels, setShowNoteLabels] = useState<boolean>(true);
  const [layoutConfig, setLayoutConfig] = useState<PageLayoutConfig>({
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
  });
  const [selectedLyricMeasure, setSelectedLyricMeasure] = useState<number>(0);
  const [textConfig, setTextConfig] = useState<ScoreTextConfig>({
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
  });

  const optimizeLayout = () => {
    setLayoutConfig((prev) => ({
      ...prev,
      marginPx: 20,
      staffGapPx: 112,
      systemGapPx: 116,
      measuresPerSystem: 'auto',
      breakEveryMeasures: 4,
      scalePct: 100,
    }));
    setStatusMsg('Applied A9 layout optimisation (4-bar systems, balanced staff & system spacing).');
  };
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(window.innerWidth);

  useEffect(() => {
    const handleResize = () => {
      setContainerWidth(Math.min(window.innerWidth, 900));
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handlePianoKeyPress = async (rawPitch: string) => {
    const match = /^([A-G])([#b]?)(-?\d+)$/.exec(rawPitch);
    const pitch =
      match && selectedAccidental && !match[2]
        ? `${match[1]}${selectedAccidental}${match[3]}`
        : rawPitch;
    setActiveKeyPitch(pitch);
    window.setTimeout(() => {
      setActiveKeyPitch((cur) => (cur === pitch ? null : cur));
    }, 180);

    try {
      await Tone.start();
      const synth = new Tone.PolySynth(Tone.Synth).toDestination();
      synth.triggerAttackRelease(pitch, '8n');
      window.setTimeout(() => synth.dispose(), 800);
    } catch {
      // Audio context may be blocked
    }

    if (!keyboardInsertMode) return;

    const midi = Note.midi(pitch);
    if (midi === null) {
      setStatusMsg('Invalid piano note.');
      return;
    }

    setStatusMsg(null);

    setScore((prev) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;

      if (!measures || measures.length === 0) {
        setStatusMsg('No score measure is available.');
        return prev;
      }

      let targetIdx = Math.max(0, Math.min(rangeStartBar, measures.length - 1));
      let measure = measures[targetIdx];

      const dur = Math.max(1, selectedDuration || 960);
      const measureTicks =
        (measure.timeSignature.beats / measure.timeSignature.beatType) *
        4 *
        next.ppq;

      if (dur > measureTicks) {
        setStatusMsg('The selected note duration is longer than this measure.');
        return prev;
      }

      let staffEvents = measure.events.filter(
        (ev) => ev.staffIndex === activeStaff
      );

      const used = staffEvents.reduce(
        (max, ev) => Math.max(max, ev.startTick + ev.durationTicks),
        0
      );

      if (used + dur > measureTicks) {
        const template = measures[measures.length - 1];
        const fresh = structuredClone(template);
        fresh.number = template.number + 1;
        fresh.events = [];
        measures.push(fresh);

        targetIdx = measures.length - 1;
        measure = fresh;
        staffEvents = [];

        setRangeStartBar(targetIdx);
        setStatusMsg(`Auto-advanced to Measure ${targetIdx + 1}.`);
      }

      if (chordStackMode && staffEvents.length > 0) {
        const lastEvent = staffEvents[staffEvents.length - 1];

        if (!lastEvent.isRest) {
          const exists = lastEvent.notes.some(
            (note) => note.scientific === pitch
          );

          if (!exists) {
            lastEvent.notes.push({ scientific: pitch, midi });
            lastEvent.notes.sort((a, b) => a.midi - b.midi);
          }

          return next;
        }
      }

      const startTick = staffEvents.reduce(
        (max, ev) => Math.max(max, ev.startTick + ev.durationTicks),
        0
      );

      const newEvent: ScoreEvent = {
        id: createEventId(),
        startTick,
        durationTicks: dur,
        staffIndex: activeStaff,
        voice: activeVoice,
        notes: [{ scientific: pitch, midi }],
      };

      measure.events.push(newEvent);
      return next;
    });
  };

  const handleInsertRest = () => {
    setStatusMsg(null);
    setScore((prev) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (!measures || measures.length === 0) return prev;

      let targetIdx = Math.min(Math.max(activeMeasure, 0), measures.length - 1);
      let measure = measures[targetIdx];
      const dur = selectedDuration;
      const measureTicks =
        (measure.timeSignature?.beats ?? 4) *
        (next.ppq * 4) /
        (measure.timeSignature?.beatType ?? 4);

      if (dur > measureTicks) {
        setStatusMsg('The selected rest duration is longer than this measure.');
        return prev;
      }

      let staffEvents = measure.events.filter(
        (ev: any) => ev.staffIndex === activeStaff
      );
      const used = staffEvents.reduce(
        (max: number, ev: any) => Math.max(max, ev.startTick + ev.durationTicks),
        0
      );

      if (used + dur > measureTicks) {
        const fresh = {
          number: measures.length + 1,
          timeSignature: measure.timeSignature ?? { beats: 4, beatType: 4 },
          keySignature: measure.keySignature ?? 'C',
          events: [],
        };
        measures.push(fresh);
        targetIdx = measures.length - 1;
        measure = fresh;
        staffEvents = [];
        setRangeStartBar(targetIdx);
        setStatusMsg(`Auto-advanced to Measure ${targetIdx + 1}.`);
      }

      const startTick = staffEvents.reduce(
        (max: number, ev: any) => Math.max(max, ev.startTick + ev.durationTicks),
        0
      );

      measure.events.push({
        id: createEventId(),
        startTick,
        durationTicks: dur,
        staffIndex: activeStaff,
        voice: activeVoice,
        isRest: true,
        notes: [],
      });
      return next;
    });
  };


  const [quizMode, setQuizMode] = useState<boolean>(false);
  const [quizType, setQuizType] = useState<'sight-reading' | 'chord' | 'interval' | 'key-sig'>('sight-reading');
const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [quizTargetLabel, setQuizTargetLabel] = useState<string>('C4');
  const [quizPitches, setQuizPitches] = useState<string[]>(['C4']);
  const [quizOptions, setQuizOptions] = useState<string[]>(['C4', 'D4', 'E4', 'G4']);
  const [savedCompositionBackup, setSavedCompositionBackup] = useState<any>(null);
  const [lastAutosaveAt, setLastAutosaveAt] = useState<string | null>(null);
  const [autosaveError, setAutosaveError] = useState<boolean>(false);

  useEffect(() => {
    if (quizMode) return;

    const saveTimer = window.setTimeout(() => {
      try {
        const serialized = JSON.stringify(score);
        localStorage.setItem('piano-engraver:v1', serialized);
        localStorage.setItem('piano-engraver:v1:backup', serialized);
        setLastAutosaveAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        setAutosaveError(false);
      } catch (error) {
        console.error('Could not autosave score:', error);
        setAutosaveError(true);
      }
    }, 300);

    return () => window.clearTimeout(saveTimer);
  }, [score, quizMode]);


  const playQuizAudio = async (pitchesToPlay: string[], isChord: boolean) => {
    try {
      await Tone.start();
      const synth = new Tone.PolySynth(Tone.Synth).toDestination();
      if (isChord) {
        synth.triggerAttackRelease(pitchesToPlay, '2n');
      } else {
        synth.triggerAttackRelease(pitchesToPlay[0] || 'C4', '4n');
      }
      window.setTimeout(() => synth.dispose(), 1200);
    } catch {
      // Ignore audio block
    }
  };

  const applyQuizPromptToStaff = (pitchesForStaff: string[]) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const first = next.parts?.[0]?.measures?.[0];
      if (!first) return prev;

      first.events = [
        ...(first.events ?? []).filter((event: any) => event.staffIndex !== 0),
        {
          id: createEventId(),
          startTick: 0,
          durationTicks: 3840,
          staffIndex: 0,
          voice: 1,
          notes: pitchesForStaff.map((scientific) => ({
            scientific,
            midi: Note.midi(scientific) ?? 60,
          })),
        },
      ];
      return next;
    });
  };

  const generateNextQuizPrompt = (mode: 'sight-reading' | 'chord' | 'interval' | 'key-sig' = quizType) => {
    setQuizFeedback(null);
    if (mode === 'sight-reading') {
      const pool = [
        { pitch: 'C4', label: 'C4' },
        { pitch: 'D4', label: 'D4' },
        { pitch: 'E4', label: 'E4' },
        { pitch: 'F4', label: 'F4' },
        { pitch: 'G4', label: 'G4' },
        { pitch: 'A4', label: 'A4' },
        { pitch: 'B4', label: 'B4' },
        { pitch: 'C5', label: 'C5' },
        { pitch: 'F3', label: 'F3' },
        { pitch: 'G3', label: 'G3' },
        { pitch: 'A3', label: 'A3' },
        { pitch: 'C3', label: 'C3' },
      ];
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      const distractors = pool
        .filter((item) => item.label !== chosen.label)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .map((d) => d.label);
      const choices = [chosen.label, ...distractors].sort(() => Math.random() - 0.5);

      setQuizTargetLabel(chosen.label);
      setQuizPitches([chosen.pitch]);
      setQuizOptions(choices);
      applyQuizPromptToStaff([chosen.pitch]);
      void playQuizAudio([chosen.pitch], false);
    } else if (mode === "interval") {
      const bank = [
        { label: "Major 3rd (C4–E4)", pitches: ["C4", "E4"] },
        { label: "Perfect 4th (C4–F4)", pitches: ["C4", "F4"] },
        { label: "Perfect 5th (C4–G4)", pitches: ["C4", "G4"] },
        { label: "Minor 6th (C4–Ab4)", pitches: ["C4", "Ab4"] },
        { label: "Major 6th (C4–A4)", pitches: ["C4", "A4"] },
        { label: "Octave (C4–C5)", pitches: ["C4", "C5"] },
      ];
      const chosen = bank[Math.floor(Math.random() * bank.length)];
      const choices = [chosen.label, ...bank.filter(b => b.label !== chosen.label).sort(() => Math.random() - 0.5).slice(0, 3).map(d => d.label)].sort(() => Math.random() - 0.5);
      setQuizTargetLabel(chosen.label); setQuizPitches(chosen.pitches); setQuizOptions(choices);
      applyQuizPromptToStaff(chosen.pitches); void playQuizAudio(chosen.pitches, true);
    } else if (mode === "key-sig") {
      const bank = [
        { label: "G Major (1 Sharp: F#)", pitches: ["G4", "F#4", "G4"] },
        { label: "D Major (2 Sharps: F#, C#)", pitches: ["D4", "F#4", "C#5"] },
        { label: "A Major (3 Sharps: F#, C#, G#)", pitches: ["A4", "C#5", "G#4"] },
        { label: "F Major (1 Flat: Bb)", pitches: ["F4", "Bb4", "F4"] },
        { label: "Bb Major (2 Flats: Bb, Eb)", pitches: ["Bb3", "Eb4", "Bb4"] },
        { label: "Eb Major (3 Flats: Bb, Eb, Ab)", pitches: ["Eb4", "Ab4", "Bb4"] },
      ];
      const chosen = bank[Math.floor(Math.random() * bank.length)];
      const choices = [chosen.label, ...bank.filter(b => b.label !== chosen.label).sort(() => Math.random() - 0.5).slice(0, 3).map(d => d.label)].sort(() => Math.random() - 0.5);
      setQuizTargetLabel(chosen.label); setQuizPitches(chosen.pitches); setQuizOptions(choices);
      applyQuizPromptToStaff(chosen.pitches); void playQuizAudio(chosen.pitches, true);
    } else {
      const chordBank = [
        { label: 'C Major', pitches: ['C4', 'E4', 'G4'] },
        { label: 'D Minor', pitches: ['D4', 'F4', 'A4'] },
        { label: 'E Minor', pitches: ['E4', 'G4', 'B4'] },
        { label: 'F Major', pitches: ['F4', 'A4', 'C5'] },
        { label: 'G Major', pitches: ['G4', 'B4', 'D5'] },
        { label: 'A Minor', pitches: ['A3', 'C4', 'E4'] },
      ];
      const chosen = chordBank[Math.floor(Math.random() * chordBank.length)];
      const distractors = chordBank
        .filter((item) => item.label !== chosen.label)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .map((d) => d.label);
      const choices = [chosen.label, ...distractors].sort(() => Math.random() - 0.5);

      setQuizTargetLabel(chosen.label);
      setQuizPitches(chosen.pitches);
      setQuizOptions(choices);
      applyQuizPromptToStaff(chosen.pitches);
      void playQuizAudio(chosen.pitches, true);
    }
  };

  const handleToggleQuizMode = () => {
    if (!quizMode) {
      quizModeRef.current = true;
      setSavedCompositionBackup(structuredClone(score));
      setQuizMode(true);
      setQuizScore(0);
      (setQuizStreak(0), setQuizAttempts((a: number) => a + 1));
      setActiveMeasure(0);
      generateNextQuizPrompt(quizType);
    } else {
      setQuizMode(false);
      setQuizFeedback(null);
      if (savedCompositionBackup) {
        setScore(savedCompositionBackup);
        setSavedCompositionBackup(null);
      }
      quizModeRef.current = false;
    }
  };

  const handleAnswerQuiz = (choice: string) => {
    if (choice === quizTargetLabel) {
      setQuizScore((s) => s + 1);
      setQuizStreak((st) => st + 1);
      setQuizFeedback(`Correct! That is ${quizTargetLabel}.`);
      window.setTimeout(() => {
        generateNextQuizPrompt(quizType);
      }, 650);
    } else {
      (setQuizStreak(0), setQuizAttempts((a: number) => a + 1));
      setQuizFeedback(`Not quite (${choice}). Target: ${quizTargetLabel}.`);
    }
  };

  
  const [isPlayingScore, setIsPlayingScore] = useState<boolean>(false);
const playbackTimersRef = useRef<number[]>([]);

  const stopScorePlayback = () => {
    if (loopTimeoutRef.current !== null) {
      window.clearTimeout(loopTimeoutRef.current);
      loopTimeoutRef.current = null;
    }
    playbackTimersRef.current.forEach((id) => window.clearTimeout(id));
    playbackTimersRef.current = [];
    setIsPlayingScore(false);
  };

    
  const [selectedDynamic, setSelectedDynamic] = useState<string>('mf');
  const [measureMarkings, setMeasureMarkings] = useState<Record<number, { dynamic?: string; pedal?: boolean; expression?: string; pianoMarking?: string; repeat?: string; ending?: string; navigation?: string; placementOffset?: number }>>({});
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const setMeasurePianoMarking = (marking?: string) => {
    setMeasureMarkings((prev) => ({
      ...prev,
      [rangeStartBar]: {
        ...prev[rangeStartBar],
        pianoMarking: marking,
      },
    }));
    setStatusMsg(
      marking
        ? `Set piano marking (${marking}) on bar ${rangeStartBar + 1}.`
        : `Cleared piano marking on bar ${rangeStartBar + 1}.`
    );
  };

  const addStaff = () => {
    let nextIdx = 0;
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const staves = next.parts?.[0]?.staves;
      if (Array.isArray(staves)) {
        nextIdx = staves.length;
        const defaultClef = nextIdx % 2 === 0 ? 'treble' : 'bass';
        staves.push({ index: nextIdx, clef: defaultClef });
      }
      return next;
    });
    setActiveStaff(nextIdx);
    setStatusMsg(`Added Staff ${nextIdx + 1}.`);
  };

  const removeActiveStaff = () => {
    const staves = score?.parts?.[0]?.staves;
    if (!Array.isArray(staves) || staves.length <= 1) {
      setStatusMsg('Cannot remove the last remaining staff.');
      return;
    }
    const removedIdx = Math.max(0, Math.min(activeStaff, staves.length - 1));
    const nextActive = Math.max(0, Math.min(removedIdx, staves.length - 2));
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const curStaves = next.parts?.[0]?.staves;
      if (!Array.isArray(curStaves) || curStaves.length <= 1) return prev;
      const filtered = curStaves
        .filter((_: any, i: number) => i !== removedIdx)
        .map((s: any, i: number) => ({ ...s, index: i }));
      next.parts[0].staves = filtered;
      if (Array.isArray(next.parts?.[0]?.measures)) {
        for (const m of next.parts[0].measures) {
          if (Array.isArray(m.events)) {
            m.events = m.events
              .filter((ev: any) => ev.staffIndex !== removedIdx)
              .map((ev: any) => ({
                ...ev,
                staffIndex: ev.staffIndex > removedIdx ? ev.staffIndex - 1 : ev.staffIndex,
              }));
          }
        }
      }
      return next;
    });
    setActiveStaff(nextActive);
    setStatusMsg(`Removed Staff ${removedIdx + 1}; active staff is now Staff ${nextActive + 1}.`);
  };

  const applyTimeSignaturePreset = (presetId: string) => {
    const preset = TIME_SIGNATURE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const barIdx = Math.max(0, rangeStartBar);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (!Array.isArray(measures) || measures.length === 0) return prev;
      const targetIdx = Math.min(barIdx, measures.length - 1);
      for (let i = targetIdx; i < measures.length; i++) {
        measures[i].timeSignature = { beats: preset.beats, beatType: preset.beatType };
        measures[i].beatGrouping = preset.grouping;
      }
      return next;
    });
    setStatusMsg(`Set time signature ${preset.label} (grouping ${preset.grouping}) from bar ${barIdx + 1}.`);
  };

  const setMeasureBeatGrouping = (grouping: string) => {
    const barIdx = Math.max(0, rangeStartBar);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (!Array.isArray(measures) || measures.length === 0) return prev;
      const targetIdx = Math.min(barIdx, measures.length - 1);
      measures[targetIdx].beatGrouping = grouping;
      return next;
    });
    setStatusMsg(`Set bar ${barIdx + 1} beat grouping to ${grouping}.`);
  };

  const validateMeasureRhythm = () => {
    const measures = score?.parts?.[0]?.measures;
    if (!Array.isArray(measures) || measures.length === 0) {
      setStatusMsg('No measures available to validate rhythm.');
      return;
    }
    const barIdx = Math.max(0, Math.min(rangeStartBar, measures.length - 1));
    const m = measures[barIdx];
    const beats = Number(m?.timeSignature?.beats ?? 4);
    const beatType = Number(m?.timeSignature?.beatType ?? 4);
    const divisions = Number(m?.divisions ?? 4);
    const expectedTicks = Math.max(1, Math.round((beats * (4 / Math.max(1, beatType))) * divisions));
    const events = Array.isArray(m?.events)
      ? m.events.filter((ev: any) => ev.staffIndex === activeStaff)
      : [];
    const actualTicks = events.reduce((sum: number, ev: any) => {
      const dur = Number(ev?.duration ?? ev?.durationTicks ?? 0);
      return sum + (Number.isFinite(dur) ? dur : 0);
    }, 0);
    const status =
      actualTicks === expectedTicks
        ? 'Balanced'
        : actualTicks < expectedTicks
          ? 'Underfull'
          : 'Overfull';
    setStatusMsg(
      `Bar ${barIdx + 1} Staff ${activeStaff + 1} (${beats}/${beatType}): ${status} (${actualTicks}/${expectedTicks} ticks).`
    );
  };

  const applyTupletToActiveMeasure = (presetId: string) => {
    const preset = TUPLET_PRESETS.find((t) => t.id === presetId);
    if (!preset) return;
    const barIdx = Math.max(0, rangeStartBar);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (!Array.isArray(measures) || measures.length === 0) return prev;
      const targetIdx = Math.min(barIdx, measures.length - 1);
      const m = measures[targetIdx];
      const divisions = Number(m?.divisions ?? 4);
      const spanTicks = Math.max(1, preset.normal * (divisions / 2));
      const tuplets = Array.isArray(m.tuplets) ? [...m.tuplets] : [];
      tuplets.push({
        id: `tuplet-${Date.now()}-${tuplets.length + 1}`,
        actual: preset.actual,
        normal: preset.normal,
        label: preset.label,
        staffIndex: activeStaff,
        spanTicks,
      });
      m.tuplets = tuplets;
      return next;
    });
    setStatusMsg(`Added ${preset.label} on bar ${barIdx + 1}, staff ${activeStaff + 1}.`);
  };

  const applyPickupMeasure = (presetId: string) => {
    const preset = PICKUP_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const barIdx = Math.max(0, rangeStartBar);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (!Array.isArray(measures) || measures.length === 0) return prev;
      const targetIdx = Math.min(barIdx, measures.length - 1);
      const m = measures[targetIdx];
      const divisions = Number(m?.divisions ?? 4);
      const pickupTicks = Math.max(1, Math.round((preset.beats * (4 / Math.max(1, preset.beatType))) * divisions));
      m.isPickup = true;
      m.pickupBeats = preset.beats;
      m.pickupBeatType = preset.beatType;
      m.pickupTicks = pickupTicks;
      return next;
    });
    setStatusMsg(`Set bar ${barIdx + 1} as pickup (${preset.beats}/${preset.beatType}).`);
  };

  const buildBlankMeasure = (template: any, measureNumber: number) => ({
    number: measureNumber,
    timeSignature: template?.timeSignature ?? { beats: 4, beatType: 4 },
    divisions: template?.divisions ?? 4,
    events: [],
  });

  const appendMeasure = () => {
    let nextIdx = 0;
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (!Array.isArray(measures)) return prev;
      const template = measures[measures.length - 1];
      measures.push(buildBlankMeasure(template, measures.length + 1));
      measures.forEach((m: any, idx: number) => {
        m.number = idx + 1;
      });
      nextIdx = measures.length - 1;
      return next;
    });
    setRangeStartBar(nextIdx);
    setStatusMsg(`Added measure ${nextIdx + 1}.`);
  };

  const insertMeasureBeforeActive = () => {
    const measures = score?.parts?.[0]?.measures;
    const insertIdx = Array.isArray(measures) && measures.length > 0
      ? Math.max(0, Math.min(rangeStartBar, measures.length))
      : 0;
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const list = next.parts?.[0]?.measures;
      if (!Array.isArray(list)) return prev;
      const clamped = Math.max(0, Math.min(insertIdx, list.length));
      const template = list[Math.max(0, Math.min(clamped, list.length - 1))];
      list.splice(clamped, 0, buildBlankMeasure(template, clamped + 1));
      list.forEach((m: any, idx: number) => {
        m.number = idx + 1;
      });
      return next;
    });
    setRangeStartBar(insertIdx);
    setStatusMsg(`Inserted measure at bar ${insertIdx + 1}.`);
  };

  const deleteActiveMeasure = () => {
    const measures = score?.parts?.[0]?.measures;
    if (!Array.isArray(measures) || measures.length === 0) return;
    const delIdx = Math.max(0, Math.min(rangeStartBar, measures.length - 1));
    const nextIdx = measures.length <= 1 ? 0 : Math.min(delIdx, measures.length - 2);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const list = next.parts?.[0]?.measures;
      if (!Array.isArray(list) || list.length === 0) return prev;
      const target = Math.max(0, Math.min(delIdx, list.length - 1));
      if (list.length === 1) {
        const template = list[0];
        next.parts[0].measures = [buildBlankMeasure(template, 1)];
      } else {
        list.splice(target, 1);
        list.forEach((m: any, idx: number) => {
          m.number = idx + 1;
        });
      }
      return next;
    });
    setRangeStartBar(nextIdx);
    setStatusMsg(`Deleted measure ${delIdx + 1}; active bar is now ${nextIdx + 1}.`);
  };

  const setPartTransposition = (profileId: string) => {
    const profile = TRANSPOSING_PROFILES.find((p) => p.id === profileId);
    if (!profile) return;
    setScore((prev: any) => {
      const next = structuredClone(prev);
      if (next.parts?.[0]) {
        next.parts[0].transpositionId = profile.id;
        next.parts[0].transpositionSemitones = profile.semitones;
        next.parts[0].transpositionLabel = profile.label;
      }
      return next;
    });
    setStatusMsg(`Set transposition to ${profile.label}.`);
  };

  const applyInstrumentChangeAtBar = (instrumentId: string) => {
    const def = INSTRUMENT_DEFINITIONS.find((item) => item.id === instrumentId) ?? INSTRUMENT_DEFINITIONS[0];
    const barIndex = Math.max(0, rangeStartBar);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      if (next.parts?.[0]) {
        next.parts[0].instrument = def.id;
        next.parts[0].instrumentRange = {
          minMidi: def.minMidi,
          maxMidi: def.maxMidi,
          rangeLabel: def.rangeLabel,
        };
        const existing = Array.isArray(next.parts[0].instrumentChanges)
          ? next.parts[0].instrumentChanges.filter((c: any) => c.barIndex !== barIndex)
          : [];
        existing.push({
          barIndex,
          instrumentId: def.id,
          label: def.label,
          rangeLabel: def.rangeLabel,
        });
        existing.sort((a: any, b: any) => a.barIndex - b.barIndex);
        next.parts[0].instrumentChanges = existing;
      }
      return next;
    });
    setStatusMsg(`Inserted instrument change (${def.label}) at bar ${barIndex + 1}.`);
  };

  const setActiveStaffName = (name: string) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const staves = next.parts?.[0]?.staves;
      if (Array.isArray(staves)) {
        const target = staves.find((s: any) => s.index === activeStaff) ?? staves[activeStaff];
        if (target) {
          target.name = name;
        }
      }
      return next;
    });
    setStatusMsg(`Set Staff ${activeStaff + 1} name to "${name || 'Untitled'}".`);
  };

  const setStaffGroupLabel = (groupName: string) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      if (next.parts?.[0]) {
        next.parts[0].groupName = groupName;
      }
      return next;
    });
    setStatusMsg(`Set staff group name to "${groupName || 'Default Group'}".`);
  };

  const setStaffBracketStyle = (bracket: 'brace' | 'bracket' | 'line' | 'none') => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const staves = next.parts?.[0]?.staves;
      if (Array.isArray(staves)) {
        const target = staves.find((s: any) => s.index === activeStaff) ?? staves[activeStaff];
        if (target) {
          target.bracket = bracket;
        }
      }
      return next;
    });
    setStatusMsg(`Set Staff ${activeStaff + 1} bracket to ${bracket}.`);
  };

  const applyGrandStaffSetup = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      if (next.parts?.[0]) {
        next.parts[0].grandStaff = true;
        const staves = Array.isArray(next.parts[0].staves) ? [...next.parts[0].staves] : [];
        if (staves.length < 2) {
          staves.length = 0;
          staves.push({ index: 0, clef: 'treble' }, { index: 1, clef: 'bass' });
        } else {
          staves[0] = { ...staves[0], index: 0, clef: staves[0]?.clef || 'treble' };
          staves[1] = { ...staves[1], index: 1, clef: staves[1]?.clef || 'bass' };
        }
        next.parts[0].staves = staves.map((s: any, idx: number) => ({ ...s, index: idx }));
      }
      return next;
    });
    setActiveStaff((prev) => (prev === 1 ? 1 : 0));
    setStatusMsg('Configured Grand Staff (Treble + Bass) on Part 1.');
  };

  const setPartInstrument = (instrumentId: string) => {
    const def = INSTRUMENT_DEFINITIONS.find((item) => item.id === instrumentId);
    if (!def) return;
    setScore((prev: any) => {
      const next = structuredClone(prev);
      if (next.parts?.[0]) {
        next.parts[0].instrument = def.id;
        next.parts[0].instrumentRange = {
          minMidi: def.minMidi,
          maxMidi: def.maxMidi,
          rangeLabel: def.rangeLabel,
        };
        if (def.defaultClef && Array.isArray(next.parts[0].staves)) {
          const target =
            next.parts[0].staves.find((s: any) => s.index === activeStaff) ??
            next.parts[0].staves[activeStaff];
          if (target) {
            target.clef = def.defaultClef;
          }
        }
      }
      return next;
    });
    setStatusMsg(`Set instrument to ${def.label} (${def.rangeLabel}).`);
  };

  const setActiveStaffClef = (clef: string) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const staves = next.parts?.[0]?.staves;
      if (Array.isArray(staves)) {
        const target = staves.find((s: any) => s.index === activeStaff) ?? staves[activeStaff];
        if (target) {
          target.clef = clef;
        }
      }
      return next;
    });
    setStatusMsg(`Set staff ${activeStaff + 1} clef to ${clef}.`);
  };

  const setMeasureRepeat = (repeat?: string) => {
    setMeasureMarkings((prev) => ({
      ...prev,
      [rangeStartBar]: {
        ...prev[rangeStartBar],
        repeat,
      },
    }));
    setStatusMsg(
      repeat
        ? `Set repeat (${repeat}) on bar ${rangeStartBar + 1}.`
        : `Cleared repeat on bar ${rangeStartBar + 1}.`
    );
  };

  const setMeasureEnding = (ending?: string) => {
    setMeasureMarkings((prev) => ({
      ...prev,
      [rangeStartBar]: {
        ...prev[rangeStartBar],
        ending,
      },
    }));
    setStatusMsg(
      ending
        ? `Set volta ending (${ending}) on bar ${rangeStartBar + 1}.`
        : `Cleared volta ending on bar ${rangeStartBar + 1}.`
    );
  };

  const setMeasureNavigation = (navigation?: string) => {
    setMeasureMarkings((prev) => ({
      ...prev,
      [rangeStartBar]: {
        ...prev[rangeStartBar],
        navigation,
      },
    }));
    setStatusMsg(
      navigation
        ? `Set navigation mark (${navigation}) on bar ${rangeStartBar + 1}.`
        : `Cleared navigation mark on bar ${rangeStartBar + 1}.`
    );
  };

  const adjustMeasurePlacementOffset = (deltaPx: number) => {
    setMeasureMarkings((prev) => {
      const current = prev[rangeStartBar]?.placementOffset ?? 0;
      const nextOffset = deltaPx === 0 ? 0 : current + deltaPx;
      setStatusMsg(`Set bar ${rangeStartBar + 1} symbol lane offset to ${nextOffset}px.`);
      return {
        ...prev,
        [rangeStartBar]: {
          ...prev[rangeStartBar],
          placementOffset: nextOffset,
        },
      };
    });
  };

  const toggleMeasurePedal = () => {
    setMeasureMarkings((prev) => ({
      ...prev,
      [rangeStartBar]: {
        ...prev[rangeStartBar],
        pedal: !prev[rangeStartBar]?.pedal,
      },
    }));
  };

  const applyMeasureDynamic = (dyn: string) => {
    setSelectedDynamic(dyn);
    setMeasureMarkings((prev) => ({
      ...prev,
      [rangeStartBar]: {
        ...prev[rangeStartBar],
        dynamic: dyn,
      },
    }));
  };

  const setMeasureExpression = (expr?: string) => {
    setMeasureMarkings((prev) => {
      const current = prev[rangeStartBar] ?? {};
      const nextEntry = { ...current };
      if (!expr) {
        delete nextEntry.expression;
      } else {
        nextEntry.expression = expr;
      }
      return {
        ...prev,
        [rangeStartBar]: nextEntry,
      };
    });
  };

  const handleExportJson = () => {
    const bundle = {
      version: 1,
      exportedAt: new Date().toISOString(),
      scoreTitle,
      scoreComposer,
      keySignature,
      timeSignature,
      tempoBpm,
      measureMarkings,
      score,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'piano-engraver-score.json';
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Saved score backup (piano-engraver-score.json).');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const nextScore = parsed?.score ?? parsed;

        const validParts =
          Array.isArray(nextScore?.parts) &&
          nextScore.parts.length > 0 &&
          nextScore.parts.every((part: any) =>
            Array.isArray(part?.measures) &&
            part.measures.every((measure: any) =>
              Array.isArray(measure?.events)
            )
          );

        const hasMeasures =
          validParts &&
          nextScore.parts.some((part: any) => part.measures.length > 0);

        if (!hasMeasures) {
          setStatusMsg('Invalid score JSON: no valid score parts or measures.');
          return;
        }

        const importedScore = structuredClone(nextScore) as ScoreDocument;

        const importedTitle =
          typeof parsed.scoreTitle === 'string'
            ? parsed.scoreTitle
            : importedScore.title;

        const importedComposer =
          typeof parsed.scoreComposer === 'string'
            ? parsed.scoreComposer
            : importedScore.composer;

        const importedTempo =
          Number.isFinite(parsed.tempoBpm) && parsed.tempoBpm > 0
            ? parsed.tempoBpm
            : importedScore.tempoBpm;

        if (typeof importedTitle === 'string') {
          importedScore.title = importedTitle;
          setScoreTitle(importedTitle);
        }

        if (typeof importedComposer === 'string') {
          importedScore.composer = importedComposer;
          setScoreComposer(importedComposer);
        }

        if (Number.isFinite(importedTempo) && importedTempo > 0) {
          importedScore.tempoBpm = importedTempo;
          setTempoBpm(importedTempo);
        }

        setScore(importedScore);

        if (parsed.measureMarkings &&
            typeof parsed.measureMarkings === 'object') {
          setMeasureMarkings(parsed.measureMarkings);
        }

        setActiveMeasure(0);
        setStatusMsg(`Loaded "${file.name}".`);
      } catch {
        setStatusMsg('Failed to parse JSON score file.');
      }
    };

    reader.onerror = () => {
      setStatusMsg('Could not read the selected score file.');
    };

    reader.readAsText(file);
    e.target.value = '';
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
        ev.preventDefault();
        handleRedo();
        return;
      }

      if (ev.code === 'Space') {
        ev.preventDefault();
        void handlePlayScore();
        return;
      }

      const keyUpper = ev.key.toUpperCase();
      if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && ['A', 'B', 'C', 'D', 'E', 'F', 'G'].includes(keyUpper)) {
        ev.preventDefault();
        const oct = 4 + keyboardOctaveOffset;
        void handlePianoKeyPress(`${keyUpper}${oct}`);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
    
  const handleInsertMeasureAfter = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (!Array.isArray(measures) || measures.length === 0) return prev;

      const selected = Math.max(0, Math.min(rangeStartBar, measures.length - 1));
      const fresh = structuredClone(measures[selected]);
      fresh.events = [];

      const at = selected + 1;
      measures.splice(at, 0, fresh);
      measures.forEach((measure: any, index: number) => {
        measure.number = index + 1;
      });

      setActiveMeasure(at);
      setStatusMsg(`Inserted Measure ${at + 1}.`);
      return next;
    });
  };

  const handleDeleteMeasure = () => {
    const measures = scoreRef.current.parts?.[0]?.measures ?? [];
    if (!measures.length) return;

    const wasSoleMeasure = measures.length === 1;
    const idx = Math.max(0, Math.min(rangeStartBar, measures.length - 1));

    setScore((prev: any) => {
      const next = structuredClone(prev);
      const currentMeasures = next.parts?.[0]?.measures;
      if (!Array.isArray(currentMeasures) || !currentMeasures.length) return prev;

      if (currentMeasures.length === 1) {
        currentMeasures[0].events = [];
        return next;
      }

      currentMeasures.splice(idx, 1);
      currentMeasures.forEach((measure: any, index: number) => {
        measure.number = index + 1;
      });
      return next;
    });

    const nextIdx = wasSoleMeasure ? 0 : Math.min(idx, measures.length - 2);
    setActiveMeasure(nextIdx);
    setRangeStartBar(nextIdx);
    setStatusMsg(wasSoleMeasure ? "Cleared sole measure." : `Removed bar; now on Measure ${nextIdx + 1}.`);
  };

  const handleClearCurrentBar = () => {
    const measures = scoreRef.current.parts?.[0]?.measures ?? [];
    if (!measures[rangeStartBar]) return;

    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      if (!measure) return prev;
      measure.events = [];
      return next;
    });

    setStatusMsg(`Cleared Measure ${rangeStartBar + 1}.`);
  };

  
  const [scoreTitle, setScoreTitle] = useState<string>("Untitled Piano Piece");
  const [scoreComposer, setScoreComposer] = useState<string>("Composer");

  const [scoreDocuments, setScoreDocuments] = useState<ScoreLibraryDocument[]>(() => {
    try {
      const raw = localStorage.getItem('piano-engraver:documents:v1');
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length > 0 &&
          parsed.every((item: any) =>
            typeof item.id === 'string' &&
            item.score?.parts?.[0]?.measures &&
            Array.isArray(item.score.parts[0].measures)
          )) {
        return parsed;
      }
    } catch {
      // Start with the current score if the library cannot be read.
    }

    return [{
      id: createDocumentId(),
      title: scoreTitle,
      composer: scoreComposer,
      tempoBpm,
      measureMarkings: structuredClone(measureMarkings),
      score: structuredClone(score),
      updatedAt: new Date().toISOString(),
    }];
  });

  const [activeDocumentId, setActiveDocumentId] = useState(() => {
    try {
      const savedId = localStorage.getItem('piano-engraver:active-document:v1');
      return scoreDocuments.some((item) => item.id === savedId)
        ? savedId!
        : scoreDocuments[0]?.id ?? '';
    } catch {
      return scoreDocuments[0]?.id ?? '';
    }
  });

  const [showScoreManager, setShowScoreManager] = useState(false);
  const documentHydratedRef = useRef(false);

  const activeDocument =
    scoreDocuments.find((item) => item.id === activeDocumentId) ?? null;

  useEffect(() => {
    if (!documentHydratedRef.current) {
      documentHydratedRef.current = true;
      if (activeDocument) {
        scoreRef.current = activeDocument.score;
        setScoreState(activeDocument.score);
        setScoreTitle(activeDocument.title);
        setScoreComposer(activeDocument.composer);
        setTempoBpm(activeDocument.tempoBpm);
        setMeasureMarkings(activeDocument.measureMarkings ?? {});
        pastRef.current = [];
        futureRef.current = [];
        setCanUndo(false);
        setCanRedo(false);
      }

      // Persist the initial library, including a newly seeded first document.
      try {
        localStorage.setItem(
          'piano-engraver:documents:v1',
          JSON.stringify(scoreDocuments)
        );
        localStorage.setItem(
          'piano-engraver:active-document:v1',
          activeDocumentId
        );
      } catch (error) {
        console.error('Could not initialise document library:', error);
        setStatusMsg('Could not initialise document library storage.');
      }
      return;
    }

    const saveTimer = window.setTimeout(() => {
      const updatedAt = new Date().toISOString();

      setScoreDocuments((previous) => {
        const exists = previous.some((item) => item.id === activeDocumentId);
        const currentDocument: ScoreLibraryDocument = {
          id: activeDocumentId,
          title: scoreTitle,
          composer: scoreComposer,
          tempoBpm,
          measureMarkings: structuredClone(measureMarkings),
          score: structuredClone(score),
          updatedAt,
        };

        const next = exists
          ? previous.map((item) =>
              item.id === activeDocumentId ? currentDocument : item
            )
          : [...previous, currentDocument];

        try {
          localStorage.setItem('piano-engraver:documents:v1', JSON.stringify(next));
          localStorage.setItem('piano-engraver:active-document:v1', activeDocumentId);
        } catch (error) {
          console.error('Could not save document library:', error);
          setStatusMsg('Document autosave failed. Browser storage may be full.');
        }

        return next;
      });
    }, 400);

    return () => window.clearTimeout(saveTimer);
  }, [
    score, scoreTitle, scoreComposer, tempoBpm,
    measureMarkings, activeDocumentId
  ]);

  const saveCurrentDocument = () => {
    if (!activeDocumentId) return;

    const updated: ScoreLibraryDocument = {
      id: activeDocumentId,
      title: scoreTitle,
      composer: scoreComposer,
      tempoBpm,
      measureMarkings: structuredClone(measureMarkings),
      score: structuredClone(score),
      updatedAt: new Date().toISOString(),
    };

    const exists = scoreDocuments.some(
      (item) => item.id === activeDocumentId
    );
    const nextDocuments = exists
      ? scoreDocuments.map((item) =>
          item.id === activeDocumentId ? updated : item
        )
      : [...scoreDocuments, updated];

    try {
      localStorage.setItem(
        'piano-engraver:documents:v1',
        JSON.stringify(nextDocuments)
      );
      localStorage.setItem(
        'piano-engraver:active-document:v1',
        activeDocumentId
      );
      setScoreDocuments(nextDocuments);
      setStatusMsg(`Saved "${scoreTitle}".`);
    } catch (error) {
      console.error('Could not save document:', error);
      setStatusMsg('Save failed. Browser storage may be full.');
    }
  };

  const openScoreDocument = (id: string) => {
    const target = scoreDocuments.find((item) => item.id === id);
    if (!target) return;

    const current: ScoreLibraryDocument = {
      id: activeDocumentId,
      title: scoreTitle,
      composer: scoreComposer,
      tempoBpm,
      measureMarkings: structuredClone(measureMarkings),
      score: structuredClone(score),
      updatedAt: new Date().toISOString(),
    };

    setScoreDocuments((previous) =>
      previous.map((item) => item.id === activeDocumentId ? current : item)
    );

    scoreRef.current = target.score;
    setScoreState(target.score);
    setScoreTitle(target.title);
    setScoreComposer(target.composer);
    setTempoBpm(target.tempoBpm);
    setMeasureMarkings(target.measureMarkings ?? {});
    setActiveDocumentId(target.id);
    setActiveMeasure(0);
    pastRef.current = [];
    futureRef.current = [];

    try {
      localStorage.setItem('piano-engraver:active-document:v1', target.id);
    } catch {
      // The active document will still open for this session.
    }

    setStatusMsg(`Opened "${target.title}".`);
  };

  const createNewScoreDocument = () => {
    const current: ScoreLibraryDocument = {
      id: activeDocumentId,
      title: scoreTitle,
      composer: scoreComposer,
      tempoBpm,
      measureMarkings: structuredClone(measureMarkings),
      score: structuredClone(score),
      updatedAt: new Date().toISOString(),
    };

    const nextScore = structuredClone(INITIAL_SCORE);
    nextScore.id = createDocumentId();
    nextScore.title = 'Untitled Composition';
    nextScore.composer = 'Composer';
    nextScore.tempoBpm = 100;
    nextScore.parts.forEach((part) => {
      part.measures.forEach((measure) => { measure.events = []; });
    });

    const newDocument: ScoreLibraryDocument = {
      id: createDocumentId(),
      title: 'Untitled Composition',
      composer: 'Composer',
      tempoBpm: 100,
      measureMarkings: {},
      score: nextScore,
      updatedAt: new Date().toISOString(),
    };

    setScoreDocuments((previous) => [
      ...previous.map((item) => item.id === activeDocumentId ? current : item),
      newDocument,
    ]);

    scoreRef.current = nextScore;
    setScoreState(nextScore);
    setScoreTitle(newDocument.title);
    setScoreComposer(newDocument.composer);
    setTempoBpm(100);
    setMeasureMarkings({});
    setActiveDocumentId(newDocument.id);
    setActiveMeasure(0);
    pastRef.current = [];
    futureRef.current = [];
    setStatusMsg('Created a new composition.');
  };

  const renameCurrentDocument = () => {
    const proposed = window.prompt('Enter the composition title:', scoreTitle);
    if (proposed === null) return;
    const nextTitle = proposed.trim();
    if (!nextTitle) {
      setStatusMsg('A composition title cannot be empty.');
      return;
    }

    setScoreTitle(nextTitle);
    setScore((previous) => ({ ...previous, title: nextTitle }));
    setScoreDocuments((previous) =>
      previous.map((item) =>
        item.id === activeDocumentId ? { ...item, title: nextTitle } : item
      )
    );
    setStatusMsg(`Renamed composition to "${nextTitle}".`);
  };

  const deleteCurrentDocument = () => {
    if (scoreDocuments.length <= 1) {
      setStatusMsg('Keep at least one composition in the library.');
      return;
    }
    if (!window.confirm(`Delete "${scoreTitle}"? This cannot be undone.`)) return;

    const remaining = scoreDocuments.filter(
      (item) => item.id !== activeDocumentId
    );
    const next = remaining[0];

    setScoreDocuments(remaining);
    scoreRef.current = next.score;
    setScoreState(next.score);
    setScoreTitle(next.title);
    setScoreComposer(next.composer);
    setTempoBpm(next.tempoBpm);
    setMeasureMarkings(next.measureMarkings ?? {});
    setActiveDocumentId(next.id);
    setActiveMeasure(0);
    pastRef.current = [];
    futureRef.current = [];
    setStatusMsg(`Deleted composition. Opened "${next.title}".`);
  };


  const handleCycleLastNoteAccidental = (step: -1 | 1) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      const events = (measure?.events ?? [])
        .filter((ev: any) => ev.staffIndex === activeStaff)
        .sort((a: any, b: any) => a.startTick - b.startTick);
      for (let i = events.length - 1; i >= 0; i--) {
        const event = events[i];
        if (!event.isRest && Array.isArray(event.notes) && event.notes.length > 0) {
          event.notes = event.notes.map((note: any) => transposePitchNote(note, step));
          break;
        }
      }
      return next;
    });
    setStatusMsg(`Adjusted last note accidental (${step > 0 ? "♯ / raised" : "♭ / lowered"}).`);
  };

  const toggleLastEventOrnament = (kind: "trill" | "mordent" | "turn" | "tremolo") => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      const events = measure?.events?.filter((ev: any) => ev.staffIndex === activeStaff);
      if (events?.length) {
        const last = events[events.length - 1];
        last.ornament = last.ornament === kind ? undefined : kind;
      }
      return next;
    });
    setStatusMsg(`Toggled ${kind} ornament on last event.`);
  };

  const toggleLastEventModifier = (
    kind: "articulation" | "tie" | "slur" | "beam",
    value?: "none" | "staccato" | "accent" | "tenuto"
  ) => {
    if (kind === "articulation" && value) setActiveArticulation(value);
    if (kind === "tie") setTieNextNote((t) => !t);

    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      const events = measure?.events?.filter((ev: any) => ev.staffIndex === activeStaff);
      if (events?.length) {
        const last = events[events.length - 1];
        if (kind === "articulation" && value) {
          last.articulation = value === "none" ? undefined : value;
        }
        if (kind === "tie") last.tieStart = !last.tieStart;
        if (kind === "slur") last.slurStart = !last.slurStart;
        if (kind === "beam") {
          last.beamGroup = last.beamGroup ? undefined : `beam-bar-${rangeStartBar + 1}-s${activeStaff}`;
        }
      }
      return next;
    });

    if (kind === "slur") setStatusMsg("Toggled slur start on last event.");
    if (kind === "beam") setStatusMsg("Toggled beam grouping on last event.");
  };

  const handlePrevBar = () => {
    setActiveMeasure((m: number) => Math.max(0, m - 1));
  };
  const handleNextBar = () => {
    const maxIdx = Math.max(0, (score.parts?.[0]?.measures?.length ?? 1) - 1);
    setActiveMeasure((m: number) => {
      const next = Math.min(maxIdx, m + 1);
      setRangeStartBar(next);
      return next;
    });
  };

  const [loopScore, setLoopScore] = useState<boolean>(false);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(false);
  const loopTimeoutRef = useRef<number | null>(null);

  
  const NOTE_ORDER = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

  const midiToScientific = (midi: number): string => {
    const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
    const pitchClass = ((midi % 12) + 12) % 12;
    return `${names[pitchClass]}${Math.floor(midi / 12) - 1}`;
  };

  const transposePitchNote = (note: any, semitones: number) => {
    const currentMidi = typeof note.midi === "number"
      ? note.midi
      : Note.midi(String(note.scientific ?? ""));
    if (currentMidi === null || currentMidi === undefined || !Number.isFinite(currentMidi)) return note;
    const midi = Math.max(0, Math.min(127, Math.round(currentMidi + semitones)));
    return { ...note, scientific: midiToScientific(midi), midi };
  };

  const handleShiftLastNoteSemitone = (deltaSemis: number) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      if (!measure) {
        setStatusMsg("Measure not found.");
        return prev;
      }
      const events = (measure.events ?? [])
        .filter((ev: any) => ev.staffIndex === activeStaff)
        .sort((a: any, b: any) => a.startTick - b.startTick);
      for (let i = events.length - 1; i >= 0; i--) {
        const event = events[i];
        if (!event.isRest && Array.isArray(event.notes) && event.notes.length > 0) {
          event.notes = event.notes.map((note: any) => transposePitchNote(note, deltaSemis));
          break;
        }
      }
      return next;
    });
    setStatusMsg(`Shifted last note by ${deltaSemis > 0 ? `+${deltaSemis}` : deltaSemis} semitone.`);
  };

  const handleTransposeSemitones = (delta: number) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      (next.parts?.[0]?.measures ?? []).forEach((measure: any) => {
        (measure.events ?? []).forEach((event: any) => {
          if (!event.isRest && Array.isArray(event.notes)) {
            event.notes = event.notes.map((note: any) => transposePitchNote(note, delta));
          }
        });
      });
      return next;
    });
    setStatusMsg(`Transposed score by ${delta > 0 ? `+${delta}` : delta} semitone(s).`);
  };

  const handleLoadScaleTemplate = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      const base = measures?.[0];
      if (!base) return prev;

      const makeEvent = (scientific: string, staffIndex: number, startTick: number, durationTicks: number) => {
        const midi = Note.midi(scientific) ?? 60;
        return {
          id: createEventId(),
          startTick,
          durationTicks,
          staffIndex,
          voice: 1,
          notes: [{ scientific, midi }],
        };
      };

      const bar1 = structuredClone(base);
      const bar2 = structuredClone(base);
      bar1.number = 1;
      bar2.number = 2;

      bar1.events = [
        ...["C4", "D4", "E4", "F4"].map((p, i) => makeEvent(p, 0, i * 960, 960)),
        makeEvent("C3", 1, 0, 3840),
      ];
      bar2.events = [
        ...["G4", "A4", "B4", "C5"].map((p, i) => makeEvent(p, 0, i * 960, 960)),
        makeEvent("G2", 1, 0, 3840),
      ];

      next.parts[0].measures = [bar1, bar2];
      setActiveMeasure(0);
      setRangeStartBar(0);
      return next;
    });
    setStatusMsg("Loaded C Major 2-bar grand staff template.");
  };

  const barClipboardRef = useRef<any>(null);

  const handleCopyBar = () => {
    const cur = score.parts?.[0]?.measures?.[rangeStartBar];
    if (!cur) return;
    barClipboardRef.current = structuredClone(cur);
    setStatusMsg(`Copied Measure ${rangeStartBar + 1}.`);
  };

  const handleCutBar = () => {
    const cur = score.parts?.[0]?.measures?.[rangeStartBar];
    if (!cur) return;
    barClipboardRef.current = structuredClone(cur);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      if (!measure) return prev;
      measure.events = [];
      return next;
    });
    setStatusMsg(`Cut Measure ${rangeStartBar + 1}.`);
  };

  const handlePasteBar = () => {
    const clip = barClipboardRef.current;
    if (!clip) {
      setStatusMsg("Clipboard empty — copy a bar first.");
      return;
    }
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      if (!measure) return prev;
      measure.events = (clip.events ?? []).map((event: any) => ({
        ...structuredClone(event),
        id: createEventId(),
      }));
      return next;
    });
    setStatusMsg(`Pasted into Measure ${rangeStartBar + 1}.`);
  };

  const handleShiftLastNoteOctave = (octDelta: number) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const events = next.parts?.[0]?.measures?.[rangeStartBar]?.events
        ?.filter((event: any) => event.staffIndex === activeStaff) ?? [];

      for (let i = events.length - 1; i >= 0; i--) {
        const event = events[i];
        if (!event.isRest && Array.isArray(event.notes) && event.notes.length > 0) {
          event.notes = event.notes.map((note: any) => {
            const currentMidi = typeof note.midi === "number"
              ? note.midi
              : Note.midi(String(note.scientific ?? ""));
            if (currentMidi === null || currentMidi === undefined) return note;
            const midi = Math.max(21, Math.min(108, currentMidi + octDelta * 12));
            return { ...note, scientific: midiToScientific(midi), midi };
          });
          break;
        }
      }
      return next;
    });
    setStatusMsg(`Shifted last note ${octDelta > 0 ? "+1" : "-1"} octave.`);
  };

  const [activeSlot, setActiveSlot] = useState<number>(1);

  const handleSaveSlot = (slot: number) => {
    setActiveSlot(slot);
    try {
      localStorage.setItem(`piano_engraver_slot_${slot}`, JSON.stringify({
        scoreTitle, scoreComposer, tempoBpm, measureMarkings, score
      }));
      setStatusMsg(`Saved to Slot ${slot}.`);
    } catch {
      setStatusMsg("Slot save failed (storage full).");
    }
  };

  const handleLoadSlot = (slot: number) => {
    setActiveSlot(slot);
    try {
      const raw = localStorage.getItem(`piano_engraver_slot_${slot}`);
      if (!raw) { setStatusMsg(`Slot ${slot} is empty.`); return; }
      const data = JSON.parse(raw);
      if (data.score?.parts?.[0]?.measures) setScore(data.score);
      if (typeof data.scoreTitle === "string") setScoreTitle(data.scoreTitle);
      if (typeof data.scoreComposer === "string") setScoreComposer(data.scoreComposer);
      if (typeof data.tempoBpm === "number") setTempoBpm(data.tempoBpm);
      if (data.measureMarkings) setMeasureMarkings(data.measureMarkings);
      setActiveMeasure(0);
      setStatusMsg(`Loaded Slot ${slot}.`);
    } catch {
      setStatusMsg(`Could not load Slot ${slot}.`);
    }
  };

  const handleLoadAlbertiTemplate = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      const base = measures?.[0];
      if (!base) return prev;

      const makeEvent = (scientific: string, staffIndex: number, startTick: number, durationTicks: number) => {
        const midi = Note.midi(scientific) ?? 60;
        return {
          id: createEventId(),
          startTick,
          durationTicks,
          staffIndex,
          voice: 1,
          notes: [{ scientific, midi }],
        };
      };

      const bar = structuredClone(base);
      bar.number = 1;
      bar.events = [
        makeEvent("E4", 0, 0, 3840),
        ...["C3", "G3", "E3", "G3", "C3", "G3", "E3", "G3"]
          .map((p, i) => makeEvent(p, 1, i * 480, 480)),
      ];

      next.parts[0].measures = [bar];
      setActiveMeasure(0);
      setRangeStartBar(0);
      return next;
    });
    setStatusMsg("Loaded Alberti Bass grand staff template.");
  };

  const handleLoadCadenceTemplate = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const base = next.parts?.[0]?.measures?.[0];
      if (!base) return prev;

      const makeEvent = (pitches: string[], staffIndex: number) => ({
        id: createEventId(),
        startTick: 0,
        durationTicks: 3840,
        staffIndex,
        voice: 1,
        notes: pitches.map((scientific) => ({
          scientific,
          midi: Note.midi(scientific) ?? 60,
        })),
      });

      const makeBar = (rh: string[], lh: string, number: number) => {
        const bar = structuredClone(base);
        bar.number = number;
        bar.events = [
          makeEvent(rh, 0),
          makeEvent([lh], 1),
        ];
        return bar;
      };

      next.parts[0].measures = [
        makeBar(["C4", "E4", "G4"], "C3", 1),
        makeBar(["C4", "F4", "A4"], "F2", 2),
        makeBar(["B3", "D4", "G4"], "G2", 3),
        makeBar(["C4", "E4", "G4"], "C3", 4),
      ];
      setActiveMeasure(0);
      setRangeStartBar(0);
      return next;
    });
    setStatusMsg("Loaded I–IV–V–I Cadence template.");
  };

  const handleSetLastEventDuration = (ticks: number) => {
    const clampedTicks = Math.max(240, Math.min(3840, Math.round(Number(ticks) || 960)));
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const events = (next.parts?.[0]?.measures?.[rangeStartBar]?.events ?? [])
        .filter((event: any) => event.staffIndex === activeStaff)
        .sort((a: any, b: any) => a.startTick - b.startTick);
      if (events.length) {
        events[events.length - 1].durationTicks = clampedTicks;
        const label =
          clampedTicks === 3840
            ? "Whole"
            : clampedTicks === 1920
            ? "Half"
            : clampedTicks === 960
            ? "Quarter"
            : clampedTicks === 480
            ? "Eighth"
            : `${clampedTicks} ticks`;
        setStatusMsg(`Set last event to ${label}.`);
      } else {
        setStatusMsg("No events to update in this bar/staff.");
      }
      return next;
    });
  };

  const [compactToolbar, setCompactToolbar] = useState<boolean>(false);
  const [activeRibbonTab, setActiveRibbonTab] = useState<'Home' | 'Note Input' | 'Notations' | 'Measures' | 'Chords' | 'View' | 'Advanced'>('Home');
  const [rootNote, setRootNote] = useState<string>("C");

  const handleDuplicateBar = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      const current = measures?.[rangeStartBar];
      if (!current || !Array.isArray(measures)) return prev;

      const copy = structuredClone(current);
      copy.events = (copy.events ?? []).map((event: any) => ({
        ...event,
        id: createEventId(),
      }));

      const at = Math.min(measures.length, rangeStartBar + 1);
      measures.splice(at, 0, copy);
      measures.forEach((measure: any, index: number) => {
        measure.number = index + 1;
      });

      setActiveMeasure(at);
      setRangeStartBar(at);
      setStatusMsg(`Duplicated Measure ${rangeStartBar + 1} into Measure ${at + 1}.`);
      return next;
    });
  };

  const handleInsertScaleOrArp = (kind: "scale" | "arp") => {
    const semiMap: Record<string, number> = {
      C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
      "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
    };
    const baseMidi = 60 + (semiMap[rootNote] ?? 0);
    const steps = kind === "scale"
      ? [0, 2, 4, 5, 7, 9, 11, 12]
      : [0, 4, 7, 12, 7, 4, 0, 12];

    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      if (!measure) return prev;

      const events = steps.map((step, index) => {
        const midi = baseMidi + step;
        return {
          id: createEventId(),
          startTick: index * 480,
          durationTicks: 480,
          staffIndex: activeStaff,
          voice: 1,
          notes: [{ scientific: midiToScientific(midi), midi }],
        };
      });

      measure.events = [
        ...(measure.events ?? []).filter((event: any) => event.staffIndex !== activeStaff),
        ...events,
      ];
      return next;
    });
    setStatusMsg(`Inserted ${rootNote} ${kind === "scale" ? "Major Scale" : "Triad Arpeggio"} in Measure ${rangeStartBar + 1}.`);
  };

  const handleSwapBarStaves = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      if (measure) {
        measure.events = (measure.events ?? []).map((event: any) => ({
          ...event,
          staffIndex: event.staffIndex === 0 ? 1 : 0,
        }));
        setStatusMsg(`Swapped Treble and Bass events in Measure ${rangeStartBar + 1}.`);
      }
      return next;
    });
  };

  const handleClearEntireScore = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (Array.isArray(measures) && measures.length) {
        measures[0].events = [];
        measures.splice(1);
        measures[0].number = 1;
      }
      return next;
    });

    setActiveMeasure(0);
    setRangeStartBar(0);
    setMeasureMarkings({});
    setStatusMsg("Reset score to a single empty grand staff measure.");
  };

  const handleScaleTempo = (factor: number) => {
    setTempoBpm((bpm: number) => {
      const nextBpm = Math.max(40, Math.min(200, Math.round(bpm * factor)));
      setStatusMsg(`Tempo set to ${nextBpm} BPM.`);
      return nextBpm;
    });
  };

  
  const [autoAdvanceBar, setAutoAdvanceBar] = useState<boolean>(false);
  const KEY_SIGS = ["C", "G", "D", "A", "F", "Bb", "Eb"];
  const TIME_SIGS = ["4/4", "3/4", "2/4", "6/8"];

  const handleCycleKeySig = () => {
    const curIdx = KEY_SIGS.indexOf(String(keySignature ?? "C"));
    const nextKey = KEY_SIGS[(curIdx + 1 + KEY_SIGS.length) % KEY_SIGS.length];
    if (typeof setKeySignature === "function") setKeySignature(nextKey);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      (next.parts?.[0]?.measures ?? []).forEach((measure: any) => {
        measure.keySignature = nextKey;
      });
      return next;
    });
    setStatusMsg(`Key signature set to ${nextKey} Major.`);
  };

  const handleCycleTimeSig = () => {
    const curIdx = TIME_SIGS.indexOf(String(timeSignature ?? "4/4"));
    const nextMeter = TIME_SIGS[(curIdx + 1 + TIME_SIGS.length) % TIME_SIGS.length];
    const [beats, beatType] = nextMeter.split("/").map(Number);
    if (typeof setTimeSignature === "function") setTimeSignature(nextMeter);
    setScore((prev: any) => {
      const next = structuredClone(prev);
      (next.parts?.[0]?.measures ?? []).forEach((measure: any) => {
        measure.timeSignature = { beats, beatType };
      });
      return next;
    });
    setStatusMsg(`Time signature set to ${nextMeter}.`);
  };

  const [printPreviewMode, setPrintPreviewMode] = useState<boolean>(false);

  const handleInsertChordPreset = (kind: "maj" | "min" | "dom7" | "maj7" | "m7" | "dim7" | "sus4" | "add9") => {
    const semiMap: Record<string, number> = {
      C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
      "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
    };
    const rootMidi = 60 + (semiMap[rootNote] ?? 0);
    const intervalMap: Record<"maj" | "min" | "dom7" | "maj7" | "m7" | "dim7" | "sus4" | "add9", number[]> = {
      maj: [0, 4, 7],
      min: [0, 3, 7],
      dom7: [0, 4, 7, 10],
      maj7: [0, 4, 7, 11],
      m7: [0, 3, 7, 10],
      dim7: [0, 3, 6, 9],
      sus4: [0, 5, 7],
      add9: [0, 4, 7, 14],
    };
    const intervals = intervalMap[kind] ?? [0, 4, 7];

    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      if (!measure) return prev;

      const staffEvents = (measure.events ?? []).filter(
        (event: any) => event.staffIndex === activeStaff
      );
      const startTick = staffEvents.reduce(
        (end: number, event: any) => Math.max(end, event.startTick + event.durationTicks),
        0
      );
      measure.events.push({
        id: createEventId(),
        startTick,
        durationTicks: 1920,
        staffIndex: activeStaff,
        voice: 1,
        notes: intervals.map((interval) => {
          const midi = rootMidi + interval;
          return { scientific: midiToScientific(midi), midi };
        }),
      });
      return next;
    });
    setStatusMsg(`Added ${rootNote} ${kind === "maj" ? "Major" : kind === "min" ? "Minor" : "Dom7"} chord.`);
  };

  const handlePopLastEvent = () => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      const indices = (measure?.events ?? [])
        .map((event: any, index: number) => event.staffIndex === activeStaff ? index : -1)
        .filter((index: number) => index >= 0);
      if (measure && indices.length) {
        measure.events.splice(indices[indices.length - 1], 1);
        setStatusMsg(`Removed last event in Measure ${rangeStartBar + 1}.`);
      } else {
        setStatusMsg("No events to remove in this bar/staff.");
      }
      return next;
    });
  };

  const handleMoveBar = (dir: -1 | 1) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measures = next.parts?.[0]?.measures;
      if (!Array.isArray(measures) || measures.length < 2) return prev;
      const targetIdx = rangeStartBar + dir;
      if (targetIdx < 0 || targetIdx >= measures.length) return prev;
      const [moved] = measures.splice(rangeStartBar, 1);
      measures.splice(targetIdx, 0, moved);
      measures.forEach((measure: any, index: number) => { measure.number = index + 1; });
      setActiveMeasure(targetIdx);
      setRangeStartBar(targetIdx);
      setStatusMsg(`Moved bar to Measure ${targetIdx + 1}.`);
      return next;
    });
  };

  const handleCycleBarDynamic = () => {
    const order = ["pp", "p", "mp", "mf", "f", "ff"];
    setMeasureMarkings((prev: any) => {
      const next = { ...(prev ?? {}) };
      const cur = next[rangeStartBar]?.dynamic ?? "mf";
      const nextDyn = order[(order.indexOf(cur) + 1) % order.length];
      next[rangeStartBar] = { ...(next[rangeStartBar] ?? {}), dynamic: nextDyn };
      setStatusMsg(`Measure ${rangeStartBar + 1} dynamic: ${nextDyn}.`);
      return next;
    });
  };

  const handleResetQuizStats = () => {
    setQuizScore(0);
    (setQuizStreak(0), setQuizAttempts((a: number) => a + 1));
    setQuizAttempts(0);
    setStatusMsg("Reset quiz score, streak, and attempt count.");
  };

  
  const handleTransposeBarInterval = (semitones: number, intervalLabel: string) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      if (!measure) return prev;
      (measure.events ?? []).forEach((event: any) => {
        if (event.staffIndex === activeStaff && !event.isRest && Array.isArray(event.notes)) {
          event.notes = event.notes.map((note: any) => transposePitchNote(note, semitones));
        }
      });
      return next;
    });
    setStatusMsg(`Shifted Measure ${rangeStartBar + 1} (Staff ${activeStaff + 1}) by ${intervalLabel}.`);
  };

  const handleInvertBar = () => {
    const pivotMidi = 60;
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const measure = next.parts?.[0]?.measures?.[rangeStartBar];
      const events = measure?.events?.filter(
        (event: any) => event.staffIndex === activeStaff
      ) ?? [];

      events.forEach((event: any) => {
        if (!event.isRest && Array.isArray(event.notes)) {
          event.notes = event.notes.map((note: any) => {
            const currentMidi = typeof note.midi === "number"
              ? note.midi
              : Note.midi(String(note.scientific ?? ""));
            if (currentMidi === null || currentMidi === undefined || !Number.isFinite(currentMidi)) return note;
            const midi = Math.max(0, Math.min(127, Math.round(2 * pivotMidi - currentMidi)));
            return { ...note, scientific: midiToScientific(midi), midi };
          });
        }
      });
      return next;
    });
    setStatusMsg(`Mirrored pitches around C4 in Measure ${rangeStartBar + 1}.`);
  };

  const handleScaleLastDuration = (factor: 0.5 | 2) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const events = (next.parts?.[0]?.measures?.[rangeStartBar]?.events ?? [])
        .filter((event: any) => event.staffIndex === activeStaff)
        .sort((a: any, b: any) => a.startTick - b.startTick);
      if (events.length) {
        const last = events[events.length - 1];
        last.durationTicks = Math.max(
          240,
          Math.min(3840, Math.round((Number(last.durationTicks) || 960) * factor))
        );
        setStatusMsg(`Adjusted last event duration to ${last.durationTicks} ticks.`);
      }
      return next;
    });
  };

  const handleShiftLastOctave = (deltaOct: -1 | 1) => {
    setScore((prev: any) => {
      const next = structuredClone(prev);
      const events = next.parts?.[0]?.measures?.[rangeStartBar]?.events
        ?.filter((event: any) => event.staffIndex === activeStaff) ?? [];
      for (let i = events.length - 1; i >= 0; i--) {
        const event = events[i];
        if (!event.isRest && Array.isArray(event.notes) && event.notes.length) {
          event.notes = event.notes.map((note: any) =>
            transposePitchNote(note, deltaOct * 12)
          );
          break;
        }
      }
      return next;
    });
    setStatusMsg(`Shifted last note by ${deltaOct > 0 ? "+1" : "-1"} octave.`);
  };

  const handleDuplicateLastEvent = () => {
    setScore((prev) => {
      const next = structuredClone(prev);
      const measure = next.parts[0]?.measures?.[rangeStartBar];

      if (!measure) {
        setStatusMsg('Measure not found.');
        return prev;
      }

      const staffEvents = measure.events
        .filter((ev) => ev.staffIndex === activeStaff)
        .sort((a, b) => a.startTick - b.startTick);

      if (staffEvents.length === 0) {
        setStatusMsg('No event to duplicate in this bar/staff.');
        return prev;
      }

      const lastEvent = staffEvents[staffEvents.length - 1];
      const nextStart = Math.max(
        ...staffEvents.map((ev) => ev.startTick + ev.durationTicks)
      );

      const measureTicks =
        (measure.timeSignature.beats / measure.timeSignature.beatType) *
        4 *
        next.ppq;

      if (nextStart + lastEvent.durationTicks > measureTicks) {
        setStatusMsg('Not enough room to duplicate this event.');
        return prev;
      }

      measure.events.push({
        ...structuredClone(lastEvent),
        id: createEventId(),
        startTick: nextStart,
      });

      setStatusMsg(`Duplicated last event in Measure ${rangeStartBar + 1}.`);
      return next;
    });
  };

  const handlePlayScore = async () => {
    if (isPlayingScore) {
      stopScorePlayback();
      return;
    }

    try {
      await Tone.start();
    } catch {
      // Ignore audio unlock error
    }

    stopScorePlayback();
    setIsPlayingScore(true);

    const synth = new Tone.PolySynth(Tone.Synth).toDestination();
    const ppq = score.ppq || 960;
    const beatMs = 60000 / Math.max(40, Math.min(240, tempoBpm));
    const msPerTick = beatMs / ppq;

    let measureOffsetTicks = 0;
    let maxEndMs = 0;

    const measures = score.parts?.[0]?.measures ?? [];

    measures.forEach((measure) => {
      const measureTicks =
        (measure.timeSignature.beats / measure.timeSignature.beatType) *
        4 *
        ppq;

      measure.events.forEach((ev) => {
        const startMs = (measureOffsetTicks + ev.startTick) * msPerTick;
        const durationMs = ev.durationTicks * msPerTick;
        const endMs = startMs + durationMs;

        maxEndMs = Math.max(maxEndMs, endMs);

        if (ev.isRest || ev.notes.length === 0) return;

        const pitches = ev.notes.map((note) => note.scientific);

        if (pitches.length > 0) {
          const timerId = window.setTimeout(() => {
            synth.triggerAttackRelease(
              pitches,
              Math.max(0.08, (durationMs * 0.9) / 1000)
            );
          }, startMs);

          playbackTimersRef.current.push(timerId);
        }
      });

      measureOffsetTicks += measureTicks;
    });

    const totalCycleMs = Math.max(200, maxEndMs + 150);

    if (metronomeOn) {
      const clickSynth = new Tone.MembraneSynth().toDestination();
      const beatsTotal = Math.max(1, Math.floor(totalCycleMs / beatMs));

      for (let b = 0; b < beatsTotal; b++) {
        const clickTimer = window.setTimeout(() => {
          clickSynth.triggerAttackRelease(b % 4 === 0 ? 'C5' : 'G4', '32n');
        }, b * beatMs);

        playbackTimersRef.current.push(clickTimer);
      }

      window.setTimeout(() => clickSynth.dispose(), totalCycleMs + 200);
    }

    const endTimer = window.setTimeout(() => {
      synth.dispose();
      playbackTimersRef.current = [];

      if (loopScore) {
        loopTimeoutRef.current = window.setTimeout(() => {
          void handlePlayScore();
        }, 60);
      } else {
        setIsPlayingScore(false);
      }
    }, totalCycleMs);

    playbackTimersRef.current.push(endTimer);
  };

  const currentMeasure = score.parts[0].measures[0];

  const beatOneNotes = currentMeasure.events
    .filter((e) => e.startTick === 0)
    .flatMap((e) => e.notes)
    .sort((a, b) => a.midi - b.midi)
    .map((n) => n.scientific);

  const getRomanNumeral = (pitches: string[], keySig: string): string => {
    if (!pitches.length) return '';
    const detected = Chord.detect(pitches);
    const symbol = detected[0] || pitches[0] || '';
    const rootPc = Note.pitchClass(symbol.replace(/[^A-G#b].*$/, '') || pitches[0] || '');
    const keyPc = Note.pitchClass((keySig || 'C').replace(/m$/, '').trim() || 'C');
    const rootMidi = Note.midi(`${rootPc}4`);
    const keyMidi = Note.midi(`${keyPc}4`);
    if (rootMidi === null || keyMidi === null) return '';
    const semitones = (((rootMidi - keyMidi) % 12) + 12) % 12;
    const degreeMap: Record<number, string> = {
      0: 'I',
      1: 'bII',
      2: 'II',
      3: 'bIII',
      4: 'III',
      5: 'IV',
      6: '#IV / bV',
      7: 'V',
      8: 'bVI',
      9: 'VI',
      10: 'bVII',
      11: 'VII',
    };
    let numeral = degreeMap[semitones] ?? 'I';
    const lower = symbol.toLowerCase();
    const isMinor = lower.includes('m') && !lower.includes('maj') && !lower.includes('aug');
    const isDim = lower.includes('dim') || lower.includes('b5');
    if (isMinor || isDim) {
      numeral = numeral.toLowerCase();
    }
    if (isDim) numeral = `${numeral}°`;
    if (lower.includes('aug') || lower.includes('+')) numeral = `${numeral}+`;
    if (lower.includes('maj7')) numeral = `${numeral}maj7`;
    else if (lower.includes('7')) numeral = `${numeral}7`;
    return numeral;
  };

  const instrumentCombinations = [
    { id: "solo-piano", label: "Solo Piano", instruments: ["Piano (Grand Staff)"] },
    { id: "piano-violin", label: "Piano + Violin", instruments: ["Piano", "Violin"] },
    { id: "piano-cello", label: "Piano + Cello", instruments: ["Piano", "Cello"] },
    { id: "piano-trio", label: "Piano Trio", instruments: ["Piano", "Violin", "Cello"] },
    { id: "string-quartet", label: "String Quartet", instruments: ["Violin I", "Violin II", "Viola", "Cello"] },
  ] as const;
  const [selectedComboId, setSelectedComboId] = useState<string>("solo-piano");
  const activeCombo =
    instrumentCombinations.find((c) => c.id === selectedComboId) ?? instrumentCombinations[0];

  const [activePartByCombo, setActivePartByCombo] = useState<Record<string, string>>({});
  const [partNotesByCombo, setPartNotesByCombo] = useState<
    Record<string, Record<string, Record<number, string>>>
  >({});
  const activePart =
    activePartByCombo[selectedComboId] ?? activeCombo.instruments[0] ?? "Piano";
  const currentPartNotes =
    (partNotesByCombo[selectedComboId] && partNotesByCombo[selectedComboId][activePart]) ?? {};
  const handleSelectEnsemblePart = (partName: string) => {
    setActivePartByCombo((prev) => ({ ...prev, [selectedComboId]: partName }));
  };
  const handlePartMeasureNoteChange = (measureIndex: number, value: string) => {
    setPartNotesByCombo((prev) => {
      const comboMap = prev[selectedComboId] ?? {};
      const existingPartMap = comboMap[activePart] ?? {};
      return {
        ...prev,
        [selectedComboId]: {
          ...comboMap,
          [activePart]: {
            ...existingPartMap,
            [measureIndex]: value,
          },
        },
      };
    });
  };

  const voiceLeadingPresets = [
    { id: "smooth", label: "Smooth Stepwise", hint: "Minimize common-tone leaps across parts" },
    { id: "close", label: "Close Voicing", hint: "Keep upper voices within an octave" },
    { id: "open", label: "Open Arrangement", hint: "Spread voices across registers for clarity" },
    { id: "contrary", label: "Contrary Motion", hint: "Move outer voices in opposite directions" },
  ] as const;
  const [voiceLeadingMode, setVoiceLeadingMode] = useState<string>("smooth");
  const activeVoicePreset =
    voiceLeadingPresets.find((preset) => preset.id === voiceLeadingMode) ??
    voiceLeadingPresets[0];
  const arrangementSummary = `${activeCombo.label} · ${activePart} · ${activeVoicePreset.label}`;

  const transpositionPresets = [
    { id: "concert", label: "Concert Pitch (C)", semitones: 0, note: "Sounding pitch matches score" },
    { id: "bb-up2", label: "B♭ Transposing (+2 st)", semitones: 2, note: "Written a major 2nd higher than concert C" },
    { id: "eb-up9", label: "E♭ Transposing (+9 st)", semitones: 9, note: "Written a major 6th higher than concert C" },
    { id: "f-up7", label: "F Horn (+7 st)", semitones: 7, note: "Written a perfect 5th higher than concert C" },
    { id: "oct-down12", label: "8vb (-12 st)", semitones: -12, note: "Sounds one octave lower than written" },
  ] as const;
  const [transpositionMode, setTranspositionMode] = useState<string>("concert");
  const [orchestrationNote, setOrchestrationNote] = useState<string>("Tutti / Balanced");
  const activeTransposition =
    transpositionPresets.find((t) => t.id === transpositionMode) ??
    transpositionPresets[0];
  const orchestrationSummary = `${arrangementSummary} · ${activeTransposition.label} · ${orchestrationNote}`;

  const compositionTemplates = [
    {
      id: "freeform",
      label: "Freeform Score",
      comboId: null,
      voiceMode: null,
      transpositionId: null,
      orchNote: null,
      workflow: "Custom ensemble & voicing workflow",
    },
    {
      id: "sonata-duo",
      label: "Sonata Duo Sketch",
      comboId: "piano-violin",
      voiceMode: "smooth",
      transpositionId: "concert",
      orchNote: "Solo melody + piano accompaniment",
      workflow: "Draft thematic phrase -> shape accompaniment voice leading",
    },
    {
      id: "chorale-quartet",
      label: "Four-Part Chorale",
      comboId: "string-quartet",
      voiceMode: "close",
      transpositionId: "concert",
      orchNote: "SATB-style balanced quartet texture",
      workflow: "Block harmonic progression -> refine smooth voice motion",
    },
    {
      id: "wind-color-study",
      label: "Transposing Wind Color",
      comboId: "piano-trio",
      voiceMode: "open",
      transpositionId: "bb-up2",
      orchNote: "Highlighted solo color line",
      workflow: "Set transposing key -> balance register spacing",
    },
  ] as const;
  const [compositionTemplate, setCompositionTemplate] = useState<string>("freeform");
  const activeTemplate =
    compositionTemplates.find((t) => t.id === compositionTemplate) ??
    compositionTemplates[0];
  const applyCompositionTemplate = (templateId: string) => {
    setCompositionTemplate(templateId);
    const tpl = compositionTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    if (tpl.comboId) {
      setSelectedComboId(tpl.comboId);
    }
    if (tpl.voiceMode) {
      setVoiceLeadingMode(tpl.voiceMode);
    }
    if (tpl.transpositionId) {
      setTranspositionMode(tpl.transpositionId);
    }
    if (tpl.orchNote) {
      setOrchestrationNote(tpl.orchNote);
    }
  };

  const [playbackMeasure, setPlaybackMeasure] = useState<number>(1);
  const [playbackBeat, setPlaybackBeat] = useState<number>(1);
  const safeTempoBpm = Math.max(20, Math.min(320, tempoBpm || 120));
  const msPerBeat = Math.round(60000 / safeTempoBpm);
  const beatsPerMeasure = 4;
  const stepPlaybackCursor = () => {
    setPlaybackBeat((prevBeat) => {
      if (prevBeat < beatsPerMeasure) {
        return prevBeat + 1;
      }
      setPlaybackMeasure((prevMeasure) => prevMeasure + 1);
      return 1;
    });
  };
  const toggleScorePlayback = () => {
    setIsPlaying((prev) => !prev);
  };
  const resetScorePlayback = () => {
    setIsPlaying(false);
    setPlaybackMeasure(1);
    setPlaybackBeat(1);
  };

  const [audioPulseEnabled, setAudioPulseEnabled] = useState<boolean>(false);
  const [activeBeatUnit, setActiveBeatUnit] = useState<number>(4);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const effectiveBeatsPerMeasure = Math.max(1, Math.min(12, beatsPerMeasure || 4));
  const safeBeatUnit = [1, 2, 4, 8, 16].includes(activeBeatUnit) ? activeBeatUnit : 4;
  const scaledBeatMs = Math.max(
    40,
    Math.round((60000 / safeTempoBpm) * (4 / safeBeatUnit))
  );
  const triggerWebAudioPulse = (beatNumber: number) => {
    if (!audioPulseEnabled || typeof window === "undefined") return;
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextCtor();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = beatNumber === 1 ? 880 : 587.33;
    gain.gain.setValueAtTime(Math.min(0.25, 0.045 * safeMetronomeGain * (beatNum === 1 ? 1 + safeDownbeatAccentGain : 0.75)), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.085);
  };
  const stepPlaybackWithPulse = () => {
    setPlaybackBeat((prevBeat) => {
      const nextBeat = prevBeat < effectiveBeatsPerMeasure ? prevBeat + 1 : 1;
      setPlaybackMeasure((prevMeasure) => {
        const targetMeasure = nextBeat === 1 ? prevMeasure + 1 : prevMeasure;
        if (nextBeat === 1) {
          return targetMeasure;
        }
        return prevMeasure;
      });
      triggerWebAudioPulse(nextBeat);
      triggerChordPreviewAudition(playbackMeasure, nextBeat);
      return nextBeat;
    });
  };

  useEffect(() => {
    if (!isPlaying || typeof window === "undefined") {
      return;
    }
    const intervalId = window.setInterval(() => {
      setCountInBeatsRemaining((prevCountIn) => {
        if (prevCountIn > 1) {
          const remaining = prevCountIn - 1;
          const beatInBar =
            ((safeCountInBars * effectiveBeatsPerMeasure - remaining) % effectiveBeatsPerMeasure) + 1;
          triggerWebAudioPulse(beatInBar);
          return remaining;
        }
        setPlaybackBeat((prevBeat) => {
          const nextBeat = prevBeat < effectiveBeatsPerMeasure ? prevBeat + 1 : 1;
          if (nextBeat === 1) {
            setPlaybackMeasure((prevMeasure) => {
              if (prevMeasure >= safeEndMeasure) {
                if (loopPlayback) {
                  return 1;
                }
                setIsPlaying(false);
                return safeEndMeasure;
              }
              return prevMeasure + 1;
            });
          }
          triggerWebAudioPulse(nextBeat);
          return nextBeat;
        });
        return 0;
      });
    }, scaledBeatMs);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [isPlaying, scaledBeatMs, swingBeatMs, safeSwingFeelPct, effectiveBeatsPerMeasure, loopPlayback, safeEndMeasure, safeCountInBars, chordAuditionEnabled, playbackMeasure, safeTrebleGain, safeBassGain]);

  const [loopPlayback, setLoopPlayback] = useState<boolean>(true);
  const [playbackEndMeasure, setPlaybackEndMeasure] = useState<number>(8);
  const safeEndMeasure = Math.max(1, Math.min(256, playbackEndMeasure || 8));

  const [countInBars, setCountInBars] = useState<number>(1);
  const [countInBeatsRemaining, setCountInBeatsRemaining] = useState<number>(0);
  const safeCountInBars = Math.max(0, Math.min(4, countInBars || 0));
  const toggleScorePlaybackWithCountIn = () => {
    setIsPlaying((prevPlaying) => {
      const nextPlaying = !prevPlaying;
      if (nextPlaying && safeCountInBars > 0) {
        const totalCountInBeats = safeCountInBars * effectiveBeatsPerMeasure;
        setCountInBeatsRemaining(totalCountInBeats);
        triggerWebAudioPulse(1);
      } else {
        setCountInBeatsRemaining(0);
      }
      return nextPlaying;
    });
  };

  const [chordAuditionEnabled, setChordAuditionEnabled] = useState<boolean>(true);
  const triggerChordPreviewAudition = (measureNum: number, beatNum: number) => {
    if (!chordAuditionEnabled || typeof window === "undefined") return;
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContextCtor();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const progressionRoots = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 246.94, 261.63];
    const rootHz = progressionRoots[(Math.max(1, measureNum) - 1) % progressionRoots.length];
    const now = ctx.currentTime;
    const swingWeight = beatNum % 2 === 0 ? 1 + (safeSwingFeelPct / 100) * 0.25 : 1;
    const duration = Math.min(0.32, Math.max(0.08, ((swingBeatMs * swingWeight) / 1000) * 0.65));
    if (safeBassGain > 0) {
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bassOsc.type = "sine";
      bassOsc.frequency.value = Number((rootHz * 0.5).toFixed(2));
      bassGain.gain.setValueAtTime(0.035 * safeBassGain, now);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      bassOsc.connect(bassGain);
      bassGain.connect(ctx.destination);
      bassOsc.start(now);
      bassOsc.stop(now + duration + 0.01);
    }
    if (safeTrebleGain > 0) {
      const trebleOffsets = beatNum === 1 ? [1, 1.25, 1.5] : [1.25, 1.5];
      trebleOffsets.forEach((ratio, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = Number((rootHz * ratio).toFixed(2));
        const startAt = now + idx * 0.012;
        gain.gain.setValueAtTime(0.024 * safeTrebleGain, startAt);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + duration + 0.01);
      });
    }
  };

  const [trebleAuditionPct, setTrebleAuditionPct] = useState<number>(80);
  const [bassAuditionPct, setBassAuditionPct] = useState<number>(80);
  const safeTrebleGain = Math.max(0, Math.min(100, trebleAuditionPct)) / 100;
  const safeBassGain = Math.max(0, Math.min(100, bassAuditionPct)) / 100;

  const [jumpMeasureInput, setJumpMeasureInput] = useState<number>(1);
  const jumpToScoreMeasure = (targetMeasure: number) => {
    const bounded = Math.max(1, Math.min(safeEndMeasure, Math.floor(targetMeasure) || 1));
    setJumpMeasureInput(bounded);
    setPlaybackMeasure(bounded);
    setPlaybackBeat(1);
    setCountInBeatsRemaining(0);
    triggerWebAudioPulse(1);
  };

  const [seekBeatInput, setSeekBeatInput] = useState<number>(1);
  const safeSeekBeatInput = Math.max(1, Math.min(effectiveBeatsPerMeasure, Math.floor(seekBeatInput) || 1));
  const seekToScoreBeat = (targetBeat: number) => {
    const boundedBeat = Math.max(1, Math.min(effectiveBeatsPerMeasure, Math.floor(targetBeat) || 1));
    setSeekBeatInput(boundedBeat);
    setPlaybackBeat(boundedBeat);
    setCountInBeatsRemaining(0);
    triggerWebAudioPulse(boundedBeat);
    triggerChordPreviewAudition(playbackMeasure, boundedBeat);
  };
  const stepBackPlaybackWithPulse = () => {
    setCountInBeatsRemaining(0);
    setPlaybackBeat((prevBeat) => {
      if (prevBeat > 1) {
        const prevBeatNum = prevBeat - 1;
        setSeekBeatInput(prevBeatNum);
        triggerWebAudioPulse(prevBeatNum);
        triggerChordPreviewAudition(playbackMeasure, prevBeatNum);
        return prevBeatNum;
      }
      const wrappedBeat = effectiveBeatsPerMeasure;
      setSeekBeatInput(wrappedBeat);
      setPlaybackMeasure((prevMeasure) => {
        if (prevMeasure > 1) {
          const targetMeasure = prevMeasure - 1;
          setJumpMeasureInput(targetMeasure);
          triggerChordPreviewAudition(targetMeasure, wrappedBeat);
          return targetMeasure;
        }
        const targetMeasure = loopPlayback ? safeEndMeasure : 1;
        setJumpMeasureInput(targetMeasure);
        triggerChordPreviewAudition(targetMeasure, wrappedBeat);
        return targetMeasure;
      });
      triggerWebAudioPulse(wrappedBeat);
      return wrappedBeat;
    });
  };

  const lastTapRef = useRef<number[]>([]);
  const applyTempoPreset = (presetBpm: number) => {
    const bounded = Math.max(30, Math.min(260, Math.round(presetBpm)));
    lastTapRef.current = [];
    setTempoBpm(bounded);
  };
  const handleTapTempo = () => {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const recent = [...lastTapRef.current.filter((t) => now - t <= 3000), now].slice(-5);
    lastTapRef.current = recent;
    if (recent.length < 2) return;
    let totalDeltaMs = 0;
    for (let i = 1; i < recent.length; i += 1) {
      totalDeltaMs += recent[i] - recent[i - 1];
    }
    const avgMs = totalDeltaMs / (recent.length - 1);
    if (avgMs <= 0) return;
    const computedBpm = Math.max(30, Math.min(260, Math.round(60000 / avgMs)));
    setTempoBpm(computedBpm);
  };

  const [swingFeelPct, setSwingFeelPct] = useState<number>(0);
  const safeSwingFeelPct = Math.max(0, Math.min(75, Math.round(swingFeelPct)));
  const swingBeatMs = Math.max(
    80,
    Math.round(scaledBeatMs * (1 + (safeSwingFeelPct / 100) * 0.35))
  );

  const [metronomeVolumePct, setMetronomeVolumePct] = useState<number>(75);
  const [downbeatAccentPct, setDownbeatAccentPct] = useState<number>(40);
  const safeMetronomeGain = Math.max(0, Math.min(100, Math.round(metronomeVolumePct))) / 100;
  const safeDownbeatAccentGain = Math.max(0, Math.min(100, Math.round(downbeatAccentPct))) / 100;

  const [playbackVelocityPct, setPlaybackVelocityPct] = useState<number>(80);
  const safeVelocityGain = Math.max(0.1, Math.min(1, Math.round(playbackVelocityPct) / 100));

  const [legatoGatePct, setLegatoGatePct] = useState<number>(85);
  const safeLegatoGatePct = Math.max(25, Math.min(135, Math.round(legatoGatePct)));
  const safeLegatoGateRatio = safeLegatoGatePct / 100;

  const [muteTrebleVoice, setMuteTrebleVoice] = useState<boolean>(false);
  const [soloTrebleVoice, setSoloTrebleVoice] = useState<boolean>(false);
  const [muteBassVoice, setMuteBassVoice] = useState<boolean>(false);
  const [soloBassVoice, setSoloBassVoice] = useState<boolean>(false);
  const anyVoiceSoloed = soloTrebleVoice || soloBassVoice;
  const isTrebleAudible = !muteTrebleVoice && (!anyVoiceSoloed || soloTrebleVoice);
  const isBassAudible = !muteBassVoice && (!anyVoiceSoloed || soloBassVoice);

  const [transposeSemitones, setTransposeSemitones] = useState<number>(0);
  const safeTransposeSemitones = Math.max(-24, Math.min(24, Math.round(transposeSemitones)));
  const transposeOctaves = Math.trunc(safeTransposeSemitones / 12);
  const formattedTransposeLabel =
    safeTransposeSemitones > 0 ? `+${safeTransposeSemitones} st` : `${safeTransposeSemitones} st`;

  const [stereoPanPct, setStereoPanPct] = useState<number>(0);
  const [stereoWidthPct, setStereoWidthPct] = useState<number>(100);
  const safeStereoPanPct = Math.max(-100, Math.min(100, Math.round(stereoPanPct)));
  const safeStereoWidthPct = Math.max(0, Math.min(200, Math.round(stereoWidthPct)));
  const safeStereoPan = safeStereoPanPct / 100;
  const safeStereoWidth = safeStereoWidthPct / 100;

  const [reverbMixPct, setReverbMixPct] = useState<number>(20);
  const [roomSizePct, setRoomSizePct] = useState<number>(45);
  const safeReverbMixPct = Math.max(0, Math.min(100, Math.round(reverbMixPct)));
  const safeRoomSizePct = Math.max(10, Math.min(100, Math.round(roomSizePct)));
  const safeReverbMix = safeReverbMixPct / 100;
  const safeRoomSize = safeRoomSizePct / 100;

  const [toneFilterPct, setToneFilterPct] = useState<number>(0);
  const [filterCutoffPct, setFilterCutoffPct] = useState<number>(70);
  const safeToneFilterPct = Math.max(-100, Math.min(100, Math.round(toneFilterPct)));
  const safeFilterCutoffPct = Math.max(10, Math.min(100, Math.round(filterCutoffPct)));
  const safeToneFilter = safeToneFilterPct / 100;
  const safeFilterCutoff = safeFilterCutoffPct / 100;

  const [compressorAmountPct, setCompressorAmountPct] = useState<number>(30);
  const [limiterCeilingPct, setLimiterCeilingPct] = useState<number>(92);
  const safeCompressorAmountPct = Math.max(0, Math.min(100, Math.round(compressorAmountPct)));
  const safeLimiterCeilingPct = Math.max(50, Math.min(100, Math.round(limiterCeilingPct)));
  const safeCompressorAmount = safeCompressorAmountPct / 100;
  const safeLimiterCeiling = safeLimiterCeilingPct / 100;

  const [masterGainPct, setMasterGainPct] = useState<number>(100);
  const [masterMute, setMasterMute] = useState<boolean>(false);
  const safeMasterGainPct = Math.max(0, Math.min(150, Math.round(masterGainPct)));
  const effectiveMasterGainPct = masterMute ? 0 : safeMasterGainPct;
  const safeMasterGain = effectiveMasterGainPct / 100;

  type A13AudioSnapshot = {
    muteTrebleVoice: boolean;
    soloTrebleVoice: boolean;
    muteBassVoice: boolean;
    soloBassVoice: boolean;
    transposeSemitones: number;
    stereoPanPct: number;
    stereoWidthPct: number;
    reverbMixPct: number;
    roomSizePct: number;
    toneFilterPct: number;
    filterCutoffPct: number;
    compressorAmountPct: number;
    limiterCeilingPct: number;
    masterGainPct: number;
    masterMute: boolean;
  };
  const [savedAudioSnapshot, setSavedAudioSnapshot] = useState<A13AudioSnapshot | null>(null);

  const captureA13AudioSnapshot = (): A13AudioSnapshot => ({
    muteTrebleVoice,
    soloTrebleVoice,
    muteBassVoice,
    soloBassVoice,
    transposeSemitones: safeTransposeSemitones,
    stereoPanPct: safeStereoPanPct,
    stereoWidthPct: safeStereoWidthPct,
    reverbMixPct: safeReverbMixPct,
    roomSizePct: safeRoomSizePct,
    toneFilterPct: safeToneFilterPct,
    filterCutoffPct: safeFilterCutoffPct,
    compressorAmountPct: safeCompressorAmountPct,
    limiterCeilingPct: safeLimiterCeilingPct,
    masterGainPct: safeMasterGainPct,
    masterMute,
  });

  const applyA13AudioSnapshot = (snap: A13AudioSnapshot) => {
    setMuteTrebleVoice(snap.muteTrebleVoice);
    setSoloTrebleVoice(snap.soloTrebleVoice);
    setMuteBassVoice(snap.muteBassVoice);
    setSoloBassVoice(snap.soloBassVoice);
    setTransposeSemitones(snap.transposeSemitones);
    setStereoPanPct(snap.stereoPanPct);
    setStereoWidthPct(snap.stereoWidthPct);
    setReverbMixPct(snap.reverbMixPct);
    setRoomSizePct(snap.roomSizePct);
    setToneFilterPct(snap.toneFilterPct);
    setFilterCutoffPct(snap.filterCutoffPct);
    setCompressorAmountPct(snap.compressorAmountPct);
    setLimiterCeilingPct(snap.limiterCeilingPct);
    setMasterGainPct(snap.masterGainPct);
    setMasterMute(snap.masterMute);
  };

  const resetAllA13Audio = () => {
    applyA13AudioSnapshot({
      muteTrebleVoice: false,
      soloTrebleVoice: false,
      muteBassVoice: false,
      soloBassVoice: false,
      transposeSemitones: 0,
      stereoPanPct: 0,
      stereoWidthPct: 100,
      reverbMixPct: 20,
      roomSizePct: 45,
      toneFilterPct: 0,
      filterCutoffPct: 70,
      compressorAmountPct: 30,
      limiterCeilingPct: 92,
      masterGainPct: 100,
      masterMute: false,
    });
  };

  const A13_SCENE_SLOT_NAMES = ['Scene 1', 'Scene 2', 'Scene 3', 'Scene 4'] as const;
  type A13SceneSlotName = (typeof A13_SCENE_SLOT_NAMES)[number];
  const [a13SceneSlots, setA13SceneSlots] = useState<Record<A13SceneSlotName, A13AudioSnapshot | null>>({
    'Scene 1': null,
    'Scene 2': null,
    'Scene 3': null,
    'Scene 4': null,
  });
  const [activeA13Scene, setActiveA13Scene] = useState<A13SceneSlotName>('Scene 1');

  const saveA13SceneSlot = (slot: A13SceneSlotName) => {
    setActiveA13Scene(slot);
    setA13SceneSlots((prev) => ({
      ...prev,
      [slot]: captureA13AudioSnapshot(),
    }));
  };

  const recallA13SceneSlot = (slot: A13SceneSlotName) => {
    const snap = a13SceneSlots[slot];
    if (!snap) return;
    setActiveA13Scene(slot);
    applyA13AudioSnapshot(snap);
  };

  const clearA13SceneSlot = (slot: A13SceneSlotName) => {
    setA13SceneSlots((prev) => ({
      ...prev,
      [slot]: null,
    }));
  };

  const [sceneMorphSource, setSceneMorphSource] = useState<A13SceneSlotName>('Scene 1');
  const [sceneMorphTarget, setSceneMorphTarget] = useState<A13SceneSlotName>('Scene 2');
  const [sceneMorphPct, setSceneMorphPct] = useState<number>(0);
  const safeSceneMorphPct = Math.max(0, Math.min(100, Math.round(sceneMorphPct)));
  const safeSceneMorph = safeSceneMorphPct / 100;

  const lerpAudioNum = (a: number, b: number, t: number, roundInt = true): number => {
    const val = a + (b - a) * t;
    return roundInt ? Math.round(val) : val;
  };

  const applyMorphedScenes = (
    fromSlot: A13SceneSlotName,
    toSlot: A13SceneSlotName,
    morphRatio: number
  ) => {
    const snapA = a13SceneSlots[fromSlot];
    const snapB = a13SceneSlots[toSlot];
    if (!snapA || !snapB) return;
    const t = Math.max(0, Math.min(1, morphRatio));
    const useTargetFlags = t >= 0.5;
    applyA13AudioSnapshot({
      muteTrebleVoice: useTargetFlags ? snapB.muteTrebleVoice : snapA.muteTrebleVoice,
      soloTrebleVoice: useTargetFlags ? snapB.soloTrebleVoice : snapA.soloTrebleVoice,
      muteBassVoice: useTargetFlags ? snapB.muteBassVoice : snapA.muteBassVoice,
      soloBassVoice: useTargetFlags ? snapB.soloBassVoice : snapA.soloBassVoice,
      transposeSemitones: lerpAudioNum(snapA.transposeSemitones, snapB.transposeSemitones, t),
      stereoPanPct: lerpAudioNum(snapA.stereoPanPct, snapB.stereoPanPct, t),
      stereoWidthPct: lerpAudioNum(snapA.stereoWidthPct, snapB.stereoWidthPct, t),
      reverbMixPct: lerpAudioNum(snapA.reverbMixPct, snapB.reverbMixPct, t),
      roomSizePct: lerpAudioNum(snapA.roomSizePct, snapB.roomSizePct, t),
      toneFilterPct: lerpAudioNum(snapA.toneFilterPct, snapB.toneFilterPct, t),
      filterCutoffPct: lerpAudioNum(snapA.filterCutoffPct, snapB.filterCutoffPct, t),
      compressorAmountPct: lerpAudioNum(snapA.compressorAmountPct, snapB.compressorAmountPct, t),
      limiterCeilingPct: lerpAudioNum(snapA.limiterCeilingPct, snapB.limiterCeilingPct, t),
      masterGainPct: lerpAudioNum(snapA.masterGainPct, snapB.masterGainPct, t),
      masterMute: useTargetFlags ? snapB.masterMute : snapA.masterMute,
    });
  };

  const A13_GLIDE_CURVES = ['linear', 'easeInOut', 'easeOut', 'easeIn'] as const;
  type A13GlideCurve = (typeof A13_GLIDE_CURVES)[number];
  const [sceneGlideCurve, setSceneGlideCurve] = useState<A13GlideCurve>('easeInOut');

  const applySceneGlideCurve = (progress: number, curve: A13GlideCurve): number => {
    const t = Math.max(0, Math.min(1, progress));
    if (curve === 'linear') return t;
    if (curve === 'easeIn') return t * t;
    if (curve === 'easeOut') return 1 - (1 - t) * (1 - t);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  };

  const A13_GLIDE_LOOP_MODES = ['off', 'loop', 'pingPong'] as const;
  type A13GlideLoopMode = (typeof A13_GLIDE_LOOP_MODES)[number];
  const [sceneGlideLoopMode, setSceneGlideLoopMode] = useState<A13GlideLoopMode>('off');

  const A13_GLIDE_BEAT_PRESETS = [1, 2, 4, 8, 16] as const;
  const [sceneGlideBeats, setSceneGlideBeats] = useState<number>(4);
  const [sceneGlideTempoSync, setSceneGlideTempoSync] = useState<boolean>(false);
  const safeSceneGlideBeats = Math.max(1, Math.min(16, Math.round(sceneGlideBeats)));
  const activeTempoBpm =
    typeof safeTempoBpm === 'number' && Number.isFinite(safeTempoBpm) && safeTempoBpm > 0
      ? safeTempoBpm
      : typeof tempoBpm === 'number' && Number.isFinite(tempoBpm) && tempoBpm > 0
        ? tempoBpm
        : 120;
  const tempoSyncedGlideMs = Math.max(
    100,
    Math.min(15000, Math.round((60000 / activeTempoBpm) * safeSceneGlideBeats))
  );
  const effectiveSceneGlideMs = sceneGlideTempoSync ? tempoSyncedGlideMs : safeSceneGlideMs;

  const A13_GLIDE_SWING_PRESETS = [0, 25, 50, 67, 100] as const;
  const [sceneGlideSwingPct, setSceneGlideSwingPct] = useState<number>(0);
  const safeSceneGlideSwingPct = Math.max(0, Math.min(100, Math.round(sceneGlideSwingPct)));
  const safeSceneGlideSwing = safeSceneGlideSwingPct / 100;

  const applySceneGlideGroove = (
    curvedProgress: number,
    elapsedMs: number,
    swingRatio: number
  ): number => {
    const base = Math.max(0, Math.min(1, curvedProgress));
    if (swingRatio <= 0 || base <= 0 || base >= 1) return base;
    const beatMs = Math.max(120, 60000 / activeTempoBpm);
    const beatPhase = ((elapsedMs % beatMs) / beatMs) * Math.PI * 2;
    const grooveOffset = Math.sin(beatPhase) * 0.08 * swingRatio * Math.sin(base * Math.PI);
    return Math.max(0, Math.min(1, base + grooveOffset));
  };

  const A13_GLIDE_STEP_PRESETS = [0, 1, 5, 10, 25, 50] as const;
  const [sceneGlideStepPct, setSceneGlideStepPct] = useState<number>(0);
  const safeSceneGlideStepPct = Math.max(0, Math.min(50, Math.round(sceneGlideStepPct)));

  const quantizeSceneGlidePct = (rawPct: number, stepPct: number): number => {
    const clamped = Math.max(0, Math.min(100, Math.round(rawPct)));
    if (stepPct <= 0) return clamped;
    return Math.max(0, Math.min(100, Math.round(clamped / stepPct) * stepPct));
  };

  const [sceneGlideCycleCount, setSceneGlideCycleCount] = useState<number>(0);
  const [sceneGlideProgressPct, setSceneGlideProgressPct] = useState<number>(0);
  const [sceneGlideMinPct, setSceneGlideMinPct] = useState<number>(0);
  const [sceneGlideMaxPct, setSceneGlideMaxPct] = useState<number>(100);
  const [sceneGlideAutoArm, setSceneGlideAutoArm] = useState<boolean>(false);
  const sceneGlideCycleRef = useRef<{
    startPct: number;
    targetPct: number;
    startedAt: number;
  } | null>(null);

  const safeSceneGlideMinPct = Math.max(0, Math.min(95, Math.round(sceneGlideMinPct)));
  const safeSceneGlideMaxPct = Math.max(
    safeSceneGlideMinPct + 5,
    Math.min(100, Math.round(sceneGlideMaxPct))
  );

  const clampSceneGlideRange = (pct: number): number =>
    Math.max(safeSceneGlideMinPct, Math.min(safeSceneGlideMaxPct, Math.round(pct)));

  const resetSceneGlide = () => {
    stopSceneGlide();
    sceneGlideCycleRef.current = null;
    setSceneGlideCycleCount(0);
    setSceneGlideProgressPct(0);
    const resetPct = clampSceneGlideRange(safeSceneGlideMinPct);
    setSceneMorphPct(resetPct);
    applyMorphedScenes(sceneMorphSource, sceneMorphTarget, resetPct / 100);
  };

  const flipSceneGlideDirection = () => {
    const activeCycle = sceneGlideCycleRef.current;
    if (activeCycle) {
      const nextStart = activeCycle.targetPct;
      const nextTarget = activeCycle.startPct;
      activeCycle.startPct = nextStart;
      activeCycle.targetPct = nextTarget;
      activeCycle.startedAt = Date.now();
      return;
    }
    const invertedPct = clampSceneGlideRange(
      safeSceneGlideMaxPct - (safeSceneGlidePct - safeSceneGlideMinPct)
    );
    setSceneMorphPct(invertedPct);
    applyMorphedScenes(sceneMorphSource, sceneMorphTarget, invertedPct / 100);
  };

  const [sceneGlideMaxCycles, setSceneGlideMaxCycles] = useState<number>(0);
  const [isSceneGlidePaused, setIsSceneGlidePaused] = useState<boolean>(false);
  const [sceneGlideDelayMs, setSceneGlideDelayMs] = useState<number>(0);
  const [sceneGlideJitterPct, setSceneGlideJitterPct] = useState<number>(0);
  const [sceneGlidePresetSummary, setSceneGlidePresetSummary] = useState<string>('Default');
  const sceneGlidePresetRef = useRef<{
    glideMs: number;
    curve: A13GlideCurve;
    loopMode: A13GlideLoopMode;
    beats: number;
    tempoSync: boolean;
    swingPct: number;
    stepPct: number;
    minPct: number;
    maxPct: number;
    autoArm: boolean;
    maxCycles: number;
    delayMs: number;
    jitterPct: number;
  } | null>(null);
  const sceneGlidePausedAtRef = useRef<number | null>(null);
  const sceneGlideDelayTimerRef = useRef<number | null>(null);

  const safeSceneGlideMaxCycles = Math.max(0, Math.min(16, Math.round(sceneGlideMaxCycles)));
  const safeSceneGlideDelayMs = Math.max(0, Math.min(2000, Math.round(sceneGlideDelayMs)));
  const safeSceneGlideJitterPct = Math.max(0, Math.min(25, Math.round(sceneGlideJitterPct)));

  const clearSceneGlideDelay = () => {
    if (sceneGlideDelayTimerRef.current !== null) {
      window.clearTimeout(sceneGlideDelayTimerRef.current);
      sceneGlideDelayTimerRef.current = null;
    }
  };

  const toggleSceneGlidePause = () => {
    const active = sceneGlideCycleRef.current;
    if (!isSceneGliding || !active) return;
    if (!isSceneGlidePaused) {
      sceneGlidePausedAtRef.current = Date.now();
      setIsSceneGlidePaused(true);
    } else {
      if (sceneGlidePausedAtRef.current !== null) {
        const pausedDelta = Date.now() - sceneGlidePausedAtRef.current;
        active.startedAt += pausedDelta;
        sceneGlidePausedAtRef.current = null;
      }
      setIsSceneGlidePaused(false);
    }
  };

  const applySceneGlideJitter = (progressVal: number, jitterPctVal: number): number => {
    const clamped = Math.max(0, Math.min(1, progressVal));
    if (jitterPctVal <= 0 || clamped <= 0 || clamped >= 1) return clamped;
    const jitterAmp = (jitterPctVal / 100) * 0.12;
    const delta = ((Math.random() * 2 - 1) * jitterAmp) * Math.sin(clamped * Math.PI);
    return Math.max(0, Math.min(1, clamped + delta));
  };

  const saveSceneGlidePreset = () => {
    sceneGlidePresetRef.current = {
      glideMs: safeSceneGlideMs,
      curve: sceneGlideCurve,
      loopMode: sceneGlideLoopMode,
      beats: safeSceneGlideBeats,
      tempoSync: sceneGlideTempoSync,
      swingPct: safeSceneGlideSwingPct,
      stepPct: safeSceneGlideStepPct,
      minPct: safeSceneGlideMinPct,
      maxPct: safeSceneGlideMaxPct,
      autoArm: sceneGlideAutoArm,
      maxCycles: safeSceneGlideMaxCycles,
      delayMs: safeSceneGlideDelayMs,
      jitterPct: safeSceneGlideJitterPct,
    };
    setSceneGlidePresetSummary(
      `${effectiveSceneGlideMs}ms/${sceneGlideCurve}/${sceneGlideLoopMode}`
    );
  };

  const loadSceneGlidePreset = () => {
    const preset = sceneGlidePresetRef.current;
    if (!preset) return;
    setSceneGlideMs(preset.glideMs);
    setSceneGlideCurve(preset.curve);
    setSceneGlideLoopMode(preset.loopMode);
    setSceneGlideBeats(preset.beats);
    setSceneGlideTempoSync(preset.tempoSync);
    setSceneGlideSwingPct(preset.swingPct);
    setSceneGlideStepPct(preset.stepPct);
    setSceneGlideMinPct(preset.minPct);
    setSceneGlideMaxPct(preset.maxPct);
    setSceneGlideAutoArm(preset.autoArm);
    setSceneGlideMaxCycles(preset.maxCycles);
    setSceneGlideDelayMs(preset.delayMs);
    setSceneGlideJitterPct(preset.jitterPct);
  };

  const A13_GLIDE_INTERVAL_PRESETS = [25, 50, 100, 200] as const;
  const A13_GLIDE_SPEED_PRESETS = [0.5, 1, 1.5, 2] as const;
  const [sceneGlideIntervalMs, setSceneGlideIntervalMs] = useState<number>(50);
  const [sceneGlideSpeedMult, setSceneGlideSpeedMult] = useState<number>(1);
  const [sceneGlideSnapWindowPct, setSceneGlideSnapWindowPct] = useState<number>(0);
  const [sceneGlideLastEvent, setSceneGlideLastEvent] = useState<string>('Idle');

  const safeSceneGlideIntervalMs = Math.max(25, Math.min(250, Math.round(sceneGlideIntervalMs)));
  const safeSceneGlideSpeedMult = Math.max(0.25, Math.min(4, Number(sceneGlideSpeedMult) || 1));
  const safeSceneGlideSnapWindowPct = Math.max(0, Math.min(15, Math.round(sceneGlideSnapWindowPct)));
  const scaledSceneGlideMs = Math.max(
    50,
    Math.min(30000, Math.round(effectiveSceneGlideMs / safeSceneGlideSpeedMult))
  );

  const applySceneGlideDetent = (pct: number): number => {
    const clamped = clampSceneGlideRange(pct);
    if (safeSceneGlideSnapWindowPct <= 0) return clamped;
    const midPct = Math.round((safeSceneGlideMinPct + safeSceneGlideMaxPct) / 2);
    const detents = [safeSceneGlideMinPct, midPct, safeSceneGlideMaxPct];
    for (const detent of detents) {
      if (Math.abs(clamped - detent) <= safeSceneGlideSnapWindowPct) {
        return clampSceneGlideRange(detent);
      }
    }
    return clamped;
  };

  const jumpSceneGlideToPct = (targetPct: number) => {
    const snapA = a13SceneSlots[sceneMorphSource];
    const snapB = a13SceneSlots[sceneMorphTarget];
    if (!snapA || !snapB) return;
    const nextPct = applySceneGlideDetent(
      quantizeSceneGlidePct(targetPct, safeSceneGlideStepPct)
    );
    setSceneMorphPct(nextPct);
    applyMorphedScenes(sceneMorphSource, sceneMorphTarget, nextPct / 100);
    setSceneGlideLastEvent(`Jumped to ${nextPct}%`);
  };

  const [sceneGlideHoldMs, setSceneGlideHoldMs] = useState<number>(0);
  const [sceneGlideStartOffsetPct, setSceneGlideStartOffsetPct] = useState<number>(0);
  const sceneGlideHoldUntilRef = useRef<number>(0);

  const safeSceneGlideHoldMs = Math.max(0, Math.min(2000, Math.round(sceneGlideHoldMs)));
  const safeSceneGlideStartOffsetPct = Math.max(0, Math.min(100, Math.round(sceneGlideStartOffsetPct)));

  const nudgeSceneGlidePct = (deltaPct: number) => {
    const snapA = a13SceneSlots[sceneMorphSource];
    const snapB = a13SceneSlots[sceneMorphTarget];
    if (!snapA || !snapB) return;
    const stepBase = safeSceneGlideStepPct > 0 ? safeSceneGlideStepPct : 1;
    const raw = safeSceneGlidePct + deltaPct * stepBase;
    const nextPct = applySceneGlideDetent(quantizeSceneGlidePct(raw, safeSceneGlideStepPct));
    setSceneMorphPct(nextPct);
    applyMorphedScenes(sceneMorphSource, sceneMorphTarget, nextPct / 100);
    setSceneGlideLastEvent(`Nudged to ${nextPct}%`);
  };

  const swapSceneGlideSlots = () => {
    setSceneMorphSource(sceneMorphTarget);
    setSceneMorphTarget(sceneMorphSource);
    setSceneGlideLastEvent(`Swapped slots ${sceneMorphTarget} <-> ${sceneMorphSource}`);
  };

  const sceneGlideConfigSummary = `${scaledSceneGlideMs}ms | ${sceneGlideCurve} | ${sceneGlideLoopMode} | ${safeSceneGlideSpeedMult.toFixed(2)}x`;

  const [a13CueMeasures, setA13CueMeasures] = useState<number[]>([1, 5, 9]);
  const [a13CueStatus, setA13CueStatus] = useState<string>('Ready');

  const resolveCurrentMeasureNumber = (): number => {
    const raw =
      typeof currentMeasure === 'number' && Number.isFinite(currentMeasure)
        ? currentMeasure
        : typeof playheadMeasure === 'number' && Number.isFinite(playheadMeasure)
          ? playheadMeasure
          : 1;
    return Math.max(1, Math.round(raw));
  };

  const applyMeasureJump = (targetMeasure: number) => {
    const safeMeasure = Math.max(1, Math.round(targetMeasure));
    if (typeof setCurrentMeasure === 'function') {
      setCurrentMeasure(safeMeasure);
    }
    if (typeof setPlayheadMeasure === 'function') {
      setPlayheadMeasure(safeMeasure);
    }
    if (typeof jumpToMeasure === 'function') {
      jumpToMeasure(safeMeasure);
    }
    setA13CueStatus(`Jumped to Measure ${safeMeasure}`);
  };

  const addPlaybackCueMarker = () => {
    const m = resolveCurrentMeasureNumber();
    setA13CueMeasures((prev) => {
      if (prev.includes(m)) {
        setA13CueStatus(`Cue M${m} already set`);
        return prev;
      }
      const next = [...prev, m].sort((a, b) => a - b);
      setA13CueStatus(`Added Cue M${m}`);
      return next;
    });
  };

  const clearPlaybackCues = () => {
    setA13CueMeasures([]);
    setA13CueStatus('Cleared all cues');
  };

  const [a13MeasureLoopEnabled, setA13MeasureLoopEnabled] = useState<boolean>(false);
  const [a13LoopStartMeasure, setA13LoopStartMeasure] = useState<number>(1);
  const [a13LoopEndMeasure, setA13LoopEndMeasure] = useState<number>(4);
  const [a13AbLoopStatus, setA13AbLoopStatus] = useState<string>('A-B Loop Off');

  const safeA13LoopStart = Math.max(1, Math.round(a13LoopStartMeasure));
  const safeA13LoopEnd = Math.max(safeA13LoopStart, Math.round(a13LoopEndMeasure));

  const setA13LoopStartFromCurrent = () => {
    const m = resolveCurrentMeasureNumber();
    setA13LoopStartMeasure(m);
    if (safeA13LoopEnd < m) {
      setA13LoopEndMeasure(m);
    }
    setA13AbLoopStatus(`Loop Start set to M${m}`);
  };

  const setA13LoopEndFromCurrent = () => {
    const m = resolveCurrentMeasureNumber();
    const nextStart = Math.min(safeA13LoopStart, m);
    setA13LoopStartMeasure(nextStart);
    setA13LoopEndMeasure(m);
    setA13AbLoopStatus(`Loop End set to M${m}`);
  };

  const toggleA13MeasureLoop = () => {
    setA13MeasureLoopEnabled((prev) => {
      const next = !prev;
      setA13AbLoopStatus(
        next ? `A-B Loop Active: M${safeA13LoopStart}–M${safeA13LoopEnd}` : 'A-B Loop Off'
      );
      return next;
    });
  };

  const [a13TransposeSemitones, setA13TransposeSemitones] = useState<number>(0);
  const [a13VelocityScalePct, setA13VelocityScalePct] = useState<number>(100);
  const [a13CountInBars, setA13CountInBars] = useState<number>(0);
  const [a13GateScalePct, setA13GateScalePct] = useState<number>(100);
  const [a13PerfStatus, setA13PerfStatus] = useState<string>('Standard Engine');

  const safeA13Transpose = Math.max(-12, Math.min(12, Math.round(a13TransposeSemitones)));
  const safeA13VelocityScalePct = Math.max(25, Math.min(150, Math.round(a13VelocityScalePct)));
  const safeA13CountInBars = Math.max(0, Math.min(4, Math.round(a13CountInBars)));
  const safeA13GateScalePct = Math.max(25, Math.min(150, Math.round(a13GateScalePct)));

  const resetA13PerformanceEngine = () => {
    setA13TransposeSemitones(0);
    setA13VelocityScalePct(100);
    setA13CountInBars(0);
    setA13GateScalePct(100);
    setA13PerfStatus('Reset to 0st / 100% vel / 0 count-in / 100% gate');
  };

  const [a13MetronomeGainPct, setA13MetronomeGainPct] = useState<number>(70);
  const [a13DownbeatAccentEnabled, setA13DownbeatAccentEnabled] = useState<boolean>(true);
  const [a13HeadroomDb, setA13HeadroomDb] = useState<number>(0);
  const [a13MeasureLoopCycles, setA13MeasureLoopCycles] = useState<number>(0);

  const safeA13MetronomeGainPct = Math.max(0, Math.min(150, Math.round(a13MetronomeGainPct)));
  const safeA13HeadroomDb = Math.max(-12, Math.min(0, Math.round(a13HeadroomDb)));
  const safeA13LoopCycles = Math.max(0, Math.round(a13MeasureLoopCycles));

  const stepPlaybackMeasureBy = (deltaMeasures: number) => {
    const currentM = resolveCurrentMeasureNumber();
    const nextM = Math.max(1, currentM + Math.round(deltaMeasures));
    applyMeasureJump(nextM);
  };

  const recordA13LoopCycle = () => {
    setA13MeasureLoopCycles((prev) => prev + 1);
  };

  const resetA13LoopCycles = () => {
    setA13MeasureLoopCycles(0);
    setA13AbLoopStatus('Loop cycles reset to 0');
  };

  const a13EngineSummary = `T:${safeA13Transpose > 0 ? `+${safeA13Transpose}` : safeA13Transpose}st | V:${safeA13VelocityScalePct}% | G:${safeA13GateScalePct}% | CI:${safeA13CountInBars} | Met:${safeA13MetronomeGainPct}%${a13DownbeatAccentEnabled ? '!' : ''} | Lim:${safeA13HeadroomDb}dB`;

  type A13VoiceFocusMode = 'all' | 'right-hand' | 'left-hand';
  const [a13TempoScalePct, setA13TempoScalePct] = useState<number>(100);
  const [a13VoiceFocusMode, setA13VoiceFocusMode] = useState<A13VoiceFocusMode>('all');
  const [a13LeadInClickEnabled, setA13LeadInClickEnabled] = useState<boolean>(true);
  const [a13TapStatus, setA13TapStatus] = useState<string>('Tap Tempo Ready');
  const a13TapTimesRef = useRef<number[]>([]);

  const safeA13TempoScalePct = Math.max(50, Math.min(150, Math.round(a13TempoScalePct)));

  const applyScaledTempoValue = (targetBpm: number) => {
    const clampedBpm = Math.max(20, Math.min(320, Math.round(targetBpm)));
    if (typeof setTempoBpm === 'function') {
      setTempoBpm(clampedBpm);
    } else if (typeof setBpm === 'function') {
      setBpm(clampedBpm);
    }
  };

  const handleA13TapTempo = () => {
    const nowMs = Date.now();
    const recent = [...a13TapTimesRef.current.filter((t) => nowMs - t <= 3000), nowMs].slice(-6);
    a13TapTimesRef.current = recent;
    if (recent.length < 2) {
      setA13TapStatus('Tap again to measure BPM');
      return;
    }
    let sumDiff = 0;
    for (let i = 1; i < recent.length; i += 1) {
      sumDiff += recent[i] - recent[i - 1];
    }
    const avgIntervalMs = sumDiff / (recent.length - 1);
    if (avgIntervalMs > 0) {
      const estimatedBpm = Math.max(20, Math.min(320, Math.round(60000 / avgIntervalMs)));
      applyScaledTempoValue(estimatedBpm);
      setA13TapStatus(`Tapped ${estimatedBpm} BPM (${recent.length} taps)`);
    }
  };

  type A13DamperPedalMode = 'auto' | 'always-on' | 'dry';
  const [a13HumanizeMs, setA13HumanizeMs] = useState<number>(0);
  const [a13DamperPedalMode, setA13DamperPedalMode] = useState<A13DamperPedalMode>('auto');
  const [a13ReturnToLoopStartOnStop, setA13ReturnToLoopStartOnStop] = useState<boolean>(true);
  const [a13DiagnosticsStatus, setA13DiagnosticsStatus] = useState<string>('Audio Engine Nominal');

  const safeA13HumanizeMs = Math.max(0, Math.min(35, Math.round(a13HumanizeMs)));

  const jumpToAdjacentCue = (direction: -1 | 1) => {
    if (a13CueMeasures.length === 0) {
      setA13DiagnosticsStatus('No cues set');
      return;
    }
    const currentM = resolveCurrentMeasureNumber();
    const sortedCues = [...a13CueMeasures].sort((a, b) => a - b);
    if (direction > 0) {
      const nextCue = sortedCues.find((m) => m > currentM) ?? sortedCues[0];
      applyMeasureJump(nextCue);
      setA13DiagnosticsStatus(`Next cue: M${nextCue}`);
    } else {
      let prevCue = sortedCues[sortedCues.length - 1];
      for (let i = sortedCues.length - 1; i >= 0; i -= 1) {
        if (sortedCues[i] < currentM) {
          prevCue = sortedCues[i];
          break;
        }
      }
      applyMeasureJump(prevCue);
      setA13DiagnosticsStatus(`Prev cue: M${prevCue}`);
    }
  };

  const a13AudioDiagnostics = `Hum:${safeA13HumanizeMs}ms | Ped:${a13DamperPedalMode} | Rate:${safeA13TempoScalePct}% | Voice:${a13VoiceFocusMode}`;

  const [a13MasterGainPct, setA13MasterGainPct] = useState<number>(100);
  const [a13StereoPanPct, setA13StereoPanPct] = useState<number>(0);
  const [a13MaxVoices, setA13MaxVoices] = useState<number>(64);
  const [a13LoopCountInEnabled, setA13LoopCountInEnabled] = useState<boolean>(false);
  const [a13OutputBusStatus, setA13OutputBusStatus] = useState<string>('Output Bus Ready');

  const safeA13MasterGainPct = Math.max(0, Math.min(150, Math.round(a13MasterGainPct)));
  const safeA13StereoPanPct = Math.max(-100, Math.min(100, Math.round(a13StereoPanPct)));
  const safeA13MaxVoices = Math.max(16, Math.min(128, Math.round(a13MaxVoices)));

  const panLabel =
    safeA13StereoPanPct === 0
      ? 'C'
      : safeA13StereoPanPct < 0
        ? `L${Math.abs(safeA13StereoPanPct)}`
        : `R${safeA13StereoPanPct}`;

  const a13OutputBusReadout = `Gain:${safeA13MasterGainPct}% | Pan:${panLabel} | Voices:${safeA13MaxVoices} | LoopCI:${a13LoopCountInEnabled ? 'ON' : 'OFF'}`;

  const [a13ReverbMixPct, setA13ReverbMixPct] = useState<number>(20);
  const [a13ToneCutoffPct, setA13ToneCutoffPct] = useState<number>(80);
  const [a13TargetLoopCycles, setA13TargetLoopCycles] = useState<number>(0);
  const [a13DspStatus, setA13DspStatus] = useState<string>('DSP Bus Ready');

  const safeA13ReverbMixPct = Math.max(0, Math.min(100, Math.round(a13ReverbMixPct)));
  const safeA13ToneCutoffPct = Math.max(10, Math.min(100, Math.round(a13ToneCutoffPct)));
  const safeA13TargetLoopCycles = Math.max(0, Math.min(16, Math.round(a13TargetLoopCycles)));

  const resetAllA13PlaybackEngine = () => {
    setA13TransposeSemitones(0);
    setA13VelocityScalePct(100);
    setA13CountInBars(0);
    setA13GateScalePct(100);
    setA13MetronomeGainPct(70);
    setA13DownbeatAccentEnabled(true);
    setA13HeadroomDb(0);
    setA13MeasureLoopCycles(0);
    setA13TempoScalePct(100);
    setA13VoiceFocusMode('all');
    setA13LeadInClickEnabled(true);
    setA13HumanizeMs(0);
    setA13DamperPedalMode('auto');
    setA13ReturnToLoopStartOnStop(true);
    setA13MasterGainPct(100);
    setA13StereoPanPct(0);
    setA13MaxVoices(64);
    setA13LoopCountInEnabled(false);
    setA13ReverbMixPct(20);
    setA13ToneCutoffPct(80);
    setA13TargetLoopCycles(0);
    setA13DspStatus('Full A13 playback engine reset to defaults');
  };

  const a13DspTelemetry = `Rev:${safeA13ReverbMixPct}% | Tone:${safeA13ToneCutoffPct}% | TargetCycles:${safeA13TargetLoopCycles === 0 ? 'Inf' : safeA13TargetLoopCycles} | Gain:${safeA13MasterGainPct}%`;

  const [sceneGlideMs, setSceneGlideMs] = useState<number>(1200);
  const [isSceneGliding, setIsSceneGliding] = useState<boolean>(false);
  const safeSceneGlideMs = Math.max(250, Math.min(5000, Math.round(sceneGlideMs)));
  const sceneGlideTimerRef = useRef<number | null>(null);

  const stopSceneGlide = () => {
    if (sceneGlideTimerRef.current !== null) {
      window.clearInterval(sceneGlideTimerRef.current);
      sceneGlideTimerRef.current = null;
    }
    setIsSceneGliding(false);
  };

  const startSceneGlide = (targetPct = 100) => {
    const snapA = a13SceneSlots[sceneMorphSource];
    const snapB = a13SceneSlots[sceneMorphTarget];
    if (!snapA || !snapB) return;
    stopSceneGlide();
    let cycleStartPct = safeSceneMorphPct;
    let cycleTargetPct = Math.max(0, Math.min(100, Math.round(targetPct)));
    let cycleStartedAt = Date.now();
    const durationMs = effectiveSceneGlideMs;
    setIsSceneGliding(true);
    sceneGlideTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - cycleStartedAt;
      const progress = Math.min(1, elapsed / durationMs);
      const easedProgress = applySceneGlideCurve(progress, sceneGlideCurve);
      const groovedProgress = applySceneGlideGroove(easedProgress, elapsed, safeSceneGlideSwing);
      const rawNextPct = Math.round(cycleStartPct + (cycleTargetPct - cycleStartPct) * groovedProgress);
      const nextPct =
        progress >= 1
          ? cycleTargetPct
          : quantizeSceneGlidePct(rawNextPct, safeSceneGlideStepPct);
      setSceneMorphPct(nextPct);
      applyMorphedScenes(sceneMorphSource, sceneMorphTarget, nextPct / 100);
      if (progress >= 1) {
        if (sceneGlideLoopMode === 'pingPong') {
          const prevStart = cycleStartPct;
          cycleStartPct = cycleTargetPct;
          cycleTargetPct = prevStart;
          cycleStartedAt = Date.now();
        } else if (sceneGlideLoopMode === 'loop') {
          cycleStartedAt = Date.now();
        } else {
          stopSceneGlide();
        }
      }
    }, 50);
  };

  useEffect(() => {
    return () => {
      if (sceneGlideTimerRef.current !== null) {
        window.clearInterval(sceneGlideTimerRef.current);
        sceneGlideTimerRef.current = null;
      }
    };
  }, []);

  const formatChordWithInversion = (pitches: string[]): string => {
    if (pitches.length < 2) return pitches[0] ?? '';
    const detected = Chord.detect(pitches);
    const baseSymbol = detected[0] || pitches.join('-');
    const sorted = [...pitches].sort((a, b) => (Note.midi(a) ?? 0) - (Note.midi(b) ?? 0));
    const bassPitchClass = Note.pitchClass(sorted[0] ?? '');
    const rootPitchClass = Note.pitchClass(baseSymbol.replace(/[^A-G#b].*$/, '') || sorted[0] || '');
    if (bassPitchClass && rootPitchClass && bassPitchClass !== rootPitchClass && !baseSymbol.includes('/')) {
      return `${baseSymbol}/${bassPitchClass}`;
    }
    return baseSymbol;
  };
  const detectedChords = beatOneNotes.length >= 2 ? Chord.detect(beatOneNotes) : [];

  const handleAddPitch = (pitchClass: string) => {
    const octave = activeStaff === 0 ? 4 : 3;
    const scientific = `${pitchClass}${octave}`;
    const midi = Note.midi(scientific) ?? 60;

    audioEngine.previewNotes([scientific]);

    setScore((prev) => {
      const next = structuredClone(prev);
      const measure = next.parts[0].measures[0];
      const staffEvents = measure.events.filter((e) => e.staffIndex === activeStaff);

      if (chordStackMode && staffEvents.length > 0) {
        const lastEvent = staffEvents[staffEvents.length - 1];
        const exists = lastEvent.notes.some((n) => n.scientific === scientific);
        if (!exists) {
          lastEvent.notes.push({ scientific, midi });
          lastEvent.notes.sort((a, b) => a.midi - b.midi);
        }
      } else {
        const usedTicks = staffEvents.reduce((sum, e) => sum + e.durationTicks, 0);
        if (usedTicks + selectedDuration > 3840) {
          setStatusMsg('Measure 1 is full (4/4). Tap Clear or pick a shorter note.');
          return prev;
        }
        const newEvent: ScoreEvent = {
          id: createEventId(),
          startTick: usedTicks,
          durationTicks: selectedDuration,
          staffIndex: activeStaff,
          voice: 1,
          notes: [{ scientific, midi }],
        };
        measure.events.push(newEvent);
      }

      return next;
    });
  };

  const handleAddRest = () => {
    setStatusMsg(null);
    setScore((prev) => {
      const next = structuredClone(prev);
      const measure = next.parts[0].measures[0];
      const staffEvents = measure.events.filter(
        (ev) => ev.staffIndex === activeStaff
      );

      const usedTicks = staffEvents.reduce(
        (max, ev) => Math.max(max, ev.startTick + ev.durationTicks),
        0
      );

      const measureTicks =
        (measure.timeSignature.beats / measure.timeSignature.beatType) *
        4 *
        next.ppq;

      if (usedTicks + selectedDuration > measureTicks) {
        setStatusMsg('This measure is full. Tap Clear or pick a shorter duration.');
        return prev;
      }

      const newRest: ScoreEvent = {
        id: createEventId(),
        startTick: usedTicks,
        durationTicks: selectedDuration,
        staffIndex: activeStaff,
        voice: 1,
        notes: [],
        isRest: true,
      };

      measure.events.push(newRest);
      return next;
    });
  };

  const handleUndo = () => {
    const previous = pastRef.current.pop();
    if (!previous) return;

    futureRef.current.push(structuredClone(scoreRef.current));
    if (futureRef.current.length > 100) futureRef.current.shift();
    scoreRef.current = previous;
    setScoreState(previous);
    syncHistoryFlags();
    setStatusMsg('Undo');
  };

  const handleRedo = () => {
    const next = futureRef.current.pop();
    if (!next) return;

    pastRef.current.push(structuredClone(scoreRef.current));
    if (pastRef.current.length > 100) pastRef.current.shift();
    scoreRef.current = next;
    setScoreState(next);
    syncHistoryFlags();
    setStatusMsg('Redo');
  };

  const handleClear = () => {
    setScore((prev) => {
      const next = structuredClone(prev);
      next.parts[0].measures[0].events = [];
      return next;
    });
  };
const handleMotifSearch = () => {
  const motif = motifInput
    .split(',')
    .map((value) => Number(value.trim()));

  if (
    motif.length === 0 ||
    motif.some((pitch) => !Number.isInteger(pitch) || pitch < 0 || pitch > 127)
  ) {
    setMotifMessage('Enter valid MIDI pitches, separated by commas.');
    setMotifMatches([]);
    return;
  }

  const matches = searchMotif(score, motif, {
  transposed: findTransposed,
});

  setMotifMatches(matches);
  setMotifMessage(
    matches.length
      ? `Found ${matches.length} matching occurrence(s).`
      : 'No matching motif found.',
  );
};
const handleRhythmSearch = () => {
  const rhythm = rhythmSequence;

  if (rhythm.length === 0) {
    setRhythmMessage('Select at least one note value first.');
    setRhythmMatches([]);
    return;
  }

  const matches = searchRhythm(score, rhythm, {
    proportional: proportionalRhythm,
  });

  setRhythmMatches(matches);
  setRhythmMessage(
    matches.length
      ? `Found ${matches.length} matching rhythm(s).`
      : 'No matching rhythm found.',
  );
};
  const handlePlay = () => {
    if (isPlaying) return;
    setIsPlaying(true);
    audioEngine.playScore(score, () => setIsPlaying(false));
  };

  return showDevelopmentCenter ? (
    <DevelopmentCenter onBack={() => setShowDevelopmentCenter(false)} />
  ) : (
    <div className="app-shell" style={{ width: '100%', maxWidth: 1360, margin: '0 auto', padding: 'clamp(12px, 2vw, 24px)', boxSizing: 'border-box', fontFamily: 'system-ui, sans-serif', background: 'var(--bg)', color: 'var(--text)', minHeight: '100vh' }}>
      <header className="app-header" style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: '16px', flexWrap: 'wrap', padding: '14px 18px',
        marginBottom: '18px', background: 'var(--panel)',
        border: '1px solid var(--border)', borderRadius: '12px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '42px', height: '42px', display: 'grid',
            placeItems: 'center', borderRadius: '10px', background: '#1d4ed8',
            color: '#fff', fontSize: '23px', fontWeight: 800 }}>♫</div>
          <div>
            <div style={{ fontSize: '19px', fontWeight: 800 }}>Piano Engraver</div>
            <div style={{ fontSize: '11px', color: 'var(--muted, #64748b)' }}>Music notation studio · v0.1</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <input ref={jsonInputRef} type="file" accept=".json,application/json"
            onChange={handleImportJson} style={{ display: 'none' }} />
          <button type="button" onClick={() => jsonInputRef.current?.click()}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 650 }}>
            Open
          </button>
          <button type="button" onClick={() => setShowScoreManager((open) => !open)}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #0d9488', background: showScoreManager ? '#0d9488' : 'var(--bg)', color: showScoreManager ? '#fff' : 'var(--text)', fontWeight: 700 }}>
            Score Manager
          </button>
          <button type="button" onClick={handleExportJson}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #2563eb', background: '#2563eb', color: '#fff', fontWeight: 700 }}>
            Save Backup
          </button>
        <button
          type="button"
          onClick={() => setShowDevelopmentCenter(true)}
          style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #2563eb', background: 'var(--bg)', color: 'var(--text)', fontWeight: 700 }}
        >
          Development Center
        </button>
          <button type="button" onClick={handleUndo}
            disabled={!canUndo}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 650, opacity: !canUndo ? 0.45 : 1 }}>
            ↶ Undo
          </button>
          <button type="button" onClick={handleRedo}
            disabled={!canRedo}
            style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 650, opacity: !canRedo ? 0.45 : 1 }}>
            ↷ Redo
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
          <label htmlFor="app-theme" style={{ fontSize: '13px', fontWeight: 650 }}>Appearance</label>
          <select id="app-theme" value={theme}
            onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'amoled' | 'system')}
            style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }}>
            <option value="light">☀️ Light</option>
            <option value="dark">🌙 Dark</option>
            <option value="amoled">🌑 AMOLED</option>
            <option value="system">📱 System</option>
          </select>
        </div>
      </header>

      {showScoreManager && (
        <section style={{
          marginBottom: '18px', padding: '16px',
          border: '1px solid var(--border)', borderRadius: '12px',
          background: 'var(--panel)', color: 'var(--text)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: '18px' }}>Score Manager</h2>
              <div style={{ fontSize: '12px', color: 'var(--muted, #64748b)' }}>
                {scoreDocuments.length} composition(s) · Active: {scoreTitle}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap' }}>
              <button type="button" onClick={createNewScoreDocument}>+ New</button>
              <button type="button" onClick={saveCurrentDocument}>Save</button>
              <button type="button" onClick={renameCurrentDocument}>Rename</button>
              <button type="button" onClick={deleteCurrentDocument}
                disabled={scoreDocuments.length <= 1}>Delete</button>
              <button type="button" onClick={() => setShowScoreManager(false)}>Close</button>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '8px', marginTop: '14px' }}>
            {scoreDocuments.map((item) => (
              <div key={item.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                gap: '10px', flexWrap: 'wrap', padding: '10px',
                border: '1px solid var(--border)', borderRadius: '8px',
                background: item.id === activeDocumentId ? 'var(--bg)' : 'transparent',
              }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{item.title}</div>
                  <div style={{ fontSize: '12px', color: 'var(--muted, #64748b)' }}>
                    {item.composer} · {item.tempoBpm} BPM
                    {item.id === activeDocumentId ? ' · Current composition' : ''}
                  </div>
                </div>
                <button type="button" onClick={() => openScoreDocument(item.id)}
                  disabled={item.id === activeDocumentId}>
                  {item.id === activeDocumentId ? 'Open' : 'Open composition'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="workspace-layout">
      <aside className="analysis-sidebar">
      <section style={{ marginBottom: '16px', padding: '14px', border: '1px solid #94a3b8', borderRadius: '10px', background: '#ffffff', color: '#0f172a' }}>
        <h3 style={{ margin: '0 0 14px', fontSize: '16px' }}>Score Navigator</h3>

        <div style={{ marginBottom: '16px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '8px', color: '#64748b' }}>INSTRUMENTS</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
            <button type="button" onClick={() => setActiveStaff(0)} style={{ padding: '9px 5px', borderRadius: '7px', border: '1px solid #94a3b8', background: activeStaff === 0 ? '#1e293b' : '#f8fafc', color: activeStaff === 0 ? '#ffffff' : '#0f172a', fontWeight: 600 }}>
              Treble
            </button>
            <button type="button" onClick={() => setActiveStaff(1)} style={{ padding: '9px 5px', borderRadius: '7px', border: '1px solid #94a3b8', background: activeStaff === 1 ? '#1e293b' : '#f8fafc', color: activeStaff === 1 ? '#ffffff' : '#0f172a', fontWeight: 600 }}>
              Bass
            </button>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>MEASURES</span>
            <span style={{ fontSize: '12px', color: '#64748b' }}>{scoreMeasures.length} total</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px', maxHeight: '220px', overflowY: 'auto' }}>
            {scoreMeasures.map((_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setRangeStartBar(index)}
                aria-pressed={rangeStartBar === index}
                style={{ padding: '9px 4px', borderRadius: '6px', border: '1px solid #cbd5e1', background: rangeStartBar === index ? '#2563eb' : '#f8fafc', color: rangeStartBar === index ? '#ffffff' : '#0f172a', fontWeight: rangeStartBar === index ? 700 : 500 }}
              >
                {index + 1}
              </button>
            ))}
            {scoreMeasures.length === 0 && <span style={{ gridColumn: '1 / -1', fontSize: '12px', color: '#64748b' }}>No measures available</span>}
          </div>
        </div>
      </section>
      <div style={{ marginBottom: '16px', padding: '12px', border: '1px solid #94a3b8', borderRadius: '10px' }}>
  <h3>Motif Search</h3>
  <p>Enter MIDI pitches separated by commas:</p>

  <input
    value={motifInput}
    onChange={(event) => setMotifInput(event.target.value)}
    placeholder="Example: 60, 62, 64"
    style={{ width: '100%', padding: '10px', margin: '8px 0', boxSizing: 'border-box' }}
  />
<label style={{ display: 'block', margin: '8px 0' }}>
  <input
    type="checkbox"
    checked={findTransposed}
    onChange={(event) => setFindTransposed(event.target.checked)}
  />
  {' '}Find transposed versions
</label>
  <button onClick={handleMotifSearch}>
    Search Score
  </button>

  {motifMessage && <p>{motifMessage}</p>}

  {motifMatches.length > 0 && (
    <ol>
      {motifMatches.map((match, index) => (
        <li key={`${match.partIndex}-${match.eventIds[0]}-${index}`}>
          Measure {match.measureNumber}, staff {match.staffIndex + 1}
        </li>
      ))}
    </ol>
  )}
</div>
      </aside>
      <aside className="analysis-sidebar analysis-sidebar-right">
      <div className="editor-top-layout">
      <div className="rhythm-search-panel" style={{
        marginBottom: '18px',
        padding: '16px',
        border: '1px solid #cbd5e1',
        borderRadius: '12px',
        background: '#f8fafc',
        color: '#0f172a',
        boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
      }}>
        <h3 style={{ margin: '0 0 8px', fontSize: '1.15rem' }}>
          Rhythm Search
        </h3>

        <p style={{ margin: '0 0 12px', color: '#475569' }}>
          Select the note values you want to search for:
        </p>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '8px',
          margin: '12px 0 18px',
        }}>
          {DURATIONS.map((duration) => (
            <button
              key={duration.ticks}
              onClick={() => setRhythmSequence((prev) => [...prev, duration.ticks])}
              style={{
                padding: '10px 4px',
                border: '1px solid #cbd5e1',
                borderRadius: '9px',
                background: '#ffffff',
                color: '#0f172a',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              <span style={{ display: 'block', fontSize: '1.5rem' }}>
                {duration.symbol}
              </span>
              <span style={{ fontSize: '0.8rem' }}>
                {duration.label}
              </span>
            </button>
          ))}
        </div>

        <p style={{ margin: '0 0 8px', color: '#475569', fontSize: '0.9rem' }}>
          Add a rest:
        </p>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '8px',
          margin: '0 0 18px',
        }}>
          {DURATIONS.map((duration) => (
            <button
              key={`rest-${duration.ticks}`}
              onClick={() => setRhythmSequence((prev) => [...prev, -duration.ticks])}
              style={{
                padding: '10px 4px',
                border: '1px solid #cbd5e1',
                borderRadius: '9px',
                background: '#fff7ed',
                color: '#9a3412',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              <span style={{ display: 'block', fontSize: '1.5rem' }}>
                {REST_SYMBOLS[duration.ticks]}
              </span>
              <span style={{ fontSize: '0.8rem' }}>
                {duration.label} rest
              </span>
            </button>
          ))}
        </div>

        <div style={{
          padding: '12px',
          border: '1px solid #cbd5e1',
          borderRadius: '9px',
          background: '#ffffff',
          marginBottom: '12px',
        }}>
          <strong style={{ display: 'block', marginBottom: '10px', fontSize: '0.9rem' }}>
            Selected rhythm
          </strong>

          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '8px',
            minHeight: '48px',
          }}>
            {rhythmSequence.length === 0 ? (
              <span style={{ color: '#64748b', fontSize: '0.9rem' }}>
                No rhythm events selected yet
              </span>
            ) : (
              rhythmSequence.map((ticks, index) => {
                const isRest = ticks < 0;
                const duration = DURATIONS.find((d) => d.ticks === Math.abs(ticks));
                return (
                  <div
                    key={`${ticks}-${index}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: '48px',
                      padding: '5px 9px',
                      border: '1px solid #99aabf',
                      borderRadius: '8px',
                      background: '#eff6ff',
                    }}
                  >
                    <span style={{ fontSize: '1.6rem', lineHeight: 1.3 }}>
                      {isRest ? REST_SYMBOLS[Math.abs(ticks)] : duration?.symbol ?? '?'}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: '#475569' }}>
                      {isRest ? `${duration?.label ?? 'Unknown'} rest` : duration?.label ?? 'Unknown'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
          <button
            onClick={() => setRhythmSequence((prev) => prev.slice(0, -1))}
            disabled={rhythmSequence.length === 0}
            style={{
              padding: '9px 14px',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              background: rhythmSequence.length ? '#e2e8f0' : '#f1f5f9',
              color: '#334155',
              cursor: rhythmSequence.length ? 'pointer' : 'not-allowed',
              fontWeight: 600,
              opacity: rhythmSequence.length ? 1 : 0.55,
            }}
          >
            Undo Last
          </button>

          <button
            onClick={() => setRhythmSequence([])}
            disabled={rhythmSequence.length === 0}
            style={{
              padding: '9px 14px',
              border: '1px solid #fecaca',
              borderRadius: '8px',
              background: '#fee2e2',
              color: '#991b1b',
              cursor: rhythmSequence.length ? 'pointer' : 'not-allowed',
              fontWeight: 600,
              opacity: rhythmSequence.length ? 1 : 0.55,
            }}
          >
            Clear
          </button>
        </div>

        <label style={{
          display: 'flex',
          alignItems: 'center',
          gap: '7px',
          margin: '12px 0',
          fontSize: '0.9rem',
        }}>
          <input
            type="checkbox"
            checked={proportionalRhythm}
            onChange={(event) => setProportionalRhythm(event.target.checked)}
          />
          Find proportional rhythms
        </label>

        <button
          onClick={handleRhythmSearch}
          style={{
            width: '100%',
            padding: '12px',
            border: 'none',
            borderRadius: '9px',
            background: '#0d9488',
            color: '#ffffff',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '0.95rem',
          }}
        >
          Search Rhythm
        </button>

        {rhythmMessage && <p>{rhythmMessage}</p>}

        {rhythmMatches.length > 0 && (
          <ol>
            {rhythmMatches.map((match, index) => (
              <li key={`${match.partIndex}-${match.eventIds[0]}-${index}`}>
                Measure {match.measureNumber}, staff {match.staffIndex + 1}
              </li>
            ))}
          </ol>
        )}
      </div>
      </div>
      </aside>
      <main className="editor-main">
<div className="editor-heading">
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Piano Engraver v0.1</h2>
          <span style={{ fontSize: '0.85rem', color: '#4b5563' }}>
            Beat 1 Harmony: <strong>{formatChordWithInversion(beatOneNotes) || (beatOneNotes.length ? beatOneNotes.join(', ') : 'Empty')}</strong>{beatOneNotes.length >= 2 && (<span style={{ marginLeft: '8px', color: '#475569' }}>Roman: <strong>{getRomanNumeral(beatOneNotes, keySignature)}</strong></span>)}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Ensemble (A12.1.1):</span>
              <select
                value={selectedComboId}
                onChange={(e) => setSelectedComboId(e.target.value)}
              >
                {instrumentCombinations.map((combo) => (
                  <option key={combo.id} value={combo.id}>
                    {combo.label}
                  </option>
                ))}
              </select>
              <span>{activeCombo.instruments.join(' · ')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Active Part (A12.2):</span>
              <select
                value={activePart}
                onChange={(e) => handleSelectEnsemblePart(e.target.value)}
              >
                {activeCombo.instruments.map((inst) => (
                  <option key={inst} value={inst}>
                    {inst}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder={`Part cue (${activePart} M1)`}
                value={currentPartNotes[1] ?? ''}
                onChange={(e) => handlePartMeasureNoteChange(1, e.target.value)}
              />
              <span>Parts: {activeCombo.instruments.length}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Voice Leading (A12.3):</span>
              <select
                value={voiceLeadingMode}
                onChange={(e) => setVoiceLeadingMode(e.target.value)}
              >
                {voiceLeadingPresets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
              <span>{activeVoicePreset.hint}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Transposition (A12.4):</span>
              <select
                value={transpositionMode}
                onChange={(e) => setTranspositionMode(e.target.value)}
              >
                {transpositionPresets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Orchestration role / balance"
                value={orchestrationNote}
                onChange={(e) => setOrchestrationNote(e.target.value)}
              />
              <span>{activeTransposition.note}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Template (A12.5):</span>
              <select
                value={compositionTemplate}
                onChange={(e) => applyCompositionTemplate(e.target.value)}
              >
                {compositionTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.label}
                  </option>
                ))}
              </select>
              <span>{activeTemplate.workflow}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Playback (A13.1):</span>
              <button type="button" onClick={toggleScorePlaybackWithCountIn}>
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <button type="button" onClick={stepPlaybackCursor}>
                Step Beat
              </button>
              <button type="button" onClick={resetScorePlayback}>
                Reset
              </button>
              <label>
                BPM:{' '}
                <input
                  type="number"
                  min={20}
                  max={320}
                  value={tempoBpm}
                  onChange={(e) => setTempoBpm(Number(e.target.value) || 120)}
                  style={{ width: '68px' }}
                />
              </label>
              <span>
                M{playbackMeasure} · Beat {playbackBeat}/{beatsPerMeasure} ({msPerBeat} ms/beat)
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Timing & Audio (A13):</span>
              <label>
                Beat Unit:{' '}
                <select
                  value={safeBeatUnit}
                  onChange={(e) => setActiveBeatUnit(Number(e.target.value) || 4)}
                >
                  <option value={2}>Half (2)</option>
                  <option value={4}>Quarter (4)</option>
                  <option value={8}>Eighth (8)</option>
                </select>
              </label>
              <button type="button" onClick={stepPlaybackWithPulse}>
                Pulse Step
              </button>
              <label>
                <input
                  type="checkbox"
                  checked={audioPulseEnabled}
                  onChange={(e) => setAudioPulseEnabled(e.target.checked)}
                />{' '}
                Web Audio Pulse
              </label>
              <span>
                {effectiveBeatsPerMeasure}/{safeBeatUnit} · {scaledBeatMs} ms/beat
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Bounds (A13):</span>
              <label>
                End Measure:{' '}
                <input
                  type="number"
                  min={1}
                  max={256}
                  value={playbackEndMeasure}
                  onChange={(e) => setPlaybackEndMeasure(Number(e.target.value) || 8)}
                  style={{ width: '64px' }}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={loopPlayback}
                  onChange={(e) => setLoopPlayback(e.target.checked)}
                />{' '}
                {loopPlayback ? 'Loop to M1' : 'Stop at End'}
              </label>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Count-In (A13):</span>
              <label>
                Bars:{' '}
                <select
                  value={safeCountInBars}
                  onChange={(e) => setCountInBars(Number(e.target.value) || 0)}
                >
                  <option value={0}>0 Bars</option>
                  <option value={1}>1 Bar</option>
                  <option value={2}>2 Bars</option>
                </select>
              </label>
              <span>
                {countInBeatsRemaining > 0
                  ? `Counting in (${countInBeatsRemaining} beats left)`
                  : 'Ready / In-score'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Audition (A13):</span>
              <label>
                <input
                  type="checkbox"
                  checked={chordAuditionEnabled}
                  onChange={(e) => setChordAuditionEnabled(e.target.checked)}
                />{' '}
                Chord / Note Preview on Beat
              </label>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Balance (A13):</span>
              <label>
                Treble {Math.round(safeTrebleGain * 100)}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={trebleAuditionPct}
                  onChange={(e) => setTrebleAuditionPct(Number(e.target.value))}
                />
              </label>
              <label>
                Bass {Math.round(safeBassGain * 100)}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={bassAuditionPct}
                  onChange={(e) => setBassAuditionPct(Number(e.target.value))}
                />
              </label>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Position (A13):</span>
              <label>
                Jump to Measure:{' '}
                <input
                  type="number"
                  min={1}
                  max={safeEndMeasure}
                  value={jumpMeasureInput}
                  onChange={(e) => setJumpMeasureInput(Number(e.target.value) || 1)}
                  style={{ width: '64px' }}
                />
              </label>
              <button type="button" onClick={() => jumpToScoreMeasure(jumpMeasureInput)}>
                Go
              </button>
              <button type="button" onClick={resetScorePlayback}>
                Reset to M1:B1
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Beat Seek (A13):</span>
              <button type="button" onClick={stepBackPlaybackWithPulse}>
                Step Back Beat
              </button>
              <label>
                Beat:{' '}
                <input
                  type="number"
                  min={1}
                  max={effectiveBeatsPerMeasure}
                  value={safeSeekBeatInput}
                  onChange={(e) => setSeekBeatInput(Number(e.target.value) || 1)}
                  style={{ width: '56px' }}
                />
              </label>
              <button type="button" onClick={() => seekToScoreBeat(safeSeekBeatInput)}>
                Seek Beat
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Tempo Presets & Tap (A13):</span>
              {[60, 90, 120, 144].map((preset) => (
                <button key={preset} type="button" onClick={() => applyTempoPreset(preset)}>
                  {preset} BPM
                </button>
              ))}
              <button type="button" onClick={handleTapTempo}>
                Tap Tempo
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Groove / Swing (A13):</span>
              <label>
                Swing {safeSwingFeelPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={75}
                  value={safeSwingFeelPct}
                  onChange={(e) => setSwingFeelPct(Number(e.target.value))}
                />
              </label>
              <button type="button" onClick={() => setSwingFeelPct(0)}>
                Straight (0%)
              </button>
              <button type="button" onClick={() => setSwingFeelPct(50)}>
                Eighth Swing (50%)
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Metronome (A13):</span>
              <label>
                Volume {Math.round(safeMetronomeGain * 100)}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(safeMetronomeGain * 100)}
                  onChange={(e) => setMetronomeVolumePct(Number(e.target.value))}
                />
              </label>
              <label>
                Downbeat Accent +{Math.round(safeDownbeatAccentGain * 100)}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(safeDownbeatAccentGain * 100)}
                  onChange={(e) => setDownbeatAccentPct(Number(e.target.value))}
                />
              </label>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Dynamics / Velocity (A13):</span>
              <label>
                Velocity {Math.round(safeVelocityGain * 100)}%:{' '}
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(safeVelocityGain * 100)}
                  onChange={(e) => setPlaybackVelocityPct(Number(e.target.value))}
                />
              </label>
              {[
                { label: 'pp (35%)', value: 35 },
                { label: 'mp (60%)', value: 60 },
                { label: 'mf (80%)', value: 80 },
                { label: 'ff (100%)', value: 100 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setPlaybackVelocityPct(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Sustain / Legato Gate (A13):</span>
              <label>
                Gate {Math.round(safeLegatoGateRatio * 100)}%:{' '}
                <input
                  type="range"
                  min={25}
                  max={135}
                  value={Math.round(safeLegatoGateRatio * 100)}
                  onChange={(e) => setLegatoGatePct(Number(e.target.value))}
                />
              </label>
              {[
                { label: 'Staccato (35%)', value: 35 },
                { label: 'Normal (85%)', value: 85 },
                { label: 'Legato (120%)', value: 120 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setLegatoGatePct(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Voice Mute / Solo (A13):</span>
              <button
                type="button"
                onClick={() => setMuteTrebleVoice((prev) => !prev)}
                aria-pressed={muteTrebleVoice}
              >
                {muteTrebleVoice ? 'Unmute Treble' : 'Mute Treble'}
              </button>
              <button
                type="button"
                onClick={() => setSoloTrebleVoice((prev) => !prev)}
                aria-pressed={soloTrebleVoice}
              >
                {soloTrebleVoice ? 'Unsolo Treble' : 'Solo Treble'}
              </button>
              <button
                type="button"
                onClick={() => setMuteBassVoice((prev) => !prev)}
                aria-pressed={muteBassVoice}
              >
                {muteBassVoice ? 'Unmute Bass' : 'Mute Bass'}
              </button>
              <button
                type="button"
                onClick={() => setSoloBassVoice((prev) => !prev)}
                aria-pressed={soloBassVoice}
              >
                {soloBassVoice ? 'Unsolo Bass' : 'Solo Bass'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMuteTrebleVoice(false);
                  setSoloTrebleVoice(false);
                  setMuteBassVoice(false);
                  setSoloBassVoice(false);
                }}
              >
                Reset Voices
              </button>
              <span>
                Active: {isTrebleAudible ? 'Treble' : 'Treble Off'} / {isBassAudible ? 'Bass' : 'Bass Off'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Transpose / Octave Shift (A13):</span>
              <label>
                Pitch {formattedTransposeLabel} ({transposeOctaves >= 0 ? `+${transposeOctaves}` : transposeOctaves} oct):{' '}
                <input
                  type="range"
                  min={-24}
                  max={24}
                  value={safeTransposeSemitones}
                  onChange={(e) => setTransposeSemitones(Number(e.target.value))}
                />
              </label>
              {[
                { label: '-1 Oct (-12)', delta: -12 },
                { label: '-1 Semi', delta: -1 },
                { label: '0 Reset', delta: 0, absolute: true },
                { label: '+1 Semi', delta: 1 },
                { label: '+1 Oct (+12)', delta: 12 },
              ].map((step) => (
                <button
                  key={step.label}
                  type="button"
                  onClick={() =>
                    setTransposeSemitones((prev) => {
                      const next = step.absolute ? step.delta : prev + step.delta;
                      return Math.max(-24, Math.min(24, Math.round(next)));
                    })
                  }
                >
                  {step.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Stereo Pan / Width (A13):</span>
              <label>
                Pan {safeStereoPanPct > 0 ? `+${safeStereoPanPct}% R` : safeStereoPanPct < 0 ? `${Math.abs(safeStereoPanPct)}% L` : 'Center'}:{' '}
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={safeStereoPanPct}
                  onChange={(e) => setStereoPanPct(Number(e.target.value))}
                />
              </label>
              <label>
                Width {safeStereoWidthPct}% ({safeStereoWidth.toFixed(2)}x):{' '}
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={safeStereoWidthPct}
                  onChange={(e) => setStereoWidthPct(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setStereoPanPct(0);
                  setStereoWidthPct(100);
                }}
              >
                Center / 100%
              </button>
              <button
                type="button"
                onClick={() => {
                  setStereoPanPct(0);
                  setStereoWidthPct(150);
                }}
              >
                Wide Stereo
              </button>
              <button
                type="button"
                onClick={() => {
                  setStereoPanPct(0);
                  setStereoWidthPct(0);
                }}
              >
                Mono Center
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Reverb / Room Ambience (A13):</span>
              <label>
                Wet Mix {safeReverbMixPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={safeReverbMixPct}
                  onChange={(e) => setReverbMixPct(Number(e.target.value))}
                />
              </label>
              <label>
                Room Size {safeRoomSizePct}% ({safeRoomSize.toFixed(2)}x):{' '}
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={safeRoomSizePct}
                  onChange={(e) => setRoomSizePct(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setReverbMixPct(0);
                  setRoomSizePct(15);
                }}
              >
                Dry Studio
              </button>
              <button
                type="button"
                onClick={() => {
                  setReverbMixPct(25);
                  setRoomSizePct(45);
                }}
              >
                Warm Room
              </button>
              <button
                type="button"
                onClick={() => {
                  setReverbMixPct(55);
                  setRoomSizePct(85);
                }}
              >
                Concert Hall
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>EQ / Tone Filter (A13):</span>
              <label>
                Tone {safeToneFilterPct > 0 ? `+${safeToneFilterPct}% Bright` : safeToneFilterPct < 0 ? `${safeToneFilterPct}% Warm` : 'Neutral'}:{' '}
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={safeToneFilterPct}
                  onChange={(e) => setToneFilterPct(Number(e.target.value))}
                />
              </label>
              <label>
                Cutoff {safeFilterCutoffPct}% ({safeFilterCutoff.toFixed(2)}x):{' '}
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={safeFilterCutoffPct}
                  onChange={(e) => setFilterCutoffPct(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setToneFilterPct(-55);
                  setFilterCutoffPct(45);
                }}
              >
                Warm
              </button>
              <button
                type="button"
                onClick={() => {
                  setToneFilterPct(0);
                  setFilterCutoffPct(70);
                }}
              >
                Neutral
              </button>
              <button
                type="button"
                onClick={() => {
                  setToneFilterPct(55);
                  setFilterCutoffPct(95);
                }}
              >
                Bright
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Compressor / Limiter (A13):</span>
              <label>
                Compression {safeCompressorAmountPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={safeCompressorAmountPct}
                  onChange={(e) => setCompressorAmountPct(Number(e.target.value))}
                />
              </label>
              <label>
                Limiter Ceiling {safeLimiterCeilingPct}% ({safeLimiterCeiling.toFixed(2)}x):{' '}
                <input
                  type="range"
                  min={50}
                  max={100}
                  value={safeLimiterCeilingPct}
                  onChange={(e) => setLimiterCeilingPct(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setCompressorAmountPct(0);
                  setLimiterCeilingPct(100);
                }}
              >
                Bypass
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompressorAmountPct(35);
                  setLimiterCeilingPct(90);
                }}
              >
                Gentle Bus
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompressorAmountPct(85);
                  setLimiterCeilingPct(75);
                }}
              >
                Brickwall Limiter
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Master Gain / Output Level (A13):</span>
              <label>
                Output {effectiveMasterGainPct}% ({safeMasterGain.toFixed(2)}x):{' '}
                <input
                  type="range"
                  min={0}
                  max={150}
                  value={safeMasterGainPct}
                  onChange={(e) => {
                    setMasterMute(false);
                    setMasterGainPct(Number(e.target.value));
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setMasterMute((prev) => !prev)}
                aria-pressed={masterMute}
              >
                {masterMute ? 'Unmute Master' : 'Mute Master'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMasterMute(false);
                  setMasterGainPct(100);
                }}
              >
                Unity 100%
              </button>
              <button
                type="button"
                onClick={() => {
                  setMasterMute(false);
                  setMasterGainPct(125);
                }}
              >
                Boost 125%
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Audio Snapshot / Reset (A13):</span>
              <button
                type="button"
                onClick={() => setSavedAudioSnapshot(captureA13AudioSnapshot())}
              >
                Save Snapshot
              </button>
              <button
                type="button"
                disabled={!savedAudioSnapshot}
                onClick={() => {
                  if (savedAudioSnapshot) {
                    applyA13AudioSnapshot(savedAudioSnapshot);
                  }
                }}
              >
                Restore Snapshot
              </button>
              <button
                type="button"
                disabled={!savedAudioSnapshot}
                onClick={() => setSavedAudioSnapshot(null)}
              >
                Clear Snapshot
              </button>
              <button
                type="button"
                onClick={resetAllA13Audio}
              >
                Reset All A13 Audio
              </button>
              <span>
                Snapshot: {savedAudioSnapshot ? `Saved (${savedAudioSnapshot.masterMute ? 'Muted' : `${savedAudioSnapshot.masterGainPct}%`}, ${savedAudioSnapshot.transposeSemitones >= 0 ? `+${savedAudioSnapshot.transposeSemitones}` : savedAudioSnapshot.transposeSemitones} st)` : 'None'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Audio Scene Slots (A13):</span>
              {A13_SCENE_SLOT_NAMES.map((slot) => {
                const slotSnap = a13SceneSlots[slot];
                const isSelected = activeA13Scene === slot;
                return (
                  <span
                    key={slot}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      border: isSelected ? '1px solid currentColor' : '1px solid transparent',
                      padding: '2px 4px',
                    }}
                  >
                    <button
                      type="button"
                      disabled={!slotSnap}
                      onClick={() => recallA13SceneSlot(slot)}
                    >
                      Recall {slot}
                    </button>
                    <button
                      type="button"
                      onClick={() => saveA13SceneSlot(slot)}
                    >
                      Store {slot}
                    </button>
                    <button
                      type="button"
                      disabled={!slotSnap}
                      onClick={() => clearA13SceneSlot(slot)}
                    >
                      Clear
                    </button>
                  </span>
                );
              })}
              <span>
                Active: {activeA13Scene} ({a13SceneSlots[activeA13Scene] ? 'Stored' : 'Empty'})
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Crossfade / Morph (A13):</span>
              <label>
                From:{' '}
                <select
                  value={sceneMorphSource}
                  onChange={(e) => setSceneMorphSource(e.target.value as A13SceneSlotName)}
                >
                  {A13_SCENE_SLOT_NAMES.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                To:{' '}
                <select
                  value={sceneMorphTarget}
                  onChange={(e) => setSceneMorphTarget(e.target.value as A13SceneSlotName)}
                >
                  {A13_SCENE_SLOT_NAMES.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Morph {safeSceneMorphPct}% ({safeSceneMorph.toFixed(2)}):{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={safeSceneMorphPct}
                  onChange={(e) => {
                    const nextPct = Number(e.target.value);
                    setSceneMorphPct(nextPct);
                    applyMorphedScenes(sceneMorphSource, sceneMorphTarget, nextPct / 100);
                  }}
                />
              </label>
              <button
                type="button"
                disabled={!a13SceneSlots[sceneMorphSource] || !a13SceneSlots[sceneMorphTarget]}
                onClick={() => applyMorphedScenes(sceneMorphSource, sceneMorphTarget, safeSceneMorph)}
              >
                Apply Morph
              </button>
              <button
                type="button"
                disabled={!a13SceneSlots[sceneMorphSource] || !a13SceneSlots[sceneMorphTarget]}
                onClick={() => {
                  setSceneMorphPct(50);
                  applyMorphedScenes(sceneMorphSource, sceneMorphTarget, 0.5);
                }}
              >
                50/50 Blend
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide / Auto-Morph (A13):</span>
              <label>
                Glide {safeSceneGlideMs} ms ({(safeSceneGlideMs / 1000).toFixed(2)}s):{' '}
                <input
                  type="range"
                  min={250}
                  max={5000}
                  step={50}
                  value={safeSceneGlideMs}
                  onChange={(e) => setSceneGlideMs(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                disabled={isSceneGliding || !a13SceneSlots[sceneMorphSource] || !a13SceneSlots[sceneMorphTarget]}
                onClick={() => startSceneGlide(100)}
              >
                {isSceneGliding ? 'Gliding...' : 'Glide to Target'}
              </button>
              <button
                type="button"
                disabled={isSceneGliding || !a13SceneSlots[sceneMorphSource] || !a13SceneSlots[sceneMorphTarget]}
                onClick={() => startSceneGlide(0)}
              >
                Glide to Source
              </button>
              <button
                type="button"
                disabled={!isSceneGliding}
                onClick={stopSceneGlide}
              >
                Stop Glide
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Curve / Easing (A13):</span>
              <label>
                Curve:{' '}
                <select
                  value={sceneGlideCurve}
                  onChange={(e) => setSceneGlideCurve(e.target.value as A13GlideCurve)}
                >
                  {A13_GLIDE_CURVES.map((curve) => (
                    <option key={curve} value={curve}>
                      {curve}
                    </option>
                  ))}
                </select>
              </label>
              {A13_GLIDE_CURVES.map((curve) => (
                <button
                  key={curve}
                  type="button"
                  aria-pressed={sceneGlideCurve === curve}
                  onClick={() => setSceneGlideCurve(curve)}
                >
                  {curve}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Loop / Ping-Pong (A13):</span>
              <label>
                Loop Mode:{' '}
                <select
                  value={sceneGlideLoopMode}
                  onChange={(e) => setSceneGlideLoopMode(e.target.value as A13GlideLoopMode)}
                >
                  {A13_GLIDE_LOOP_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </label>
              {A13_GLIDE_LOOP_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={sceneGlideLoopMode === mode}
                  onClick={() => setSceneGlideLoopMode(mode)}
                >
                  {mode}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Beat Sync (A13):</span>
              <button
                type="button"
                aria-pressed={sceneGlideTempoSync}
                onClick={() => setSceneGlideTempoSync((prev) => !prev)}
              >
                {sceneGlideTempoSync ? 'Tempo Sync: ON' : 'Tempo Sync: OFF'}
              </button>
              <label>
                Beats {safeSceneGlideBeats} ({tempoSyncedGlideMs} ms @ {activeTempoBpm} BPM):{' '}
                <input
                  type="range"
                  min={1}
                  max={16}
                  step={1}
                  value={safeSceneGlideBeats}
                  onChange={(e) => setSceneGlideBeats(Number(e.target.value))}
                />
              </label>
              {A13_GLIDE_BEAT_PRESETS.map((beats) => (
                <button
                  key={beats}
                  type="button"
                  aria-pressed={safeSceneGlideBeats === beats}
                  onClick={() => {
                    setSceneGlideBeats(beats);
                    setSceneGlideTempoSync(true);
                  }}
                >
                  {beats} {beats === 1 ? 'Beat' : 'Beats'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setSceneGlideMs(tempoSyncedGlideMs);
                }}
              >
                Sync ms Slider
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Swing / Groove (A13):</span>
              <label>
                Swing {safeSceneGlideSwingPct}% ({safeSceneGlideSwing.toFixed(2)}):{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={safeSceneGlideSwingPct}
                  onChange={(e) => setSceneGlideSwingPct(Number(e.target.value))}
                />
              </label>
              {A13_GLIDE_SWING_PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  aria-pressed={safeSceneGlideSwingPct === pct}
                  onClick={() => setSceneGlideSwingPct(pct)}
                >
                  {pct === 0 ? 'Straight (0%)' : `${pct}%`}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Step Quantize (A13):</span>
              <label>
                Resolution:{' '}
                <select
                  value={safeSceneGlideStepPct}
                  onChange={(e) => setSceneGlideStepPct(Number(e.target.value))}
                >
                  {A13_GLIDE_STEP_PRESETS.map((step) => (
                    <option key={step} value={step}>
                      {step === 0 ? 'Continuous (0%)' : `${step}% Steps`}
                    </option>
                  ))}
                </select>
              </label>
              {A13_GLIDE_STEP_PRESETS.map((step) => (
                <button
                  key={step}
                  type="button"
                  aria-pressed={safeSceneGlideStepPct === step}
                  onClick={() => setSceneGlideStepPct(step)}
                >
                  {step === 0 ? 'Free' : `${step}%`}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Telemetry & Actions (A13):</span>
              <span>
                Cycle #{sceneGlideCycleCount} | Progress {sceneGlideProgressPct}%
              </span>
              <button type="button" onClick={flipSceneGlideDirection}>
                Reverse / Flip Glide
              </button>
              <label>
                Min {safeSceneGlideMinPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={safeSceneGlideMinPct}
                  onChange={(e) => setSceneGlideMinPct(Number(e.target.value))}
                />
              </label>
              <label>
                Max {safeSceneGlideMaxPct}%:{' '}
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={safeSceneGlideMaxPct}
                  onChange={(e) => setSceneGlideMaxPct(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                aria-pressed={sceneGlideAutoArm}
                onClick={() => {
                  const nextArm = !sceneGlideAutoArm;
                  setSceneGlideAutoArm(nextArm);
                  if (nextArm && !isSceneGliding) {
                    startSceneGlide(safeSceneGlideMaxPct);
                  }
                }}
              >
                {sceneGlideAutoArm ? 'Auto-Arm: ON' : 'Auto-Arm: OFF'}
              </button>
              <button type="button" onClick={resetSceneGlide}>
                Reset Glide
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Cycles, Pause, Delay & Preset (A13):</span>
              <button
                type="button"
                disabled={!isSceneGliding}
                aria-pressed={isSceneGlidePaused}
                onClick={toggleSceneGlidePause}
              >
                {isSceneGlidePaused ? 'Resume Glide' : 'Pause Glide'}
              </button>
              <label>
                Max Cycles {safeSceneGlideMaxCycles === 0 ? '∞' : safeSceneGlideMaxCycles}:{' '}
                <input
                  type="range"
                  min={0}
                  max={16}
                  step={1}
                  value={safeSceneGlideMaxCycles}
                  onChange={(e) => setSceneGlideMaxCycles(Number(e.target.value))}
                />
              </label>
              <label>
                Delay {safeSceneGlideDelayMs} ms:{' '}
                <input
                  type="range"
                  min={0}
                  max={2000}
                  step={50}
                  value={safeSceneGlideDelayMs}
                  onChange={(e) => setSceneGlideDelayMs(Number(e.target.value))}
                />
              </label>
              <label>
                Jitter {safeSceneGlideJitterPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={safeSceneGlideJitterPct}
                  onChange={(e) => setSceneGlideJitterPct(Number(e.target.value))}
                />
              </label>
              <button type="button" onClick={saveSceneGlidePreset}>
                Save Glide Preset
              </button>
              <button
                type="button"
                disabled={!sceneGlidePresetRef.current}
                onClick={loadSceneGlidePreset}
              >
                Load Glide Preset ({sceneGlidePresetSummary})
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Rate, Detent, Jump & Log (A13):</span>
              <label>
                Rate {safeSceneGlideSpeedMult.toFixed(2)}x ({scaledSceneGlideMs}ms):{' '}
                <input
                  type="range"
                  min={0.25}
                  max={4}
                  step={0.25}
                  value={safeSceneGlideSpeedMult}
                  onChange={(e) => setSceneGlideSpeedMult(Number(e.target.value))}
                />
              </label>
              {A13_GLIDE_SPEED_PRESETS.map((mult) => (
                <button
                  key={mult}
                  type="button"
                  aria-pressed={safeSceneGlideSpeedMult === mult}
                  onClick={() => setSceneGlideSpeedMult(mult)}
                >
                  {mult}x
                </button>
              ))}
              <label>
                Tick {safeSceneGlideIntervalMs}ms:{' '}
                <select
                  value={safeSceneGlideIntervalMs}
                  onChange={(e) => setSceneGlideIntervalMs(Number(e.target.value))}
                >
                  {A13_GLIDE_INTERVAL_PRESETS.map((ms) => (
                    <option key={ms} value={ms}>
                      {ms}ms
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Detent ±{safeSceneGlideSnapWindowPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={15}
                  step={1}
                  value={safeSceneGlideSnapWindowPct}
                  onChange={(e) => setSceneGlideSnapWindowPct(Number(e.target.value))}
                />
              </label>
              <button type="button" onClick={() => jumpSceneGlideToPct(safeSceneGlideMinPct)}>
                Jump Min ({safeSceneGlideMinPct}%)
              </button>
              <button
                type="button"
                onClick={() =>
                  jumpSceneGlideToPct(Math.round((safeSceneGlideMinPct + safeSceneGlideMaxPct) / 2))
                }
              >
                Jump Mid
              </button>
              <button type="button" onClick={() => jumpSceneGlideToPct(safeSceneGlideMaxPct)}>
                Jump Max ({safeSceneGlideMaxPct}%)
              </button>
              <span>Event: {sceneGlideLastEvent}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Scene Glide Polish & Trim (A13):</span>
              <button type="button" onClick={() => nudgeSceneGlidePct(-1)}>
                Nudge -
              </button>
              <button type="button" onClick={() => nudgeSceneGlidePct(1)}>
                Nudge +
              </button>
              <button type="button" onClick={swapSceneGlideSlots}>
                Swap Source/Target
              </button>
              <label>
                Start Offset {safeSceneGlideStartOffsetPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={safeSceneGlideStartOffsetPct}
                  onChange={(e) => setSceneGlideStartOffsetPct(Number(e.target.value))}
                />
              </label>
              <label>
                Endpoint Hold {safeSceneGlideHoldMs}ms:{' '}
                <input
                  type="range"
                  min={0}
                  max={2000}
                  step={50}
                  value={safeSceneGlideHoldMs}
                  onChange={(e) => setSceneGlideHoldMs(Number(e.target.value))}
                />
              </label>
              <span>Profile: {sceneGlideConfigSummary}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Playback Cue Markers (A13):</span>
              <button type="button" onClick={addPlaybackCueMarker}>
                + Bookmark Measure
              </button>
              {a13CueMeasures.map((cueM) => (
                <button
                  key={cueM}
                  type="button"
                  onClick={() => applyMeasureJump(cueM)}
                >
                  Cue M{cueM}
                </button>
              ))}
              <button
                type="button"
                disabled={a13CueMeasures.length === 0}
                onClick={clearPlaybackCues}
              >
                Clear Cues
              </button>
              <span>Status: {a13CueStatus}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Measure A-B Loop (A13):</span>
              <button
                type="button"
                aria-pressed={a13MeasureLoopEnabled}
                onClick={toggleA13MeasureLoop}
              >
                {a13MeasureLoopEnabled ? 'A-B Loop: ON' : 'A-B Loop: OFF'}
              </button>
              <label>
                Start M:{' '}
                <input
                  type="number"
                  min={1}
                  value={safeA13LoopStart}
                  onChange={(e) => setA13LoopStartMeasure(Math.max(1, Number(e.target.value) || 1))}
                  style={{ width: '64px' }}
                />
              </label>
              <label>
                End M:{' '}
                <input
                  type="number"
                  min={safeA13LoopStart}
                  value={safeA13LoopEnd}
                  onChange={(e) =>
                    setA13LoopEndMeasure(Math.max(safeA13LoopStart, Number(e.target.value) || safeA13LoopStart))
                  }
                  style={{ width: '64px' }}
                />
              </label>
              <button type="button" onClick={setA13LoopStartFromCurrent}>
                Set A (Current)
              </button>
              <button type="button" onClick={setA13LoopEndFromCurrent}>
                Set B (Current)
              </button>
              <span>{a13AbLoopStatus}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Playback Performance & Articulation (A13):</span>
              <label>
                Transpose {safeA13Transpose > 0 ? `+${safeA13Transpose}` : safeA13Transpose} st:{' '}
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={safeA13Transpose}
                  onChange={(e) => {
                    const val = Math.max(-12, Math.min(12, Number(e.target.value) || 0));
                    setA13TransposeSemitones(val);
                    setA13PerfStatus(`Transpose ${val > 0 ? `+${val}` : val} st`);
                  }}
                />
              </label>
              <label>
                Velocity {safeA13VelocityScalePct}%:{' '}
                <input
                  type="range"
                  min={25}
                  max={150}
                  step={5}
                  value={safeA13VelocityScalePct}
                  onChange={(e) => {
                    const val = Math.max(25, Math.min(150, Number(e.target.value) || 100));
                    setA13VelocityScalePct(val);
                    setA13PerfStatus(`Velocity ${val}%`);
                  }}
                />
              </label>
              <label>
                Count-In {safeA13CountInBars} bar(s):{' '}
                <select
                  value={safeA13CountInBars}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(4, Number(e.target.value) || 0));
                    setA13CountInBars(val);
                    setA13PerfStatus(`Count-In ${val} bar(s)`);
                  }}
                >
                  {[0, 1, 2, 3, 4].map((bars) => (
                    <option key={bars} value={bars}>
                      {bars === 0 ? 'Off (0)' : `${bars} Bar${bars > 1 ? 's' : ''}`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Gate {safeA13GateScalePct}%:{' '}
                <input
                  type="range"
                  min={25}
                  max={150}
                  step={5}
                  value={safeA13GateScalePct}
                  onChange={(e) => {
                    const val = Math.max(25, Math.min(150, Number(e.target.value) || 100));
                    setA13GateScalePct(val);
                    setA13PerfStatus(`Gate ${val}%`);
                  }}
                />
              </label>
              <button type="button" onClick={resetA13PerformanceEngine}>
                Reset Engine
              </button>
              <span>{a13PerfStatus}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Metronome, Headroom & Transport Step (A13):</span>
              <label>
                Metronome {safeA13MetronomeGainPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={150}
                  step={5}
                  value={safeA13MetronomeGainPct}
                  onChange={(e) => setA13MetronomeGainPct(Number(e.target.value))}
                />
              </label>
              <button
                type="button"
                aria-pressed={a13DownbeatAccentEnabled}
                onClick={() => setA13DownbeatAccentEnabled((prev) => !prev)}
              >
                {a13DownbeatAccentEnabled ? 'Downbeat Accent: ON' : 'Downbeat Accent: OFF'}
              </button>
              <label>
                Headroom {safeA13HeadroomDb} dB:{' '}
                <input
                  type="range"
                  min={-12}
                  max={0}
                  step={1}
                  value={safeA13HeadroomDb}
                  onChange={(e) => setA13HeadroomDb(Number(e.target.value))}
                />
              </label>
              <button type="button" onClick={() => stepPlaybackMeasureBy(-1)}>
                Prev Measure (-1)
              </button>
              <button type="button" onClick={() => stepPlaybackMeasureBy(1)}>
                Next Measure (+1)
              </button>
              <button type="button" onClick={recordA13LoopCycle}>
                Loop Cycles: {safeA13LoopCycles}
              </button>
              <button type="button" onClick={resetA13LoopCycles}>
                Reset Cycles
              </button>
              <span>{a13EngineSummary}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Tap Tempo, Rate Scale & Voice Focus (A13):</span>
              <button type="button" onClick={handleA13TapTempo}>
                Tap Tempo
              </button>
              <label>
                Tempo Scale {safeA13TempoScalePct}%:{' '}
                <input
                  type="range"
                  min={50}
                  max={150}
                  step={5}
                  value={safeA13TempoScalePct}
                  onChange={(e) => {
                    const nextScale = Math.max(50, Math.min(150, Number(e.target.value) || 100));
                    setA13TempoScalePct(nextScale);
                    setA13TapStatus(`Tempo scale ${nextScale}%`);
                  }}
                />
              </label>
              <label>
                Voice Focus:{' '}
                <select
                  value={a13VoiceFocusMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as A13VoiceFocusMode;
                    setA13VoiceFocusMode(nextMode);
                    setA13TapStatus(`Voice focus: ${nextMode}`);
                  }}
                >
                  <option value="all">All Hands</option>
                  <option value="right-hand">Right Hand</option>
                  <option value="left-hand">Left Hand</option>
                </select>
              </label>
              <button
                type="button"
                aria-pressed={a13LeadInClickEnabled}
                onClick={() => setA13LeadInClickEnabled((prev) => !prev)}
              >
                {a13LeadInClickEnabled ? 'Lead-In Click: ON' : 'Lead-In Click: OFF'}
              </button>
              <span>{a13TapStatus}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Humanize, Pedal, Cue Step & Diagnostics (A13):</span>
              <label>
                Humanize ±{safeA13HumanizeMs}ms:{' '}
                <input
                  type="range"
                  min={0}
                  max={35}
                  step={1}
                  value={safeA13HumanizeMs}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(35, Number(e.target.value) || 0));
                    setA13HumanizeMs(val);
                    setA13DiagnosticsStatus(`Humanize ±${val}ms`);
                  }}
                />
              </label>
              <label>
                Damper Pedal:{' '}
                <select
                  value={a13DamperPedalMode}
                  onChange={(e) => {
                    const mode = e.target.value as A13DamperPedalMode;
                    setA13DamperPedalMode(mode);
                    setA13DiagnosticsStatus(`Damper pedal: ${mode}`);
                  }}
                >
                  <option value="auto">Auto</option>
                  <option value="always-on">Always On</option>
                  <option value="dry">Dry</option>
                </select>
              </label>
              <button
                type="button"
                aria-pressed={a13ReturnToLoopStartOnStop}
                onClick={() => setA13ReturnToLoopStartOnStop((prev) => !prev)}
              >
                {a13ReturnToLoopStartOnStop ? 'Loop Stop -> Start A: ON' : 'Loop Stop -> Start A: OFF'}
              </button>
              <button type="button" onClick={() => jumpToAdjacentCue(-1)}>
                Prev Cue
              </button>
              <button type="button" onClick={() => jumpToAdjacentCue(1)}>
                Next Cue
              </button>
              <span>{a13AudioDiagnostics}</span>
              <span>({a13DiagnosticsStatus})</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Output Bus, Pan, Voices & Loop Count-In (A13):</span>
              <label>
                Master Gain {safeA13MasterGainPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={150}
                  step={5}
                  value={safeA13MasterGainPct}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(150, Number(e.target.value) || 0));
                    setA13MasterGainPct(val);
                    setA13OutputBusStatus(`Master gain ${val}%`);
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
                  value={safeA13StereoPanPct}
                  onChange={(e) => {
                    const val = Math.max(-100, Math.min(100, Number(e.target.value) || 0));
                    setA13StereoPanPct(val);
                    setA13OutputBusStatus(`Pan set to ${val}`);
                  }}
                />
              </label>
              <label>
                Voice Cap:{' '}
                <select
                  value={safeA13MaxVoices}
                  onChange={(e) => {
                    const val = Math.max(16, Math.min(128, Number(e.target.value) || 64));
                    setA13MaxVoices(val);
                    setA13OutputBusStatus(`Max voices: ${val}`);
                  }}
                >
                  {[16, 32, 64, 96, 128].map((cap) => (
                    <option key={cap} value={cap}>
                      {cap} Voices
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                aria-pressed={a13LoopCountInEnabled}
                onClick={() => {
                  setA13LoopCountInEnabled((prev) => {
                    const next = !prev;
                    setA13OutputBusStatus(`Loop count-in ${next ? 'enabled' : 'disabled'}`);
                    return next;
                  });
                }}
              >
                {a13LoopCountInEnabled ? 'Loop Count-In: ON' : 'Loop Count-In: OFF'}
              </button>
              <span>{a13OutputBusReadout}</span>
              <span>({a13OutputBusStatus})</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
              <span>Reverb, Tone, Cycle Limit & Full Engine Reset (A13):</span>
              <label>
                Reverb {safeA13ReverbMixPct}%:{' '}
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={safeA13ReverbMixPct}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    setA13ReverbMixPct(val);
                    setA13DspStatus(`Reverb mix ${val}%`);
                  }}
                />
              </label>
              <label>
                Tone {safeA13ToneCutoffPct}%:{' '}
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={safeA13ToneCutoffPct}
                  onChange={(e) => {
                    const val = Math.max(10, Math.min(100, Number(e.target.value) || 80));
                    setA13ToneCutoffPct(val);
                    setA13DspStatus(`Tone cutoff ${val}%`);
                  }}
                />
              </label>
              <label>
                Cycle Limit:{' '}
                <input
                  type="number"
                  min={0}
                  max={16}
                  value={safeA13TargetLoopCycles}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(16, Number(e.target.value) || 0));
                    setA13TargetLoopCycles(val);
                    setA13DspStatus(val === 0 ? 'Infinite loop cycles' : `Target cycles: ${val}`);
                  }}
                  style={{ width: '64px' }}
                />
              </label>
              <button type="button" onClick={resetAllA13PlaybackEngine}>
                Reset All A13
              </button>
              <span>{a13DspTelemetry}</span>
              <span>({a13DspStatus})</span>
            </div>
          </span>
        </div>

        <div className="editor-actions">
          <button onClick={handleUndo}
            style={{ padding: '10px 16px', background: '#475569', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600 }}
          >
            Undo
          </button>
          <button
            onClick={() => setShowNoteLabels((v) => !v)}
            style={{
              padding: '10px 14px',
              background: showNoteLabels ? '#0d9488' : '#e2e8f0',
              color: showNoteLabels ? '#fff' : '#0f172a',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 600,
            }}
          >
            {showNoteLabels ? 'Labels: ON' : 'Labels: OFF'}
          </button>
          <button
            onClick={handlePlay}
            style={{ padding: '10px 16px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600 }}
          >
            {isPlaying ? 'Playing...' : 'Play'}
          </button>
          <button
            onClick={() => { setStatusMsg(null); handleClear(); }}
            style={{ padding: '10px 14px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600 }}
          >
            Clear
          </button>
        </div>

      <div className="no-print" style={{ marginTop: "8px", padding: "6px 10px", borderRadius: "8px", background: "#f1f5f9", fontSize: "12px", color: "#334155", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
          <span>Bars: <strong>{score?.parts?.[0]?.measures?.length ?? 1}</strong> • Active Bar: <strong>{rangeStartBar + 1}</strong> • Staff: <strong>{activeStaff === 0 ? "Treble" : "Bass"}</strong></span>
          <span>Notes: <strong>{totalScoreNotes}</strong></span> • <span>Meter: <strong>{String(timeSignature ?? "4/4")}</strong></span> • <span>BPM: <strong>{tempoBpm}</strong></span> • <span>Quiz: <strong>{quizScore}/{quizAttempts}</strong></span> • <span>Streak: <strong>{quizStreak}</strong></span> • <span>Articulation: <strong>{activeArticulation}</strong> • Tie: <strong>{tieNextNote ? "ON" : "OFF"}</strong></span> • <span>{autosaveError ? <strong style={{ color: "#dc2626" }}>Autosave failed</strong> : lastAutosaveAt ? <>Autosaved: <strong>{lastAutosaveAt}</strong></> : "Autosave ready"}</span>
        </div>
        {statusMsg && <div style={{ color: "#b45309", marginBottom: 8, fontSize: "0.85rem" }}>{statusMsg}</div>}
      <div className="no-print piano-keyboard-dock" style={{ marginBottom: '12px', padding: '10px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
              Piano Keyboard ({pianoKeys[0]?.pitch}–{pianoKeys[pianoKeys.length - 1]?.pitch}) • Auto-saved
            </span>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setKeyboardOctaveOffset((o) => Math.max(-2, o - 1))}
                style={{ padding: '4px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid #94a3b8', background: '#ffffff', color: '#0f172a', fontWeight: 600 }}
              >
                Oct -
              </button>
              <button
                type="button"
                onClick={() => setKeyboardOctaveOffset((o) => Math.min(2, o + 1))}
                style={{ padding: '4px 8px', fontSize: '12px', borderRadius: '6px', border: '1px solid #94a3b8', background: '#ffffff', color: '#0f172a', fontWeight: 600 }}
              >
                Oct +
              </button>
              <button
              type="button"
              onClick={() => setKeyboardInsertMode((m) => !m)}
              style={{
                padding: '4px 10px',
                fontSize: '12px',
                borderRadius: '6px',
                border: '1px solid #94a3b8',
                background: keyboardInsertMode ? '#0f172a' : '#ffffff',
                color: keyboardInsertMode ? '#ffffff' : '#0f172a',
                fontWeight: 600,
              }}
            >
              {keyboardInsertMode ? 'Mode: Insert + Play' : 'Mode: Audition Only'}
            </button>
            </div>
          </div>
          <div style={{ display: 'flex', overflowX: 'auto', paddingBottom: '4px', gap: '2px' }}>
            {pianoKeys.map((k) => (
              <button
                key={k.pitch}
                type="button"
                onClick={() => handlePianoKeyPress(k.pitch)}
                style={{
                  minWidth: k.isSharp ? '28px' : '38px',
                  height: k.isSharp ? '68px' : '104px',
                  background: activeKeyPitch === k.pitch
                    ? '#0d9488'
                    : k.isSharp
                      ? '#1e293b'
                      : '#ffffff',
                  color: activeKeyPitch === k.pitch || k.isSharp ? '#ffffff' : '#0f172a',
                  border: '1px solid #475569',
                  borderRadius: '0 0 6px 6px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  paddingBottom: '6px',
                  fontSize: '10px',
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {k.pitch}
              </button>
            ))}
          </div>
        </div>
        {typeof quizMode !== "undefined" && quizMode && (
          <div className="no-print" style={{ marginBottom: '12px', padding: '12px', background: '#f0f9ff', border: '1px solid #7dd3fc', borderRadius: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '14px', color: '#0c4a6e' }}>Sight-Reading & Chord Quiz</strong>
                <select
                  value={quizType}
                  onChange={(e) => {
                    const nextType = e.target.value as 'sight-reading' | 'chord' | 'interval' | 'key-sig';
                    setQuizType(nextType);
                    generateNextQuizPrompt(nextType);
                  }}
                  style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #38bdf8', background: '#fff' }}
                >
                  <option value="sight-reading">Sight-Reading (Single Note)</option>
                  <option value="chord">Chord Identification</option><option value="interval">Interval Recognition</option><option value="key-sig">Key Signature Drill</option>
                </select>
                <button
                  type="button"
                  onClick={() => void playQuizAudio(quizPitches, quizType === 'chord')}
                  style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#0284c7', color: '#fff', fontWeight: 600 }}
                >
                  Play Prompt
                </button>
                <button
                  type="button"
                  onClick={() => generateNextQuizPrompt(quizType)}
                  style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #0284c7', background: '#fff', color: '#0284c7', fontWeight: 600 }}
                >
                  Skip
                </button>
              </div>
              <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                Score: {quizScore} • Streak: {quizStreak}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
              {quizOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleAnswerQuiz(opt)}
                  style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #0284c7', background: '#ffffff', color: '#0c4a6e', fontWeight: 700 }}
                >
                  {opt}
                </button>
              ))}
            </div>
            {quizFeedback && (
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#0c4a6e' }}>{quizFeedback}</div>
            )}
          </div>
        )}
        <div className="no-print" style={{ display: 'flex', gap: '10px', marginBottom: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => void handlePlayScore()}
            style={{
              padding: '8px 14px',
              background: isPlayingScore ? '#991b1b' : '#15803d',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 700,
            }}
          >
            {isPlayingScore ? 'Stop Score' : 'Play Score'}
          </button>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
            Tempo: {tempoBpm} BPM
            <input
              type="range"
              min={40}
              max={200}
              value={tempoBpm}
              onChange={(e) => updateTempoBpm(Number(e.target.value))}
            />
          </label>
        </div>
      <section className="editor-tools">
      <div className="editor-ribbon-heading">
        <strong>Editing Ribbon</strong>
        <span>Measures · Notes · Chords · Templates · Advanced</span>
      </div>
                <div className="ribbon-tabs" style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', borderBottom: '2px solid #cbd5e1', paddingBottom: '7px', marginBottom: '10px' }}>
          {(['Home', 'Note Input', 'Notations', 'Measures', 'Chords', 'View', 'Advanced'] as const).map((tab) => (
            <button key={tab} type="button" onClick={() => setActiveRibbonTab(tab)}
              aria-pressed={activeRibbonTab === tab}
              style={{ padding: '9px 14px', border: '1px solid #cbd5e1', borderBottom: activeRibbonTab === tab ? '3px solid #2563eb' : '1px solid #cbd5e1', borderRadius: '7px 7px 0 0', background: activeRibbonTab === tab ? '#eaf2ff' : '#f8fafc', color: activeRibbonTab === tab ? '#1d4ed8' : '#334155', fontWeight: 700, cursor: 'pointer' }}>
              {tab}
            </button>
          ))}
        </div>
        <div className="ribbon-panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', padding: '12px', marginBottom: '10px', minHeight: '58px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
          {activeRibbonTab === 'Home' && <>
            <button onClick={handleLoadScaleTemplate}>C Scale Template</button>
            <button onClick={handleLoadAlbertiTemplate}>Alberti Template</button>
            <button onClick={handleLoadCadenceTemplate}>I–IV–V–I Cadence</button>
            <button onClick={() => handleTransposeSemitones(-1)}>−1 Semitone</button>
            <button onClick={() => handleTransposeSemitones(1)}>+1 Semitone</button>
            <button onClick={() => handleTransposeBarInterval(-7, "down a 5th")}>Bar −5th</button>
            <button onClick={() => handleTransposeBarInterval(7, "up a 5th")}>Bar +5th</button>
            <button onClick={handleCopyBar}>Copy Bar</button>
            <button onClick={handleCutBar}>Cut Bar</button>
            <button onClick={handlePasteBar}>Paste Bar</button>
            {[1, 2, 3].map((slot) => <button key={slot} onClick={() => handleSaveSlot(slot)}>Save S{slot}</button>)}
            {[1, 2, 3].map((slot) => <button key={slot} onClick={() => handleLoadSlot(slot)}>Load S{slot}</button>)}
          </>}
          {activeRibbonTab === 'Note Input' && <>
            {DURATIONS.map((d) => <button key={d.ticks} onClick={() => { setChordStackMode(false); setSelectedDuration(d.ticks); }}
              style={{ fontWeight: selectedDuration === d.ticks ? 800 : 500, background: selectedDuration === d.ticks ? '#dbeafe' : '#fff' }}>{d.label}</button>)}
            <button onClick={handleAddRest}>＋ Add Rest</button>
            <button onClick={() => handleShiftLastNoteSemitone(-1)}>Last Note −1st</button>
            <button onClick={() => handleShiftLastNoteSemitone(1)}>Last Note +1st</button>
            <button onClick={() => handleShiftLastNoteOctave(-1)}>Last Note −8va</button>
            <button onClick={() => handleShiftLastNoteOctave(1)}>Last Note +8va</button>
            <button onClick={() => handleSetLastEventDuration(480)}>Last: Eighth</button>
            <button onClick={() => handleSetLastEventDuration(960)}>Last: Quarter</button>
            <button onClick={() => handleSetLastEventDuration(1920)}>Last: Half</button>
            <button onClick={() => handleSetLastEventDuration(3840)}>Last: Whole</button>
            <button onClick={() => handleScaleLastDuration(0.5)}>Halve Last Duration</button>
            <button onClick={() => handleScaleLastDuration(2)}>Double Last Duration</button>
            <button onClick={handleDuplicateLastEvent}>Duplicate Last Note</button>
            <button onClick={handlePopLastEvent}>Remove Last Note</button>
          </>}
          {activeRibbonTab === 'Notations' && <>
            {(['pp', 'p', 'mp', 'mf', 'f', 'ff'] as const).map((dyn) => {
              const active = (measureMarkings[rangeStartBar]?.dynamic ?? selectedDynamic) === dyn;
              return (
                <button
                  key={dyn}
                  type="button"
                  onClick={() => applyMeasureDynamic(dyn)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {dyn}
                </button>
              );
            })}
            <button
              type="button"
              onClick={toggleMeasurePedal}
              style={measureMarkings[rangeStartBar]?.pedal ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
            >
              Pedal
            </button>
            {(['una corda', 'tre corde', 'sostenuto', '8va', '8vb'] as const).map((pm) => {
              const active = measureMarkings[rangeStartBar]?.pianoMarking === pm;
              return (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setMeasurePianoMarking(active ? undefined : pm)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {pm}
                </button>
              );
            })}
            {(['start', 'end'] as const).map((rep) => {
              const active = measureMarkings[rangeStartBar]?.repeat === rep;
              return (
                <button
                  key={`rep-${rep}`}
                  type="button"
                  onClick={() => setMeasureRepeat(active ? undefined : rep)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {rep === 'start' ? 'Repeat |:' : 'Repeat :|'}
                </button>
              );
            })}
            {(['1.', '2.'] as const).map((endNum) => {
              const active = measureMarkings[rangeStartBar]?.ending === endNum;
              return (
                <button
                  key={`end-${endNum}`}
                  type="button"
                  onClick={() => setMeasureEnding(active ? undefined : endNum)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {`Ending ${endNum}`}
                </button>
              );
            })}
            {(['D.C.', 'D.S.', 'Coda', 'Fine'] as const).map((nav) => {
              const active = measureMarkings[rangeStartBar]?.navigation === nav;
              return (
                <button
                  key={`nav-${nav}`}
                  type="button"
                  onClick={() => setMeasureNavigation(active ? undefined : nav)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {nav}
                </button>
              );
            })}
            <button type="button" onClick={() => adjustMeasurePlacementOffset(-6)}>
              Lane Up (-6px)
            </button>
            <button type="button" onClick={() => adjustMeasurePlacementOffset(6)}>
              Lane Down (+6px)
            </button>
            <button
              type="button"
              onClick={() => adjustMeasurePlacementOffset(0)}
              style={(measureMarkings[rangeStartBar]?.placementOffset ?? 0) !== 0 ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
            >
              {`Reset Lane (${measureMarkings[rangeStartBar]?.placementOffset ?? 0}px)`}
            </button>
            {(['dolce', 'espressivo', 'cantabile', 'leggiero'] as const).map((expr) => {
              const active = measureMarkings[rangeStartBar]?.expression === expr;
              return (
                <button
                  key={expr}
                  type="button"
                  onClick={() => setMeasureExpression(active ? undefined : expr)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {expr}
                </button>
              );
            })}
            {(['none', 'staccato', 'accent', 'tenuto'] as const).map((art) =>
              <button key={art} onClick={() => toggleLastEventModifier('articulation', art)}>
                {art === 'none' ? 'Plain' : art}
              </button>)}
            <button onClick={() => toggleLastEventModifier('tie')}>Tie</button>
            <button type="button" onClick={() => toggleLastEventModifier('slur')}>Slur</button>
            <button type="button" onClick={() => toggleLastEventModifier('beam')}>Beam</button>
            {(['trill', 'mordent', 'turn', 'tremolo'] as const).map((orn) => (
              <button key={orn} type="button" onClick={() => toggleLastEventOrnament(orn)}>
                {orn}
              </button>
            ))}
            <button onClick={() => handleCycleLastNoteAccidental(-1)}>♭ Lower</button>
            <button onClick={() => handleCycleLastNoteAccidental(1)}>♯ Raise</button>
            <button
              type="button"
              onClick={() =>
                setActiveArticulation((prev) =>
                  prev === 'none'
                    ? 'staccato'
                    : prev === 'staccato'
                    ? 'accent'
                    : prev === 'accent'
                    ? 'tenuto'
                    : 'none'
                )
              }
              style={{
                background: activeArticulation !== 'none' ? '#ede9fe' : '#fff',
                fontWeight: 600,
              }}
            >
              {`Artic: ${activeArticulation}`}
            </button>
            <button
              type="button"
              onClick={() => setTieNextNote((t) => !t)}
              style={{
                background: tieNextNote ? '#dcfce7' : '#fff',
                fontWeight: 600,
              }}
            >
              {tieNextNote ? 'Tie: ON' : 'Tie: OFF'}
            </button>
            <button onClick={handleCycleBarDynamic}>Cycle Dynamic</button>
            <span
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                background: '#eef2ff',
                border: '1px solid #c7d2fe',
                color: '#1e1b4b',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              {`New notes: Artic = ${activeArticulation} · Tie = ${tieNextNote ? 'ON' : 'OFF'}`}
            </span>
          </>}
          {activeRibbonTab === 'Measures' && <>
            {(['treble', 'bass', 'alto', 'tenor', 'treble-8va', 'bass-8vb'] as const).map((clef) => {
              const currentClef =
                score?.parts?.[0]?.staves?.find((s: any) => s.index === activeStaff)?.clef ??
                (activeStaff === 0 ? 'treble' : 'bass');
              const active = currentClef === clef;
              return (
                <button
                  key={clef}
                  type="button"
                  onClick={() => setActiveStaffClef(clef)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {`Clef: ${clef}`}
                </button>
              );
            })}
            <button type="button" onClick={addStaff}>
              + Add Staff
            </button>
            <button type="button" onClick={removeActiveStaff}>
              - Remove Staff
            </button>
            {INSTRUMENT_DEFINITIONS.map((inst) => {
              const active = (score?.parts?.[0]?.instrument ?? 'grand-piano') === inst.id;
              return (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => setPartInstrument(inst.id)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {`${inst.label} (${inst.rangeLabel})`}
                </button>
              );
            })}
            <button
              type="button"
              onClick={applyGrandStaffSetup}
              style={
                score?.parts?.[0]?.grandStaff && (score?.parts?.[0]?.staves?.length ?? 0) >= 2
                  ? { fontWeight: 700, outline: '2px solid #2563eb' }
                  : undefined
              }
            >
              Grand Staff (Treble + Bass)
            </button>
            <input
              type="text"
              aria-label="Active staff name"
              placeholder={`Staff ${activeStaff + 1} name`}
              value={
                score?.parts?.[0]?.staves?.find((s: any) => s.index === activeStaff)?.name ??
                score?.parts?.[0]?.staves?.[activeStaff]?.name ??
                ''
              }
              onChange={(e) => setActiveStaffName(e.target.value)}
              style={{ width: '130px', padding: '4px 6px' }}
            />
            <input
              type="text"
              aria-label="Staff group name"
              placeholder="Group label"
              value={score?.parts?.[0]?.groupName ?? ''}
              onChange={(e) => setStaffGroupLabel(e.target.value)}
              style={{ width: '120px', padding: '4px 6px' }}
            />
            {(['brace', 'bracket', 'line', 'none'] as const).map((br) => {
              const currentBracket =
                score?.parts?.[0]?.staves?.find((s: any) => s.index === activeStaff)?.bracket ??
                score?.parts?.[0]?.staves?.[activeStaff]?.bracket ??
                'brace';
              const active = currentBracket === br;
              return (
                <button
                  key={`br-${br}`}
                  type="button"
                  onClick={() => setStaffBracketStyle(br)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {`Bracket: ${br}`}
                </button>
              );
            })}
            {TRANSPOSING_PROFILES.map((tp) => {
              const active = (score?.parts?.[0]?.transpositionId ?? 'concert') === tp.id;
              return (
                <button
                  key={`tp-${tp.id}`}
                  type="button"
                  onClick={() => setPartTransposition(tp.id)}
                  style={active ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {tp.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() =>
                applyInstrumentChangeAtBar(score?.parts?.[0]?.instrument ?? 'grand-piano')
              }
            >
              {`Change Instrument @ Bar ${rangeStartBar + 1}`}
            </button>
            <button type="button" onClick={appendMeasure}>
              + Add Measure
            </button>
            <button type="button" onClick={insertMeasureBeforeActive}>
              + Insert Measure
            </button>
            <button type="button" onClick={deleteActiveMeasure}>
              - Delete Measure
            </button>
            {TIME_SIGNATURE_PRESETS.map((ts) => {
              const curMeasure = score?.parts?.[0]?.measures?.[rangeStartBar];
              const isActive =
                curMeasure?.timeSignature?.beats === ts.beats &&
                curMeasure?.timeSignature?.beatType === ts.beatType;
              return (
                <button
                  key={`ts-${ts.id}`}
                  type="button"
                  onClick={() => applyTimeSignaturePreset(ts.id)}
                  style={isActive ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {`Time ${ts.label}`}
                </button>
              );
            })}
            {(['2+2', '3+1', '3+3', '2+2+2', '3+2', '2+3'] as const).map((grp) => {
              const curGrouping = score?.parts?.[0]?.measures?.[rangeStartBar]?.beatGrouping ?? '2+2';
              return (
                <button
                  key={`grp-${grp}`}
                  type="button"
                  onClick={() => setMeasureBeatGrouping(grp)}
                  style={curGrouping === grp ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {`Group ${grp}`}
                </button>
              );
            })}
            <button type="button" onClick={validateMeasureRhythm}>
              Validate Rhythm
            </button>
            {TUPLET_PRESETS.map((tp) => (
              <button
                key={`tup-${tp.id}`}
                type="button"
                onClick={() => applyTupletToActiveMeasure(tp.id)}
              >
                {`+ ${tp.label}`}
              </button>
            ))}
            {PICKUP_PRESETS.map((pk) => {
              const curMeasure = score?.parts?.[0]?.measures?.[rangeStartBar];
              const isActive =
                Boolean(curMeasure?.isPickup) &&
                curMeasure?.pickupBeats === pk.beats &&
                curMeasure?.pickupBeatType === pk.beatType;
              return (
                <button
                  key={`pk-${pk.id}`}
                  type="button"
                  onClick={() => applyPickupMeasure(pk.id)}
                  style={isActive ? { fontWeight: 700, outline: '2px solid #2563eb' } : undefined}
                >
                  {pk.label}
                </button>
              );
            })}
            <button onClick={handlePrevBar}>◀ Previous Bar</button>
            <button onClick={handleNextBar}>Next Bar ▶</button>
            <button onClick={handleInsertMeasureAfter}>＋ Insert Bar</button>
            <button onClick={handleDuplicateBar}>Duplicate Bar</button>
            <button onClick={handleMoveBar.bind(null, -1)}>Move Bar ◀</button>
            <button onClick={handleMoveBar.bind(null, 1)}>Move Bar ▶</button>
            <button type="button" onClick={handleClearCurrentBar}>Clear Bar</button>
            <button onClick={handleDeleteMeasure}>Delete Bar</button>
            <button onClick={handleSwapBarStaves}>Swap Staves</button>
            <button onClick={() => setAutoAdvanceBar(v => !v)}>Auto Advance: {autoAdvanceBar ? 'ON' : 'OFF'}</button>
          </>}
          {activeRibbonTab === 'Chords' && <>
            <button onClick={() => handleInsertChordPreset('maj')}>＋ Major</button>
            <button onClick={() => handleInsertChordPreset('min')}>＋ Minor</button>
            <button onClick={() => handleInsertChordPreset('dom7')}>＋ Dominant 7</button>
            <button onClick={() => handleInsertChordPreset('maj7')}>＋ Maj7</button>
            <button onClick={() => handleInsertChordPreset('m7')}>＋ m7</button>
            <button onClick={() => handleInsertChordPreset('dim7')}>＋ dim7</button>
            <button onClick={() => handleInsertChordPreset('sus4')}>＋ sus4</button>
            <button onClick={() => handleInsertChordPreset('add9')}>＋ add9</button>
            <label>Root note
              <select value={rootNote} onChange={e => setRootNote(e.target.value)}>
                {['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb', 'F#'].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button onClick={() => handleInsertScaleOrArp('scale')}>＋ Insert Scale</button>
            <button onClick={() => handleInsertScaleOrArp('arp')}>＋ Insert Arpeggio</button>
            <button onClick={() => setChordStackMode(v => !v)}>{chordStackMode ? 'Chord Stacking ON' : 'Stack Chord'}</button>
          </>}
          {activeRibbonTab === 'View' && <>
            <button onClick={() => setPrintPreviewMode(v => !v)}>{printPreviewMode ? 'Exit Sheet View' : 'Sheet View'}</button>
            <button onClick={() => setShowNoteLabels(v => !v)}>{showNoteLabels ? 'Hide Note Labels' : 'Show Note Labels'}</button>
            <button onClick={() => setActiveStaff(0)}>Treble Staff</button>
            <button onClick={() => setActiveStaff(1)}>Bass Staff</button>
            <button onClick={() => setCompactToolbar(v => !v)}>{compactToolbar ? 'Full Bar' : 'Compact Bar'}</button>
          </>}
          {activeRibbonTab === 'Advanced' && <span style={{ color: '#475569', fontSize: '13px' }}>All original editing controls are available below.</span>}
        </div>
        {activeRibbonTab === 'Advanced' && (
<div className="no-print" style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap', alignItems: 'center', padding: '8px 10px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>Bar {rangeStartBar + 1} Expression:</span>
          {(['pp', 'p', 'mp', 'mf', 'f', 'ff'] as const).map((dyn) => (
            <button
              key={dyn}
              type="button"
              onClick={() => applyMeasureDynamic(dyn)}
              style={{
                padding: '3px 8px',
                borderRadius: '6px',
                border: '1px solid #94a3b8',
                background: (measureMarkings[rangeStartBar]?.dynamic ?? selectedDynamic) === dyn ? '#0f172a' : '#ffffff',
                color: (measureMarkings[rangeStartBar]?.dynamic ?? selectedDynamic) === dyn ? '#ffffff' : '#0f172a',
                fontStyle: 'italic',
                fontWeight: 700,
                fontSize: '12px',
              }}
            >
              {dyn}
            </button>
          ))}
          <button
            type="button"
            onClick={toggleMeasurePedal}
            style={{
              padding: '3px 10px',
              borderRadius: '6px',
              border: '1px solid #94a3b8',
              background: measureMarkings[rangeStartBar]?.pedal ? '#0d9488' : '#ffffff',
              color: measureMarkings[rangeStartBar]?.pedal ? '#ffffff' : '#0f172a',
              fontWeight: 700,
              fontSize: '12px',
            }}
          >
            {measureMarkings[rangeStartBar]?.pedal ? 'Ped. ON *' : 'Ped.'}
          </button>
          {(["none", "staccato", "accent", "tenuto"] as const).map((art) => (
            <button
              key={art}
              type="button"
              onClick={() => toggleLastEventModifier("articulation", art)}
              style={{
                padding: "3px 8px",
                borderRadius: "6px",
                border: "1px solid #94a3b8",
                background: activeArticulation === art ? "#1e3a8a" : "#ffffff",
                color: activeArticulation === art ? "#ffffff" : "#0f172a",
                fontWeight: 700,
                fontSize: "12px",
              }}
            >
              {art === "none" ? "Plain" : art === "staccato" ? "• Stacc" : art === "accent" ? "> Accent" : "— Tenuto"}
            </button>
          ))}
          <button
            type="button"
            onClick={() => toggleLastEventModifier("tie")}
            style={{
              padding: "3px 8px",
              borderRadius: "6px",
              border: "1px solid #94a3b8",
              background: tieNextNote ? "#0f766e" : "#ffffff",
              color: tieNextNote ? "#ffffff" : "#0f172a",
              fontWeight: 700,
              fontSize: "12px",
            }}
          >
            Tie ⁀
          </button>
          <button type="button" onClick={handlePrevBar} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>◀ Bar</button>
          <button type="button" onClick={handleNextBar} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Bar ▶</button>
          <button
            type="button"
            onClick={() => handleTransposeSemitones(-1)}
            style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}
          >
            -1 Semi
          </button>
          <button
            type="button"
            onClick={() => handleTransposeSemitones(1)}
            style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}
          >
            +1 Semi
          </button>
          <button
            type="button"
            onClick={handleLoadScaleTemplate}
            style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#eff6ff", color: "#1d4ed8", fontWeight: 700, fontSize: "12px" }}
          >
            C Scale Template
          </button>
          <button type="button" onClick={handleCopyBar} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Copy Bar</button>
          <button type="button" onClick={handlePasteBar} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Paste Bar</button>
          <button type="button" onClick={() => handleShiftLastNoteOctave(-1)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Note -8va</button>
          <button type="button" onClick={() => handleShiftLastNoteOctave(1)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Note +8va</button>
          <button type="button" onClick={handleLoadAlbertiTemplate} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#eff6ff", color: "#1d4ed8", fontWeight: 700, fontSize: "12px" }}>Alberti Template</button>
          <button type="button" onClick={handleLoadCadenceTemplate} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#eff6ff", color: "#1d4ed8", fontWeight: 700, fontSize: "12px" }}>I–IV–V–I Cadence</button>
          <button type="button" onClick={() => handleSetLastEventDuration(960)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>♩ Last</button>
          <button type="button" onClick={() => handleSetLastEventDuration(1920)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>𝅗𝅥 Last</button>
          <button type="button" onClick={() => handleSetLastEventDuration(3840)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>𝅝 Last</button>
          {[1, 2, 3].map((sl) => (
            <button key={sl} type="button" onClick={() => handleSaveSlot(sl)} onContextMenu={(e) => { e.preventDefault(); handleLoadSlot(sl); }} title="Click: Save Slot | Right-click: Load Slot" style={{ padding: "3px 7px", borderRadius: "6px", border: "1px solid #94a3b8", background: activeSlot === sl ? "#0f172a" : "#fff", color: activeSlot === sl ? "#fff" : "#0f172a", fontWeight: 700, fontSize: "11px" }}>S{sl} Save</button>
          ))}
          {[1, 2, 3].map((sl) => (
            <button key={"l"+sl} type="button" onClick={() => handleLoadSlot(sl)} style={{ padding: "3px 7px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#f8fafc", color: "#0f172a", fontWeight: 700, fontSize: "11px" }}>S{sl} Load</button>
          ))}
          <button type="button" onClick={handleDuplicateBar} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Dup Bar</button>
          <select value={rootNote} onChange={(e) => setRootNote(e.target.value)} aria-label="Scale Root" style={{ padding: "3px 6px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>
            {["C", "D", "E", "F", "G", "A", "B", "Bb", "Eb", "F#"].map((rn) => <option key={rn} value={rn}>{rn}</option>)}
          </select>
          <button type="button" onClick={() => handleInsertScaleOrArp("scale")} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#eff6ff", color: "#1d4ed8", fontWeight: 700, fontSize: "12px" }}>+ Scale</button>
          <button type="button" onClick={() => handleInsertScaleOrArp("arp")} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#eff6ff", color: "#1d4ed8", fontWeight: 700, fontSize: "12px" }}>+ Arp</button>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", fontWeight: 700, color: "#334155" }}>
            Bars
            <input type="number" min={1} max={Math.max(1, score?.parts?.[0]?.measures?.length ?? 1)} value={rangeStartBar + 1} onChange={(e) => { const n = Math.max(1, Math.min(score?.parts?.[0]?.measures?.length ?? 1, Number(e.target.value) || 1)); setActiveMeasure(n - 1); setRangeStartBar(n - 1); }} style={{ width: "44px", padding: "2px 4px", borderRadius: "4px", border: "1px solid #94a3b8", fontSize: "11px" }} />
            –
            <input type="number" min={1} max={Math.max(1, score?.parts?.[0]?.measures?.length ?? 1)} value={Math.min(Math.max(1, score?.parts?.[0]?.measures?.length ?? 1), rangeEndBar)} onChange={(e) => setRangeEndBar(Math.max(1, Number(e.target.value) || 1))} style={{ width: "44px", padding: "2px 4px", borderRadius: "4px", border: "1px solid #94a3b8", fontSize: "11px" }} />
          </label>
          <button type="button" onClick={() => setCompactToolbar((c) => !c)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: compactToolbar ? "#0f172a" : "#fff", color: compactToolbar ? "#fff" : "#0f172a", fontWeight: 700, fontSize: "11px" }}>
            {compactToolbar ? "Full Bar" : "Compact Bar"}
          </button>
          <button type="button" onClick={handleSwapBarStaves} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Swap Staves</button>
          <button type="button" onClick={() => handleScaleTempo(0.5)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>÷2 BPM</button>
          <button type="button" onClick={() => handleScaleTempo(2)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>×2 BPM</button>
          <button type="button" onClick={handleClearEntireScore} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #fca5a5", background: "#fef2f2", color: "#991b1b", fontWeight: 700, fontSize: "12px" }}>Clear All</button>
          <button type="button" onClick={handleCycleKeySig} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Key: {String(keySignature ?? "C")}</button>
          <button type="button" onClick={handleCycleTimeSig} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Meter: {String(timeSignature ?? "4/4")}</button>
          <button type="button" onClick={() => setAutoAdvanceBar((v) => !v)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: autoAdvanceBar ? "#0f766e" : "#fff", color: autoAdvanceBar ? "#fff" : "#0f172a", fontWeight: 700, fontSize: "12px" }}>Auto-Bar: {autoAdvanceBar ? "ON" : "OFF"}</button>
          <button type="button" onClick={() => handleInsertChordPreset("maj")} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#f0fdf4", color: "#166534", fontWeight: 700, fontSize: "12px" }}>+ Maj</button>
          <button type="button" onClick={() => handleInsertChordPreset("min")} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#f0fdf4", color: "#166534", fontWeight: 700, fontSize: "12px" }}>+ Min</button>
          <button type="button" onClick={() => handleInsertChordPreset("dom7")} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#f0fdf4", color: "#166534", fontWeight: 700, fontSize: "12px" }}>+ Dom7</button>
          <button type="button" onClick={handlePopLastEvent} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Pop Last</button>
          <button type="button" onClick={() => setPrintPreviewMode((p) => !p)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: printPreviewMode ? "#1e293b" : "#fff", color: printPreviewMode ? "#fff" : "#0f172a", fontWeight: 700, fontSize: "12px" }}>
            {printPreviewMode ? "Exit Sheet View" : "Sheet View"}
          </button>
          <button type="button" onClick={() => handleMoveBar(-1)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Move ◀</button>
          <button type="button" onClick={() => handleMoveBar(1)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Move ▶</button>
          <button type="button" onClick={handleCycleBarDynamic} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Dyn: {measureMarkings?.[rangeStartBar]?.dynamic ?? "mf"}</button>
          <button type="button" onClick={handleResetQuizStats} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Reset Quiz</button>
          <button type="button" onClick={handleInvertBar} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Invert C4</button>
          <button type="button" onClick={() => handleScaleLastDuration(0.5)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>÷2 Dur</button>
          <button type="button" onClick={() => handleScaleLastDuration(2)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>×2 Dur</button>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", fontWeight: 700, color: "#334155" }}>
            Go Bar
            <input type="number" min={1} max={Math.max(1, score?.parts?.[0]?.measures?.length ?? 1)} value={rangeStartBar + 1} onChange={(e) => { const n = Math.max(1, Math.min(score?.parts?.[0]?.measures?.length ?? 1, Number(e.target.value) || 1)); setActiveMeasure(n - 1); }} style={{ width: "44px", padding: "2px 4px", borderRadius: "4px", border: "1px solid #94a3b8", fontSize: "11px" }} />
          </label>
          <button type="button" onClick={() => handleShiftLastOctave(-1)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>-1 Oct</button>
          <button type="button" onClick={() => handleShiftLastOctave(1)} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>+1 Oct</button>
          <button type="button" onClick={handleDuplicateLastEvent} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Dup Last</button>
          <button type="button" onClick={handleInsertMeasureAfter} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>+ Insert Bar</button>
          <button type="button" onClick={handleClearCurrentBar} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #94a3b8", background: "#fff", color: "#0f172a", fontWeight: 700, fontSize: "12px" }}>Clear Bar</button>
          <button type="button" onClick={handleDeleteMeasure} style={{ padding: "3px 8px", borderRadius: "6px", border: "1px solid #fca5a5", background: "#fef2f2", color: "#991b1b", fontWeight: 700, fontSize: "12px" }}>Delete Bar</button>
          <span style={{ marginLeft: 'auto', fontSize: '11px', color: '#475569' }}>
            Shortcuts: A–G enter notes • Space Play/Stop • Ctrl+Z Undo
          </span>
        </div>
        )}
      </section>
        {(measureMarkings[rangeStartBar]?.dynamic || measureMarkings[rangeStartBar]?.pedal) && (
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 8px 4px', fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
            <span style={{ fontStyle: 'italic' }}>
              {measureMarkings[rangeStartBar]?.dynamic ? `Dynamic (Bar ${rangeStartBar + 1}): ${measureMarkings[rangeStartBar].dynamic}` : ''}
            </span>
            <span>
              {measureMarkings[rangeStartBar]?.pedal ? 'Ped. ────────── *' : ''}
            </span>
          </div>
        )}
        <div style={{ textAlign: "center", marginBottom: "10px", padding: "6px 0" }}>
          <input
            type="text"
            value={scoreTitle}
            onChange={(e) => {
              const nextTitle = e.target.value;
              setScoreTitle(nextTitle);
              setScore((prev) => ({ ...prev, title: nextTitle }));
            }}
            aria-label="Score Title"
            style={{ width: "100%", textAlign: "center", fontSize: "22px", fontWeight: 700, fontFamily: "Georgia, serif", border: "none", background: "transparent", color: "#0f172a" }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 12px", fontSize: "13px", color: "#334155", fontFamily: "Georgia, serif" }}>
            <span><strong>Allegro / Moderato</strong> (♩ = {tempoBpm})</span>
            <input
              type="text"
              value={scoreComposer}
              onChange={(e) => {
              const nextComposer = e.target.value;
              setScoreComposer(nextComposer);
              setScore((prev) => ({ ...prev, composer: nextComposer }));
            }}
              aria-label="Composer Name"
              style={{ textAlign: "right", fontSize: "13px", fontStyle: "italic", fontFamily: "Georgia, serif", border: "none", background: "transparent", color: "#334155" }}
            />
          </div>
        </div>
      <div className="no-print" style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap', alignItems: 'center', padding: '8px 10px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '12px' }}>
        <strong>A9 Page & Formatting:</strong>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Size
          <select
            value={layoutConfig.pageSize}
            onChange={(e) => setLayoutConfig((p) => ({ ...p, pageSize: e.target.value as PageLayoutConfig['pageSize'] }))}
          >
            <option value="letter">Letter</option>
            <option value="a4">A4</option>
            <option value="tabloid">Tabloid</option>
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Orient
          <select
            value={layoutConfig.orientation}
            onChange={(e) => setLayoutConfig((p) => ({ ...p, orientation: e.target.value as PageLayoutConfig['orientation'] }))}
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Margin
          <input
            type="number"
            min={12}
            max={64}
            value={layoutConfig.marginPx}
            onChange={(e) => setLayoutConfig((p) => ({ ...p, marginPx: Number(e.target.value) || 24 }))}
            style={{ width: '52px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Staff Gap
          <input
            type="number"
            min={80}
            max={170}
            value={layoutConfig.staffGapPx}
            onChange={(e) => setLayoutConfig((p) => ({ ...p, staffGapPx: Number(e.target.value) || 110 }))}
            style={{ width: '56px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          System Gap
          <input
            type="number"
            min={90}
            max={220}
            value={layoutConfig.systemGapPx}
            onChange={(e) => setLayoutConfig((p) => ({ ...p, systemGapPx: Number(e.target.value) || 120 }))}
            style={{ width: '56px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Break/Bars
          <input
            type="number"
            min={0}
            max={12}
            value={layoutConfig.breakEveryMeasures}
            onChange={(e) => setLayoutConfig((p) => ({ ...p, breakEveryMeasures: Math.max(0, Number(e.target.value) || 0), measuresPerSystem: 'auto' }))}
            style={{ width: '48px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Scale %
          <input
            type="number"
            min={60}
            max={150}
            value={layoutConfig.scalePct}
            onChange={(e) => setLayoutConfig((p) => ({ ...p, scalePct: Number(e.target.value) || 100 }))}
            style={{ width: '54px' }}
          />
        </label>
        <input
          type="text"
          placeholder="Running header..."
          value={layoutConfig.headerText}
          onChange={(e) => setLayoutConfig((p) => ({ ...p, headerText: e.target.value }))}
          style={{ width: '130px', padding: '2px 6px' }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <input
            type="checkbox"
            checked={layoutConfig.showPageNumbers}
            onChange={(e) => setLayoutConfig((p) => ({ ...p, showPageNumbers: e.target.checked }))}
          />
          Page #
        </label>
        <button type="button" onClick={optimizeLayout}>Optimise Layout</button>
      </div>
      <div className="no-print" style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap', alignItems: 'center', padding: '8px 10px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '12px' }}>
        <strong>A10 Text, Lyrics & Expression:</strong>
        <input
          type="text"
          placeholder="Score title..."
          value={textConfig.title}
          onChange={(e) => setTextConfig((p) => ({ ...p, title: e.target.value }))}
          style={{ width: '130px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="Subtitle..."
          value={textConfig.subtitle}
          onChange={(e) => setTextConfig((p) => ({ ...p, subtitle: e.target.value }))}
          style={{ width: '115px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="Composer..."
          value={textConfig.composer}
          onChange={(e) => setTextConfig((p) => ({ ...p, composer: e.target.value }))}
          style={{ width: '115px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="Lyricist..."
          value={textConfig.lyricist}
          onChange={(e) => setTextConfig((p) => ({ ...p, lyricist: e.target.value }))}
          style={{ width: '105px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="Tempo (e.g. Allegro ♩=120)..."
          value={textConfig.tempoMarking}
          onChange={(e) => setTextConfig((p) => ({ ...p, tempoMarking: e.target.value }))}
          style={{ width: '140px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="Rehearsal (A, B...)..."
          value={textConfig.rehearsalMark}
          onChange={(e) => setTextConfig((p) => ({ ...p, rehearsalMark: e.target.value }))}
          style={{ width: '110px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="System text..."
          value={textConfig.systemText}
          onChange={(e) => setTextConfig((p) => ({ ...p, systemText: e.target.value }))}
          style={{ width: '110px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="Staff text..."
          value={textConfig.staffText}
          onChange={(e) => setTextConfig((p) => ({ ...p, staffText: e.target.value }))}
          style={{ width: '105px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="Expression (espressivo)..."
          value={textConfig.expressionText}
          onChange={(e) => setTextConfig((p) => ({ ...p, expressionText: e.target.value }))}
          style={{ width: '125px', padding: '2px 6px' }}
        />
        <input
          type="text"
          placeholder="Technique (una corda)..."
          value={textConfig.techniqueText}
          onChange={(e) => setTextConfig((p) => ({ ...p, techniqueText: e.target.value }))}
          style={{ width: '125px', padding: '2px 6px' }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          MarkBar
          <input
            type="number"
            min={1}
            value={(textConfig.markingMeasure ?? 0) + 1}
            onChange={(e) => setTextConfig((p) => ({ ...p, markingMeasure: Math.max(0, (Number(e.target.value) || 1) - 1) }))}
            style={{ width: '48px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Verse
          <input
            type="number"
            min={1}
            max={6}
            value={textConfig.verseIndex ?? 1}
            onChange={(e) => setTextConfig((p) => ({ ...p, verseIndex: Math.max(1, Math.min(6, Number(e.target.value) || 1)) }))}
            style={{ width: '44px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Bar
          <input
            type="number"
            min={1}
            value={selectedLyricMeasure + 1}
            onChange={(e) => setSelectedLyricMeasure(Math.max(0, (Number(e.target.value) || 1) - 1))}
            style={{ width: '48px' }}
          />
        </label>
        <input
          type="text"
          placeholder="Syllables (syl-la _ble)..."
          value={textConfig.lyricsByMeasure[selectedLyricMeasure] ?? ''}
          onChange={(e) => {
            const val = e.target.value;
            setTextConfig((p) => ({
              ...p,
              lyricsByMeasure: { ...p.lyricsByMeasure, [selectedLyricMeasure]: val },
            }));
          }}
          style={{ width: '140px', padding: '2px 6px' }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Font
          <select
            value={textConfig.fontFamily}
            onChange={(e) => setTextConfig((p) => ({ ...p, fontFamily: e.target.value as ScoreTextConfig['fontFamily'] }))}
          >
            <option value="serif">Serif</option>
            <option value="sans">Sans</option>
            <option value="mono">Mono</option>
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Size
          <input
            type="number"
            min={9}
            max={24}
            value={textConfig.fontSizePx}
            onChange={(e) => setTextConfig((p) => ({ ...p, fontSizePx: Number(e.target.value) || 12 }))}
            style={{ width: '48px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          TitlePx
          <input
            type="number"
            min={14}
            max={40}
            value={textConfig.titleFontSizePx ?? 22}
            onChange={(e) => setTextConfig((p) => ({ ...p, titleFontSizePx: Number(e.target.value) || 22 }))}
            style={{ width: '48px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          LyricPx
          <input
            type="number"
            min={8}
            max={22}
            value={textConfig.lyricFontSizePx ?? 12}
            onChange={(e) => setTextConfig((p) => ({ ...p, lyricFontSizePx: Number(e.target.value) || 12 }))}
            style={{ width: '48px' }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Align
          <select
            value={textConfig.textAlign}
            onChange={(e) => setTextConfig((p) => ({ ...p, textAlign: e.target.value as ScoreTextConfig['textAlign'] }))}
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </select>
        </label>
      </div>
        <GrandStaffCanvas
        chordsByMeasure={chordsByMeasure}
          score={score}
          width={containerWidth}
          showNoteLabels={showNoteLabels}
          highlightedEventIds={[
            ...motifMatches.flatMap((match) => match.eventIds),
            ...rhythmMatches.flatMap((match) => match.eventIds),
          ]}
          measureMarkings={measureMarkings}
          layoutConfig={layoutConfig}
          textConfig={textConfig}
         activeEnsemblePart={activePart} ensembleParts={activeCombo.instruments} voiceLeadingMode={voiceLeadingMode} transpositionMode={transpositionMode} orchestrationNote={orchestrationNote} compositionTemplate={compositionTemplate} isPlaying={isPlaying} tempoBpm={safeTempoBpm} playbackMeasure={playbackMeasure} playbackBeat={playbackBeat} msPerBeat={scaledBeatMs} audioPulseEnabled={audioPulseEnabled}/>

      <div style={{ marginTop: '14px', background: '#f3f4f6', padding: '12px', borderRadius: '12px' }}>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
          <button
            onClick={() => setActiveStaff(0)}
            style={{
              flex: 1,
              padding: '10px',
              borderRadius: '8px',
              border: '2px solid #1f2937',
              background: activeStaff === 0 ? '#1f2937' : '#fff',
              color: activeStaff === 0 ? '#fff' : '#1f2937',
              fontWeight: 600,
            }}
          >
            Treble (RH)
          </button>
          <button
            onClick={() => setActiveStaff(1)}
            style={{
              flex: 1,
              padding: '10px',
              borderRadius: '8px',
              border: '2px solid #1f2937',
              background: activeStaff === 1 ? '#1f2937' : '#fff',
              color: activeStaff === 1 ? '#fff' : '#1f2937',
              fontWeight: 600,
            }}
          >
            Bass (LH)
          </button>
          <button
            onClick={() => setChordStackMode(!chordStackMode)}
            style={{
              flex: 1,
              padding: '10px',
              borderRadius: '8px',
              border: '2px solid #059669',
              background: chordStackMode ? '#059669' : '#fff',
              color: chordStackMode ? '#fff' : '#059669',
              fontWeight: 600,
            }}
          >
            {chordStackMode ? 'Stacking Chord: ON' : '+ Stack Chord'}
          </button>
          <button
            type="button"
            onClick={() => setActiveVoice((v) => (v === 1 ? 2 : 1))}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid #d1d5db',
              background: activeVoice === 2 ? '#fef3c7' : '#fff',
              color: '#111827',
              fontWeight: 700,
            }}
          >
            {`V${activeVoice}`}
          </button>
          <button
            type="button"
            onClick={handleInsertRest}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: '1px solid #d1d5db',
              background: '#f9fafb',
              color: '#111827',
              fontWeight: 600,
            }}
          >
            + Rest
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginBottom: '10px' }}>
          {DURATIONS.map((d) => (
            <button
              key={d.ticks}
              onClick={() => {
                setChordStackMode(false);
                setSelectedDuration(d.ticks);
              }}
              style={{
                padding: '10px 4px',
                borderRadius: '8px',
                border: '1px solid #d1d5db',
                background: !chordStackMode && selectedDuration === d.ticks ? '#3b82f6' : '#fff',
                color: !chordStackMode && selectedDuration === d.ticks ? '#fff' : '#111827',
                fontWeight: 600,
                fontSize: '0.85rem',
              }}
            >
              {d.label}
            </button>
          ))}
        </div>

        <button
          onClick={handleAddRest}
          style={{
            width: '100%',
            padding: '12px',
            marginBottom: '10px',
            borderRadius: '8px',
            border: '1px solid #64748b',
            background: '#f1f5f9',
            color: '#1e293b',
            fontWeight: 700,
            fontSize: '0.95rem',
          }}
        >
          + Add Rest
        </button>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px' }}>
          {PITCH_CLASSES.map((pc) => (
            <button
              key={pc}
              onClick={() => handleAddPitch(pc)}
              style={{
                padding: '14px 0',
                borderRadius: '8px',
                border: '1px solid #9ca3af',
                background: pc.includes('#') || pc.includes('b') ? '#374151' : '#ffffff',
                color: pc.includes('#') || pc.includes('b') ? '#ffffff' : '#111827',
                fontWeight: 700,
                fontSize: '1rem',
              }}
            >
              {pc}
            </button>
          ))}
        </div>
      </div>      </main>
    </div>
    </div>
  );
}

