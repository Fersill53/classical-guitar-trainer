import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from '../../app.routes';
import { SongService } from '../../core/song.service';
import { Song } from '../../models/song.model';
import { SongEditorComponent } from './song-editor';

describe('SongEditorComponent', () => {
  const saved: Song = {
    id: 'abc',
    title: 'Lagrima',
    sections: [
      { id: 's1', name: 'A', notes: [{ id: 'n1', name: 'G#4', string: 1, fret: 4, finger: 2 }] },
    ],
  };
  const dropD: Song = {
    id: 'dropD',
    title: 'Drop D',
    sections: [
      { id: 's1', name: 'A', notes: [{ id: 'n1', name: 'A2', string: 6, fret: 7, finger: 1 }] },
    ],
  };
  let save: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    save = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: SongService,
          useValue: {
            getAll: () => [],
            getById: (id: string) => structuredClone([saved, dropD].find((s) => s.id === id)),
            save,
          },
        },
      ],
    });
  });

  async function open(url: string) {
    const harness = await RouterTestingHarness.create();
    return harness.navigateByUrl(url, SongEditorComponent);
  }

  it('should save string, fret and finger with each note', async () => {
    const editor = await open('/songs/new');
    editor.song.title = ' Study ';
    editor.accidental = 'flat';
    editor.addNote({ string: 3, fret: 3 });
    editor.addNote({ string: 6, fret: 0 });
    editor.song.sections[0].notes[0].finger = 4;

    editor.save();

    const song: Song = save.mock.calls[0][0];
    expect(song.title).toBe('Study');
    expect(song.sections[0].notes).toEqual([
      expect.objectContaining({ name: 'Bb3', string: 3, fret: 3, finger: 4 }),
      expect.objectContaining({ name: 'E2', string: 6, fret: 0, finger: 0 }),
    ]);
  });

  it('should not save without a title', async () => {
    const editor = await open('/songs/new');
    editor.song.title = '  ';
    editor.save();
    expect(save).not.toHaveBeenCalled();
  });

  it('should add notes to the selected section', async () => {
    const editor = await open('/songs/new');
    editor.addSection();
    editor.addNote({ string: 1, fret: 1 });
    expect(editor.song.sections.map((s) => s.notes.length)).toEqual([0, 1]);
  });

  it('should keep chords intact when notes are removed or moved', async () => {
    const editor = await open('/songs/new');
    const [section] = editor.song.sections;
    [6, 4, 3, 1].forEach((string) => editor.addNote({ string, fret: 0 }));
    const [first, second, third] = section.notes;
    second.withPrevious = third.withPrevious = true; // chord: 6 4 3, then 1
    const flags = () => section.notes.map((n) => `${n.string}${n.withPrevious ? '+' : ''}`);
    const move = (previousIndex: number, currentIndex: number) =>
      editor.moveNote(section, { previousIndex, currentIndex } as CdkDragDrop<unknown>);

    move(3, 1);
    expect(flags()).toEqual(['6', '1+', '4+', '3+']);
    move(1, 3);
    expect(flags()).toEqual(['6', '4+', '3+', '1']);
    editor.removeNote(section, first);
    expect(flags()).toEqual(['4', '3+', '1']);
  });

  it('should move a note to another string', async () => {
    const editor = await open('/songs/abc/edit');
    const [note] = editor.song.sections[0].notes; // G#4 on string 1, fret 4, finger 2
    editor.moveToString(note, 2);
    expect(note).toMatchObject({ string: 2, fret: 9, finger: 2 });
  });

  it('should offer positions in the tuning of the song', async () => {
    const dropD = await open('/songs/dropD/edit');
    const [low] = dropD.song.sections[0].notes; // A2 with string 6 tuned to D
    expect(dropD.positions(low)).toEqual([{ string: 5, fret: 0 }, { string: 6, fret: 7 }]);
    dropD.moveToString(low, 5);
    expect(low).toMatchObject({ string: 5, fret: 0, finger: 0 });
    dropD.moveToString(low, 6);
    expect(low.finger).toBeUndefined();
  });

  it('should load an existing song and keep its id', async () => {
    const editor = await open('/songs/abc/edit');
    expect(editor.song).toEqual(saved);
    editor.save();
    expect(save.mock.calls[0][0].id).toBe('abc');
  });

  it('should go back to the list when the song does not exist', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/songs/missing/edit');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/songs');
  });
});
