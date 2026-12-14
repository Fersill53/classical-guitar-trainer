import '../../testing/file-array-buffer';
import { toSteps } from '../models/song.model';
import { importMusicXml, isScore } from './music-xml';

const guitarClef =
  '<clef><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef>';
const plainClef = '<clef><sign>G</sign><line>2</line></clef>';

const attributes = (content = guitarClef) =>
  `<attributes><divisions>2</divisions>${content}</attributes>`;

/** A note like "Bb3" lasting a quarter. `before` goes first (chord, grace), `after` last. */
function note(name: string, { before = '', after = '', technical = '' } = {}) {
  const [, step, accidental, octave] = /^(\w)([#b]?)(\d)$/.exec(name)!;
  const alter = accidental && `<alter>${accidental === '#' ? 1 : -1}</alter>`;
  const duration = before.includes('grace') ? '' : '<duration>2</duration>';
  return `<note>${before}<pitch><step>${step}</step>${alter}<octave>${octave}</octave></pitch>
    ${duration}${after}<notations><technical>${technical}</technical></notations></note>`;
}

const at = (string: number, fret: number) => `<string>${string}</string><fret>${fret}</fret>`;
const finger = (value: string) => `<fingering>${value}</fingering>`;
const chord = { before: '<chord/>' };

function score(measures: string[], header = '') {
  const content = measures.map((m, i) => `<measure number="${i + 1}">${m}</measure>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">${header}
    <part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list>
    <part id="P1">${content}</part></score-partwise>`;
}

const read = (xml: string) => importMusicXml(new File([xml], 'song.musicxml'));

/** The imported notes as readable text: one entry per step, "name string/fret/finger". */
async function steps(...measures: string[]) {
  const { sections } = await read(score(measures));
  return toSteps(sections.flatMap((s) => s.notes)).map((step) =>
    step.map((n) => `${n.name} ${n.string}/${n.fret}/${n.finger ?? '-'}`).join(' + '),
  );
}

describe('importMusicXml', () => {
  it('should recognise score files by their extension', () => {
    expect(['a.musicxml', 'a.XML', 'a.mxl'].every((n) => isScore(new File([], n)))).toBe(true);
    expect(isScore(new File([], 'a.pdf'))).toBe(false);
  });

  it('should read the title and composer', async () => {
    const header = `<work><work-title>Lágrima</work-title></work><identification>
      <creator type="arranger">X</creator><creator type="composer">Tárrega</creator></identification>`;
    const result = await read(score([attributes() + note('E4')], header));
    expect(result).toMatchObject({ title: 'Lágrima', composer: 'Tárrega' });
  });

  it('should use the string, fret and finger from the file', async () => {
    const result = await steps(
      attributes() + note('Bb3', { technical: at(4, 8) + finger('3') }) + note('E4', { technical: at(1, 0) + finger('0') }),
    );
    expect(result).toEqual(['Bb3 4/8/3', 'E4 1/0/0']);
  });

  it('should ignore right-hand letters', async () => {
    expect(await steps(attributes() + note('F4', { technical: finger('p') }))).toEqual(['F4 1/1/-']);
  });

  it('should work out the fret when only the string is given', async () => {
    expect(await steps(attributes() + note('E4', { technical: '<string>2</string>' }))).toEqual([
      'E4 2/5/-',
    ]);
  });

  it('should choose low positions and say so', async () => {
    const { notices } = await read(score([attributes() + note('C4') + note('G#3')]));
    expect(notices).toEqual([expect.stringContaining("doesn't say where to play 2 notes")]);
    expect(await steps(attributes() + note('C4') + note('G#3'))).toEqual(['C4 2/1/-', 'G#3 3/1/-']);
  });

  it('should give each note of a chord its own string', async () => {
    // B3 and D4 both fit best on string 2
    const result = await steps(attributes() + note('G2') + note('B3') + note('D4', chord));
    expect(result).toEqual(['G2 6/3/-', 'B3 3/4/- + D4 2/3/-']);
  });

  it('should join two voices that sound together', async () => {
    const melody = note('E4') + note('G4');
    const bass = note('E2') + note('E2');
    const result = await steps(`${attributes()}${melody}<backup><duration>4</duration></backup>${bass}`);
    expect(result).toEqual(['E2 6/0/0 + E4 1/0/0', 'E2 6/0/0 + G4 1/3/-']);
  });

  it('should pluck a note shared by two voices once', async () => {
    const xml = `${attributes()}${note('E4')}<backup><duration>2</duration></backup>${note('E4')}`;
    expect(await steps(xml)).toEqual(['E4 1/0/0']);
  });

  it('should skip rests and tied notes, and keep grace notes first', async () => {
    const rest = '<note><rest/><duration>2</duration></note>';
    const tied = note('E4', { after: '<tie type="stop"/>' });
    const grace = note('F4', { before: '<grace/>' });
    expect(await steps(attributes() + note('E4') + tied + rest + grace + note('E4'))).toEqual([
      'E4 1/0/0',
      'F4 1/1/-',
      'E4 1/0/0',
    ]);
  });

  it('should take positions from a tab staff and fingers from the other one', async () => {
    const clefs = `<staves>2</staves>${guitarClef}<clef number="2"><sign>TAB</sign></clef>`;
    const standard = note('C4', { after: '<staff>1</staff>', technical: finger('1') });
    const tab = note('C4', { after: '<staff>2</staff>', technical: at(2, 1) });
    const backup = '<backup><duration>2</duration></backup>';
    expect(await steps(attributes(clefs) + standard + backup + tab)).toEqual(['C4 2/1/1']);
  });

  it('should lower written pitches by a transposition', async () => {
    const transpose = '<transpose><chromatic>0</chromatic><octave-change>-1</octave-change></transpose>';
    expect(await steps(attributes(plainClef + transpose) + note('Bb4'))).toEqual(['Bb3 3/3/-']);
  });

  it('should treat a plain treble clef as guitar notation and say so', async () => {
    const { sections, notices } = await read(score([attributes(plainClef) + note('E3') + note('E5')]));
    expect(sections[0].notes.map((n) => n.name)).toEqual(['E2', 'E4']);
    expect(notices[0]).toContain('octave lower');
  });

  it('should not lower a plain treble clef when the positions match the pitch', async () => {
    const xml = attributes(plainClef) + note('E4', { technical: at(1, 0) });
    expect(await steps(xml)).toEqual(['E4 1/0/0']);
  });

  it('should retune string 6 when a piece goes down to D', async () => {
    const { sections, notices } = await read(score([attributes() + note('D2') + note('E2')]));
    expect(sections[0].notes.map((n) => [n.name, n.string, n.fret])).toEqual([
      ['D2', 6, 0],
      ['E2', 6, 2],
    ]);
    expect(notices[0]).toContain('string 6 to D2');
  });

  it('should leave out notes the guitar cannot play and say so', async () => {
    const { sections, notices } = await read(score([attributes() + note('C1') + note('E4')]));
    expect(sections[0].notes.length).toBe(1);
    expect(notices).toContainEqual(expect.stringContaining('Left out 1 note'));
  });

  it('should make sections from rehearsal marks', async () => {
    const mark = '<direction><direction-type><rehearsal>B</rehearsal></direction-type></direction>';
    const { sections } = await read(score([attributes() + note('E4'), mark + note('G3')]));
    expect(sections.map((s) => [s.name, s.notes.length])).toEqual([['Start', 1], ['B', 1]]);
  });

  it('should make a section every 8 measures without rehearsal marks', async () => {
    const measures = Array.from({ length: 9 }, () => note('E4'));
    const { sections } = await read(score([attributes() + measures[0], ...measures.slice(1)]));
    expect(sections.map((s) => s.name)).toEqual(['Measures 1–8', 'Measure 9']);
  });

  it('should read a compressed score', async () => {
    const bytes = Uint8Array.from(atob(compressed), (c) => c.charCodeAt(0));
    const { title, sections } = await importMusicXml(new File([bytes], 'song.mxl'));
    expect(title).toBe('Zipped');
    expect(sections[0].notes.map((n) => n.name)).toEqual(['E4']);
  });

  it('should explain when a file is not a readable score', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(read('not xml')).rejects.toThrow('Couldn\'t read "song.musicxml" as MusicXML');
    await expect(read('<html/>')).rejects.toThrow('Couldn\'t read "song.musicxml"');
    await expect(read(score([attributes()]))).rejects.toThrow("Couldn't find any guitar notes");
  });
});

// A real ZIP with deflated META-INF/container.xml and score.xml
const compressed =
  'UEsDBBQAAAAIANxujl1ZbzWxTAAAAGQAAAAWAAAATUVUQS1JTkYvY29udGFpbmVyLnhtbLOxr8jNUShLLSrOzM+zVTLUM1Cyt7NJzs8rSczMSy2ysynKzy9Jy8xJLUYwFdJKc3J0CxJLMmyVipPzi1L1gGYo6dvZ6CMp1keYAQBQSwMEFAAAAAgA3G6OXXetFpCeAAAAFwEAAAkAAABzY29yZS54bWxtT8EOgjAM/RXCfVYSj6WcvHv2NkeVRWDLVsDPdzhiiPHS177X17xi8xr6YuYQrRvrsjocy4YwGhdYeR1ksZEJFxeeuSqx0jNdrffcIuyoPBCursK2dXmpSsKBdZxCUrVIsLdJOBKanu+5KmdEz6xMp8cHk6oQ/tCZTLA/MjpJirdiuhRY2NMZ4YOY3XRC2DqEbQ+yC76xYI2b4OfjN1BLAQIUABQAAAAIANxujl1ZbzWxTAAAAGQAAAAWAAAAAAAAAAAAAACAAQAAAABNRVRBLUlORi9jb250YWluZXIueG1sUEsBAhQAFAAAAAgA3G6OXXetFpCeAAAAFwEAAAkAAAAAAAAAAAAAAIABgAAAAHNjb3JlLnhtbFBLBQYAAAAAAgACAHsAAABFAQAAAAA=';
