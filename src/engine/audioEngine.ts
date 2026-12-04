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
    await Tone.start();
    const synth = this.ensureSynth();
    const now = Tone.now() + 0.05;
    const secondsPerTick = 60 / doc.tempoBpm / doc.ppq;

    let measureOffsetTicks = 0;
    let maxEndTime = now;

    const pianoPart = doc.parts[0];
    for (const measure of pianoPart.measures) {
      const measureTicks = (measure.timeSignature.beats / measure.timeSignature.beatType) * 4 * doc.ppq;

      for (const ev of measure.events) {
        if (ev.isRest) { currentTime += durationSec; continue; }
        if (ev.notes.length === 0) continue;

        const startSec = now + (measureOffsetTicks + ev.startTick) * secondsPerTick;
        const durSec = Math.max(0.08, ev.durationTicks * secondsPerTick * 0.92);
        const pitches = ev.notes.map((n) => n.scientific);

        synth.triggerAttackRelease(pitches, durSec, startSec);
        if (startSec + durSec > maxEndTime) {
          maxEndTime = startSec + durSec;
        }
      }
      measureOffsetTicks += measureTicks;
    }

    if (onComplete) {
      const totalMs = (maxEndTime - now) * 1000 + 150;
      setTimeout(onComplete, totalMs);
    }
  }
}

export const audioEngine = new AudioEngine();
