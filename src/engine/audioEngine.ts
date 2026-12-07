import * as Tone from 'tone';
import type { ScoreDocument } from '../types/score';

class AudioEngine {
  private synth: Tone.PolySynth | null = null;

  private ensureSynth() {
    if (!this.synth) {
      this.synth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.015, decay: 0.3, sustain: 0.4, release: 1.1 },
      }).toDestination();
      this.synth.volume.value = -6;
    }
    return this.synth;
  }

  public async previewNotes(notes: string[]) {
    if (notes.length === 0) return;
    await Tone.start();
    const synth = this.ensureSynth();
    synth.triggerAttackRelease(notes, '8n');
  }

  public async playScore(doc: ScoreDocument, onComplete?: () => void) {
    const pianoPart = doc.parts?.[0];
    const measures = pianoPart?.measures ?? [];

    const tempo = Number.isFinite(doc.tempoBpm) && doc.tempoBpm > 0
      ? doc.tempoBpm
      : 100;
    const ppq = Number.isFinite(doc.ppq) && doc.ppq > 0
      ? doc.ppq
      : 960;

    const secondsPerTick = 60 / tempo / ppq;

    let measureOffsetTicks = 0;

    await Tone.start();
    const now = Tone.now() + 0.05;

    const synth = measures.some((measure) =>
      measure.events.some((event) => !event.isRest && event.notes.length > 0)
    ) ? this.ensureSynth() : null;

    for (const measure of measures) {
      const beats = measure.timeSignature.beats;
      const beatType = measure.timeSignature.beatType;

      const measureTicks =
        Number.isFinite(beats) && beats > 0 &&
        Number.isFinite(beatType) && beatType > 0
          ? (beats / beatType) * 4 * ppq
          : 0;

      for (const event of measure.events) {
        if (event.isRest || event.notes.length === 0 || !synth) continue;

        const startSec =
          now + (measureOffsetTicks + event.startTick) * secondsPerTick;

        const durationSec = Math.max(
          0.08,
          event.durationTicks * secondsPerTick * 0.92
        );

        const pitches = event.notes.map((note) => note.scientific);

        synth.triggerAttackRelease(pitches, durationSec, startSec);
      }

      measureOffsetTicks += measureTicks;
    }

    if (onComplete) {
      const totalMs = measureOffsetTicks * secondsPerTick * 1000 + 150;
      window.setTimeout(onComplete, totalMs);
    }
  }
}

export const audioEngine = new AudioEngine();
