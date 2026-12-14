import { Injectable } from '@angular/core';

import { Accidental, standardTuning, toName, toPitch } from './pitch';

@Injectable({ providedIn: 'root' })
export class FretboardService {
  getNoteAt(stringNumber: number, fret: number, accidental: Accidental = 'sharp'): string {
    return toName(toPitch(standardTuning[stringNumber - 1]) + fret, accidental);
  }

  /** True when both names sound the same, e.g. "A#3" and "Bb3". */
  isSamePitch(a: string, b: string): boolean {
    return toPitch(a) === toPitch(b);
  }

  /** Switches between the sharp and flat spelling; natural notes are returned as they are. */
  respell(name: string): string {
    if (!/[#b]/.test(name)) return name;
    return toName(toPitch(name), name.includes('#') ? 'flat' : 'sharp');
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
}
