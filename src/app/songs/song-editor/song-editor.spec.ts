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
            getById: (id: string) => (id === 'abc' ? structuredClone(saved) : undefined),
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
