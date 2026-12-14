import { Finger } from '../models/song.model';
import { arrange, ImportedScore, ScoreNote } from './arrange';
import { standardTuning, toName, toPitch } from './pitch';
import { unzip } from './unzip';

export function isScore(file: File): boolean {
  return /\.(musicxml|xml|mxl)$/i.test(file.name);
}

/** Rejects with a message that can be shown to the user. */
export async function importMusicXml(file: File): Promise<ImportedScore> {
  let score: ImportedScore;
  try {
    score = readScore(await readDocument(file));
  } catch (error) {
    console.error(error);
    throw new Error(`Couldn't read "${file.name}" as MusicXML. Try exporting it again.`);
  }
  if (score.sections.length === 0) {
    throw new Error(`Couldn't find any guitar notes in "${file.name}".`);
  }
  return score;
}

async function readDocument(file: File): Promise<Document> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // "PK"
  if (!isZip) return parseXml(bytes);

  // A compressed score has an index that names the actual score file
  const container = await unzip(bytes, 'META-INF/container.xml');
  const path =
    container && parseXml(container).querySelector('rootfile')?.getAttribute('full-path');
  const score = path && (await unzip(bytes, path));
  if (!score) throw new Error('The archive has no score');
  return parseXml(score);
}

function parseXml(bytes: Uint8Array<ArrayBuffer>): Document {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : 'utf-8';
  const source = new TextDecoder(encoding).decode(bytes);
  const xml = new DOMParser().parseFromString(source, 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('Invalid XML');
  return xml;
}

function readScore(xml: Document): ImportedScore {
  if (xml.documentElement.nodeName !== 'score-partwise') {
    throw new Error(`Unsupported document: ${xml.documentElement.nodeName}`);
  }

  const notices: string[] = [];
  const parts = [...xml.querySelectorAll('score-partwise > part')].filter((part) =>
    part.querySelector('note > pitch'),
  );
  const part = parts.find((p) => findTabStaff(p)) ?? parts[0];
  if (!part) return { sections: [], notices };

  if (parts.length > 1) {
    const id = part.getAttribute('id');
    const info = [...xml.querySelectorAll('score-part')].find((p) => p.getAttribute('id') === id);
    const name = text(info, 'part-name') ?? id;
    notices.push(`The file has ${parts.length} parts. Only "${name}" was imported.`);
  }

  const measures = readMeasures(part);
  const notes = measures.flat();

  const fileTuning = readTuning(part);
  if (isWrittenOctaveHigher(part, notes, fileTuning ?? standardTuning.map(toPitch))) {
    for (const note of notes) {
      note.pitch -= 12;
      note.name = note.name.slice(0, -1) + (Number(note.name.slice(-1)) - 1);
    }
    notices.push('Read as standard guitar notation, which sounds an octave lower than written.');
  }

  return {
    title: text(xml, 'work > work-title') ?? text(xml, 'movement-title'),
    composer: text(xml, 'identification > creator[type="composer"]'),
    ...arrange(measures, readSections(xml), notices, fileTuning),
  };
}

function readMeasures(part: Element): ScoreNote[][] {
  const tabStaff = findTabStaff(part);
  let divisions = 1;
  let transposition = 0;
  let graceCount = 0;

  return children(part, 'measure').map((measure) => {
    const notes: (ScoreNote & { staff: string })[] = [];
    let now = 0;
    let onset = 0;

    for (const element of measure.children) {
      const duration = (number(element, ':scope > duration') ?? 0) / divisions;

      switch (element.nodeName) {
        case 'attributes': {
          divisions = number(element, ':scope > divisions') ?? divisions;
          const transpose = children(element, 'transpose')[0];
          if (transpose) {
            transposition =
              (number(transpose, 'octave-change') ?? 0) * 12 + (number(transpose, 'chromatic') ?? 0);
          }
          break;
        }
        case 'backup':
          now -= duration;
          break;
        case 'forward':
          now += duration;
          break;
        case 'note': {
          const has = (name: string) => children(element, name).length > 0;
          if (!has('chord')) {
            onset = now;
            now += duration;
            if (has('grace')) graceCount++;
          }

          // A note tied to the one before it isn't plucked again
          const tied = children(element, 'tie').some((tie) => tie.getAttribute('type') === 'stop');
          if (!has('pitch') || has('cue') || tied) break;

          notes.push({
            onset,
            grace: has('grace') ? graceCount : Infinity,
            staff: text(element, ':scope > staff') ?? '1',
            ...readPitch(element, transposition),
            string: number(element, 'technical > string'),
            fret: number(element, 'technical > fret'),
            finger: readFinger(element),
          });
          break;
        }
      }
    }

    if (tabStaff === undefined) return notes;

    // The same music is written twice: the tab has the positions, the other staff the fingers
    return notes
      .filter((note) => note.staff === tabStaff)
      .map((note) => {
        const twin = notes.find(
          (n) => n.finger && n.onset === note.onset && n.pitch % 12 === note.pitch % 12,
        );
        return { ...note, finger: note.finger ?? twin?.finger };
      });
  });
}

function readPitch(note: Element, transposition: number): { name: string; pitch: number } {
  const step = text(note, 'pitch > step') ?? 'C';
  const alter = Math.round(number(note, 'pitch > alter') ?? 0);
  const octave = number(note, 'pitch > octave') ?? 4;

  const pitch = toPitch(`${step}0`) + octave * 12 + alter + transposition;
  // Keep the spelling from the score unless the app can't write it, like a double sharp
  const keepSpelling = transposition % 12 === 0 && Math.abs(alter) <= 1;
  const accidental = alter === 1 ? '#' : alter === -1 ? 'b' : '';
  const name = keepSpelling
    ? `${step}${accidental}${octave + transposition / 12}`
    : toName(pitch, alter < 0 ? 'flat' : 'sharp');
  return { name, pitch };
}

/** Only 1–4: 0 is an open string, and letters are for the right hand. */
function readFinger(note: Element): Finger | undefined {
  const finger = text(note, 'technical > fingering');
  return finger && /^[1-4]$/.test(finger) ? (Number(finger) as Finger) : undefined;
}

/** The number of the staff written as tab, if there is one. */
function findTabStaff(part: Element): string | undefined {
  const clef = [...part.querySelectorAll('attributes > clef')].find(
    (c) => text(c, 'sign') === 'TAB',
  );
  return clef && (clef.getAttribute('number') ?? '1');
}

/** The pitch of each open string, string 1 first, if the file gives all six. */
function readTuning(part: Element): number[] | undefined {
  const lines = [...part.querySelectorAll('staff-details')]
    .map((details) => children(details, 'staff-tuning'))
    .find((tunings) => tunings.length === 6);

  return lines
    ?.map((line) => ({
      line: Number(line.getAttribute('line')),
      pitch:
        toPitch(`${text(line, 'tuning-step')}${text(line, 'tuning-octave')}`) +
        (number(line, 'tuning-alter') ?? 0),
    }))
    .sort((a, b) => b.line - a.line) // line 1 is the bottom one: string 6
    .map(({ pitch }) => pitch);
}

/**
 * Guitar music is written an octave higher than it sounds. Files should say so with a special
 * clef or a transposition, but many only have a plain treble clef.
 */
function isWrittenOctaveHigher(part: Element, notes: ScoreNote[], tuning: number[]): boolean {
  if (part.querySelector('attributes > transpose, clef > clef-octave-change')) return false;

  const positioned = notes.filter((n) => n.string && n.string <= 6 && n.fret !== undefined);
  if (positioned.length > 0) {
    const higher = positioned.filter((n) => n.pitch - 12 === tuning[n.string! - 1] + n.fret!);
    return higher.length > positioned.length / 2;
  }
  return notes.every((note) => note.pitch - 12 >= toPitch('D2'));
}

/** The rehearsal marks, by measure. */
function readSections(xml: Document): Map<number, string> {
  const marks = new Map<number, string>();
  for (const part of xml.querySelectorAll('score-partwise > part')) {
    children(part, 'measure').forEach((measure, i) => {
      const mark = text(measure, 'direction-type > rehearsal');
      if (mark) marks.set(i, mark);
    });
  }
  return marks;
}

function children(element: Element, name: string): Element[] {
  return [...element.children].filter((child) => child.nodeName === name);
}

function text(element: ParentNode | undefined, selector: string): string | undefined {
  return element?.querySelector(selector)?.textContent?.trim() || undefined;
}

function number(element: ParentNode, selector: string): number | undefined {
  const value = Number(text(element, selector) ?? NaN);
  return Number.isNaN(value) ? undefined : value;
}
