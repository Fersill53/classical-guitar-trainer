import { Finger, Note, SongSection } from '../models/song.model';
import { findFrets, standardTuning, toName, toPitch } from './pitch';

export interface ImportedScore {
  title?: string;
  composer?: string;
  sections: SongSection[];
  /** Things the user should know or check, ready to show. */
  notices: string[];
}

/** A note as read from a score, before it has a definite place on the fretboard. */
export interface ScoreNote {
  onset: number; // position within the measure
  grace: number; // grace notes are numbered and come before the main note, which has Infinity
  name: string;
  pitch: number;
  string?: number;
  fret?: number;
  finger?: Finger;
}

interface Position {
  string: number;
  fret: number;
}

const measuresPerSection = 8; // used when the score has no rehearsal marks

/**
 * Turns the notes of each measure into sections with a place on the fretboard for every note.
 * `marks` are section names by measure. What the user should check is added to the notices.
 */
export function arrange(
  measures: ScoreNote[][],
  marks: Map<number, string>,
  notices: string[],
  givenTuning?: number[],
): Pick<ImportedScore, 'sections' | 'notices'> {
  const tuning = givenTuning ? [...givenTuning] : standardTuning.map(toPitch);

  // Low D is common in classical guitar, and files often don't mention the retuned string
  const lowD = toPitch('D2');
  if (!givenTuning && measures.flat().some((note) => note.pitch >= lowD && note.pitch < tuning[5])) {
    tuning[5] = lowD;
  }
  const retuned = tuning.flatMap((pitch, i) =>
    pitch === toPitch(standardTuning[i]) ? [] : [`string ${i + 1} to ${toName(pitch)}`],
  );
  if (retuned.length > 0) {
    notices.push(`This piece needs a different tuning: ${retuned.join(', ')}.`);
  }

  let guessed = 0;
  let skipped = 0;
  const placed = measures.map((measure) =>
    groupSteps(measure).flatMap((step) => {
      const positions = findPositions(step, tuning);
      const result: Note[] = [];
      step.forEach((note, i) => {
        const position = positions[i];
        if (!position) {
          skipped++;
          return;
        }
        if (note.string !== position.string) guessed++;
        result.push({
          id: crypto.randomUUID(),
          name: note.name,
          ...position,
          finger: position.fret === 0 ? 0 : note.finger,
          ...(result.length > 0 && { withPrevious: true }),
        });
      });
      return result;
    }),
  );

  if (guessed > 0) {
    notices.push(
      `The score doesn't say where to play ${countNotes(guessed)}, so the lowest position was chosen. Check them in Edit.`,
    );
  }
  if (skipped > 0) {
    notices.push(`Left out ${countNotes(skipped)} that can't be played on the guitar as written.`);
  }

  return { sections: toSections(placed, marks), notices };
}

/** Groups the notes that start together, lowest first, in playing order. */
function groupSteps(measure: ScoreNote[]): ScoreNote[][] {
  const steps = new Map<string, ScoreNote[]>();
  for (const note of measure) {
    const key = `${note.onset} ${note.grace}`;
    const step = steps.get(key) ?? [];
    steps.set(key, step);

    // Two voices often share a note, which is still plucked once
    const same = step.find((n) => n.pitch === note.pitch);
    if (same) {
      same.finger ??= note.finger;
      if (same.string === undefined) {
        same.string = note.string;
        same.fret = note.fret;
      }
    } else {
      step.push(note);
    }
  }

  return [...steps.values()]
    .sort(([a], [b]) => a.onset - b.onset || (a.grace < b.grace ? -1 : 1))
    .map((step) => step.sort((a, b) => a.pitch - b.pitch));
}

/**
 * Finds a place for every note of a step, using each string once. Prefers low frets within reach
 * of one hand position; frets are squared so that 4 and 3 beat 7 and 0. A note gets undefined
 * when there is no string left for it.
 */
function findPositions(step: ScoreNote[], tuning: number[]): (Position | undefined)[] {
  const options = step.map((note) => listPositions(note, tuning));
  let best: (Position | undefined)[] = step.map(() => undefined);
  let bestCost = Infinity;

  const search = (chosen: (Position | undefined)[], cost: number) => {
    const frets = chosen.flatMap((p) => (p && p.fret > 0 ? [p.fret] : []));
    const stretch = frets.length > 0 ? Math.max(...frets) - Math.min(...frets) : 0;
    const total = cost + 50 * Math.max(0, stretch - 3);
    if (total >= bestCost) return;

    if (chosen.length === step.length) {
      best = chosen;
      bestCost = total;
      return;
    }
    for (const option of options[chosen.length]) {
      if (chosen.some((p) => p?.string === option.string)) continue;
      search([...chosen, option], cost + option.fret ** 2);
    }
    search([...chosen, undefined], cost + 100_000);
  };

  search([], 0);
  return best;
}

function listPositions(note: ScoreNote, tuning: number[]): Position[] {
  const { string, fret } = note;
  if (string && string <= 6 && fret !== undefined) return [{ string, fret }];

  const all = findFrets(note.pitch, tuning);
  const onString = all.filter((position) => position.string === string);
  return onString.length > 0 ? onString : all;
}

/** Splits at the rehearsal marks, or every few measures when there are none. */
function toSections(measures: Note[][], marks: Map<number, string>): SongSection[] {
  if (marks.size === 0) {
    for (let i = 0; i < measures.length; i += measuresPerSection) {
      const last = Math.min(i + measuresPerSection, measures.length);
      marks.set(i, last === i + 1 ? `Measure ${last}` : `Measures ${i + 1}–${last}`);
    }
  } else if (!marks.has(0)) {
    marks.set(0, 'Start');
  }

  const starts = [...marks.keys()].sort((a, b) => a - b);
  return starts
    .map((start, i) => ({
      id: crypto.randomUUID(),
      name: marks.get(start)!,
      notes: measures.slice(start, starts[i + 1]).flat(),
    }))
    .filter((section) => section.notes.length > 0);
}

function countNotes(count: number): string {
  return count === 1 ? '1 note' : `${count} notes`;
}
