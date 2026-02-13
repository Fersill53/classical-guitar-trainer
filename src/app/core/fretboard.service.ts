import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class FretboardService {
  // Standard tuning: string 6 → 1
  private tuning = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];

  private chromatic = [
    'C', 'C#', 'D', 'D#', 'E',
    'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'
  ];

  getNoteAt(stringNumber: number, fret: number): string {
    const openNote = this.tuning[6 - stringNumber]; // convert 6→0, 1→5
    const [note, octaveStr] = openNote.match(/[A-G]#?/g)![0].split(/(\d)/).filter(Boolean);
    const octave = parseInt(openNote.replace(/[^0-9]/g, ''), 10);

    const startIndex = this.chromatic.indexOf(note);
    const newIndex = (startIndex + fret) % 12;
    const octaveShift = Math.floor((startIndex + fret) / 12);

    return `${this.chromatic[newIndex]}${octave + octaveShift}`;
  }

  getFretboard(maxFret = 12) {
    const result: { string: number; fret: number; note: string }[] = [];

    for (let string = 6; string >= 1; string--) {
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