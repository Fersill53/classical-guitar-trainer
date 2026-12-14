import { toSteps } from '../models/song.model';
import { PageReading, toScore } from './picture-score';

function page(measures: (string[] | { voices: string[]; time?: string; section?: string })[]) {
  return {
    title: null,
    composer: null,
    tuning: null,
    uncertain: [],
    measures: measures.map((m) => ({
      time: null,
      section: null,
      ...(Array.isArray(m) ? { voices: m } : m),
    })),
  } as PageReading;
}

/** The notes as readable text: one entry per step, "name string/fret/finger". */
function steps(...voices: string[]) {
  return toSteps(toScore([page([voices])]).sections.flatMap((s) => s.notes)).map((step) =>
    step.map((n) => `${n.name} ${n.string}/${n.fret}/${n.finger ?? '-'}`).join(' + '),
  );
}

describe('toScore', () => {
  it('should lower written notes to how they sound and place them', () => {
    expect(steps('E4/8 G#4/8 Bb4/4 E5/4')).toEqual(['E3 4/2/-', 'G#3 3/1/-', 'Bb3 3/3/-', 'E4 1/0/0']);
  });

  it('should join voices that sound together', () => {
    expect(steps('r/4 G#4/8 B4/8 E5/4', 'E3/2.')).toEqual([
      'E2 6/0/0',
      'G#3 3/1/-',
      'B3 2/0/0',
      'E4 1/0/0',
    ]);
    expect(steps('C5/2.', 'C4/4 E4/4 G4/4')[0]).toBe('C3 5/3/- + C4 2/1/-');
  });

  it('should line up triplets with the other voice', () => {
    // Three triplet eighths are as long as one quarter
    expect(steps('E5/8t F5/8t G5/8t E5/4', 'C4/4 G4/4')[3]).toBe('G3 3/0/0 + E4 1/0/0');
  });

  it('should use printed strings, frets and fingers', () => {
    expect(steps('B4@3:4=3/4 E5@2/4')).toEqual(['B3 3/4/3', 'E4 2/5/-']);
  });

  it('should read tablature without pitches', () => {
    expect(steps('@6:3+@1:3/4')).toEqual(['G2 6/3/- + G4 1/3/-']);
  });

  it('should skip tied notes and keep grace notes before the main note', () => {
    expect(steps('E5/4 ~E5/4 F5/g E5/4')).toEqual(['E4 1/0/0', 'F4 1/1/-', 'E4 1/0/0']);
  });

  it('should write double sharps and flats the simple way', () => {
    expect(steps('F##4/4 Bbb4/4').map((s) => s.split(' ')[0])).toEqual(['G3', 'A3']);
  });

  it('should keep measures in order across pages and name sections', () => {
    const { sections } = toScore([
      page([['E5/4']]),
      page([{ voices: ['F5/4'], section: 'B' }, ['G5/4']]),
    ]);
    expect(sections.map((s) => [s.name, s.notes.map((n) => n.name)])).toEqual([
      ['Start', ['E4']],
      ['B', ['F4', 'G4']],
    ]);
  });

  it('should point out measures where the rhythm does not add up', () => {
    const { notices } = toScore([
      page([{ voices: ['E5/4'], time: '3/4' }, ['E5/2.'], ['E5/2'], []]),
      page([['E5/2. E5/8']]),
    ]);
    // Not 1 (may be a pickup), 2 (correct) or 4 (empty); the time signature carries to page 2
    expect(notices).toContainEqual(expect.stringMatching(/wrong note: measures 3, 5\.$/));
  });

  it('should pass on what was unclear and what could not be read', () => {
    const unclear = { ...page([['E5/4 H9/4 E5']]), uncertain: ['Measure 1 is blurred'] };
    const { sections, notices } = toScore([unclear]);
    expect(sections[0].notes.length).toBe(1);
    expect(notices).toContain('Measure 1 is blurred');
    expect(notices).toContainEqual(expect.stringContaining('left out: measure 1.'));
  });

  it('should use a tuning printed on the page', () => {
    const tuned = { ...page([['D3/4']]), tuning: ['E4', 'B3', 'G3', 'D3', 'A2', 'D2'] };
    const { sections, notices } = toScore([tuned]);
    expect(sections[0].notes[0]).toMatchObject({ name: 'D2', string: 6, fret: 0 });
    expect(notices).toContainEqual(expect.stringContaining('string 6 to D2'));
  });

  it('should say when there are no notes', () => {
    expect(() => toScore([page([])])).toThrow("Couldn't find any notes");
  });
});
