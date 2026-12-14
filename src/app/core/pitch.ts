export type Accidental = 'sharp' | 'flat';

const noteNames: Record<Accidental, string[]> = {
  sharp: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  flat: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
};

/** Standard tuning: string 1 (high E) → 6 (low E) */
export const standardTuning: readonly string[] = ['E4', 'B3', 'G3', 'D3', 'A2', 'E2'];

const highestFret = 19; // a classical guitar's fretboard

/** Everywhere a pitch can be played, given the pitches of the open strings (string 1 first). */
export function findFrets(pitch: number, tuning: number[]): { string: number; fret: number }[] {
  return tuning
    .map((open, i) => ({ string: i + 1, fret: pitch - open }))
    .filter(({ fret }) => fret >= 0 && fret <= highestFret);
}

/** Semitones above C0. Flats and sharps may cross the octave: "Cb4" is "B3". */
export function toPitch(name: string): number {
  const match = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!match) throw new Error(`Invalid note name: "${name}"`);

  const [, letter, accidental, octave] = match;
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  return Number(octave) * 12 + noteNames.sharp.indexOf(letter) + shift;
}

export function toName(pitch: number, accidental: Accidental = 'sharp'): string {
  return `${noteNames[accidental][pitch % 12]}${Math.floor(pitch / 12)}`;
}
