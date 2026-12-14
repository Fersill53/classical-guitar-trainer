import { Injectable } from '@angular/core';

export type Accidental = 'sharp' | 'flat';

@Injectable({ providedIn: 'root' })
export class FretboardService {
  // Standard tuning: string 1 (high E) → 6 (low E)
  private tuning = ['E4', 'B3', 'G3', 'D3', 'A2', 'E2'];

  private noteNames: Record<Accidental, string[]> = {
    sharp: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    flat: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
  };

  getNoteAt(stringNumber: number, fret: number, accidental: Accidental = 'sharp'): string {
    return this.toName(this.toPitch(this.tuning[stringNumber - 1]) + fret, accidental);
  }

  /** True when both names sound the same, e.g. "A#3" and "Bb3". */
  isSamePitch(a: string, b: string): boolean {
    return this.toPitch(a) === this.toPitch(b);
  }

  /** Switches between the sharp and flat spelling; natural notes are returned as they are. */
  respell(name: string): string {
    if (!/[#b]/.test(name)) return name;
    return this.toName(this.toPitch(name), name.includes('#') ? 'flat' : 'sharp');
  }

  getFretboard(maxFret = 12) {
    const result: { string: number; fret: number; note: string }[] = [];

    for (let string = 1; string <= 6; string++) {
      for (let fret = 0; fret <= maxFret; fret++) {
        result.push({
          string,
          fret,
          note: this.getNoteAt(string, fret)
        });
      }
    }

    return result;
  }

  /** Semitones above C0. Flats and sharps may cross the octave: "Cb4" is "B3". */
  private toPitch(name: string): number {
    const match = /^([A-G])([#b]?)(\d)$/.exec(name);
    if (!match) throw new Error(`Invalid note name: "${name}"`);

    const [, letter, accidental, octave] = match;
    const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
    return Number(octave) * 12 + this.noteNames.sharp.indexOf(letter) + shift;
  }

  private toName(pitch: number, accidental: Accidental): string {
    return `${this.noteNames[accidental][pitch % 12]}${Math.floor(pitch / 12)}`;
  }
}
