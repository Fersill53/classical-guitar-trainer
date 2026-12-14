import { Finger } from '../models/song.model';
import { arrange, ImportedScore, ScoreNote } from './arrange';
import { standardTuning, toName, toPitch } from './pitch';

/** What the server returns for one page. The format is explained in server/read-sheet.ts. */
export interface PageReading {
  title: string | null;
  composer: string | null;
  tuning: string[] | null;
  measures: { time: string | null; section: string | null; voices: string[] }[];
  uncertain: string[];
}

/** Lengths are counted in these, so that triplets and dotted notes stay whole numbers. */
const ticksPerWhole = 4 * 960;

/** Turns the pages of a song, in order, into notes. Throws when there are none. */
export function toScore(pages: PageReading[]): ImportedScore {
  const notices = ['The notes were read from a picture and can contain mistakes. Compare them with the page.'];
  const tuning = readTuning(pages);

  const marks = new Map<number, string>();
  const unreadable: number[] = [];
  const wrongLength: number[] = [];
  let barLength: number | undefined;

  const measures = pages
    .flatMap((page) => page.measures)
    .map((measure, i) => {
      if (measure.section) marks.set(i, measure.section);
      barLength = readTime(measure.time) ?? barLength;

      const voices = measure.voices.map((voice) => readVoice(voice, tuning));
      if (voices.some((voice) => voice.unreadable)) unreadable.push(i + 1);

      // A missing or extra note shows up as a measure of the wrong length. The first measure
      // may be a pickup, and an empty one has nothing to check.
      const length = Math.max(0, ...voices.map((voice) => voice.length));
      if (i > 0 && barLength && length > 0 && length !== barLength) wrongLength.push(i + 1);

      return voices.flatMap((voice) => voice.notes);
    });

  if (measures.flat().length === 0) throw new Error("Couldn't find any notes in the picture.");

  notices.push(...pages.flatMap((page) => page.uncertain));
  if (wrongLength.length > 0) {
    notices.push(`The rhythm doesn't add up here, so check for a wrong note: ${list(wrongLength)}.`);
  }
  if (unreadable.length > 0) {
    notices.push(`Some notes couldn't be read and were left out: ${list(unreadable)}.`);
  }

  return {
    title: pages.find((page) => page.title)?.title ?? undefined,
    composer: pages.find((page) => page.composer)?.composer ?? undefined,
    ...arrange(measures, marks, notices, tuning),
  };
}

function readTuning(pages: PageReading[]): number[] | undefined {
  const tuning = pages.find((page) => page.tuning)?.tuning;
  try {
    return tuning?.length === 6 ? tuning.map(toPitch) : undefined;
  } catch {
    return undefined; // not note names: carry on in standard tuning
  }
}

/** The length of a measure in a time signature like "3/4". */
function readTime(time: string | null): number | undefined {
  const match = /^(\d+)\/(\d+)$/.exec(time ?? '');
  return match ? (Number(match[1]) * ticksPerWhole) / Number(match[2]) : undefined;
}

function readVoice(voice: string, tuning?: number[]) {
  const notes: ScoreNote[] = [];
  let now = 0;
  let graceCount = 0;
  let unreadable = false;

  for (const event of voice.split(/\s+/).filter(Boolean)) {
    const match = /^(.+)\/(?:(g)|(1|2|4|8|16|32)(\.{0,2})(t?))$/.exec(event);
    if (!match) {
      unreadable = true;
      continue;
    }

    const [, names, isGrace, denominator, dots, triplet] = match;
    if (isGrace) graceCount++;

    if (names !== 'r') {
      for (const name of names.split('+')) {
        const note = readNote(name, tuning);
        if (!note) {
          unreadable = true;
        } else if (!note.tied) {
          const { tied, ...rest } = note;
          notes.push({ ...rest, onset: now, grace: isGrace ? graceCount : Infinity });
        }
      }
    }

    if (!isGrace) {
      const dotted = [1, 1.5, 1.75][dots.length];
      now += (ticksPerWhole / Number(denominator)) * dotted * (triplet ? 2 / 3 : 1);
      now = Math.round(now);
    }
  }
  return { notes, length: now, unreadable };
}

/** Reads a note like "~G#4@3:1=1": tied, pitch, string, fret and finger. */
function readNote(source: string, tuning = standardTuning.map(toPitch)) {
  const match =
    /^(~?)(?:([A-G])(#{1,2}|b{1,2}|)(\d))?(?:@([1-6]))?(?::(\d{1,2}))?(?:=([1-4]))?$/.exec(source);
  if (!match) return undefined;

  const [, tie, letter, accidental, octave, stringText, fretText, fingerText] = match;
  const string = stringText ? Number(stringText) : undefined;
  const fret = fretText ? Number(fretText) : undefined;

  let pitch: number;
  if (letter) {
    const alter = accidental.length * (accidental.startsWith('b') ? -1 : 1);
    pitch = toPitch(`${letter}${octave}`) + alter - 12; // guitar sounds an octave lower than written
  } else if (string && fret !== undefined) {
    pitch = tuning[string - 1] + fret;
  } else {
    return undefined;
  }
  if (pitch < 0) return undefined;

  return {
    tied: tie === '~',
    pitch,
    // Keep the spelling from the page, except for double sharps and flats
    name:
      letter && accidental.length < 2 ? `${letter}${accidental}${Number(octave) - 1}` : toName(pitch),
    string,
    fret,
    finger: fingerText ? (Number(fingerText) as Finger) : undefined,
  };
}

function list(measures: number[]): string {
  return `${measures.length === 1 ? 'measure' : 'measures'} ${measures.join(', ')}`;
}
