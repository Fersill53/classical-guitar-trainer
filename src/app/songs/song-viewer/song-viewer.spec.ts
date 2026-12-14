import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from '../../app.routes';
import { SheetReaderService } from '../../core/sheet-reader.service';
import { Sheet, SheetService } from '../../core/sheet.service';
import { SongService } from '../../core/song.service';
import { Song } from '../../models/song.model';

describe('SongViewerComponent', () => {
  const songs: Song[] = [
    {
      id: 'abc',
      title: 'Lagrima',
      sections: [
        { id: 's1', name: 'A', notes: [{ id: 'n1', name: 'E4', string: 1, fret: 0, finger: 0 }] },
        { id: 's2', name: 'Empty', notes: [] },
        {
          id: 's3',
          name: 'B',
          notes: [
            { id: 'n2', name: 'Bb3', string: 3, fret: 3, finger: 4 },
            { id: 'n3', name: 'A2', string: 6, fret: 5 },
          ],
        },
      ],
    },
    { id: 'blank', title: 'Blank', sections: [] },
    {
      id: 'chords',
      title: 'Chords',
      sections: [
        {
          id: 's1',
          name: 'A',
          notes: [
            { id: 'n1', name: 'E2', string: 6, fret: 0, finger: 0 },
            { id: 'n2', name: 'G#5', string: 1, fret: 16, finger: 4, withPrevious: true },
            { id: 'n3', name: 'E4', string: 1, fret: 0, finger: 0 },
          ],
        },
      ],
    },
  ];

  let sheets: Sheet[];
  const save = vi.fn();
  const read = vi.fn();
  const score = {
    title: 'Adelita',
    composer: 'Tárrega',
    sections: [
      { id: 'r1', name: 'Start', notes: [{ id: 'm1', name: 'G4', string: 1, fret: 3 }] },
    ],
    notices: ['Compare them with the page.'],
  };

  beforeEach(() => {
    sheets = [];
    save.mockReset();
    read.mockReset().mockResolvedValue(score);
    // jsdom has no object URLs
    URL.createObjectURL = vi.fn((file: File) => `blob:${file.name}`) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: SongService,
          useValue: {
            getAll: () => [],
            getById: (id: string) => structuredClone(songs.find((s) => s.id === id)),
            save,
          },
        },
        { provide: SheetReaderService, useValue: { read } },
        {
          provide: SheetService,
          useValue: {
            accept: '',
            getForSong: async () => sheets,
            delete: async (id: number) => (sheets = sheets.filter((s) => s.id !== id)),
          },
        },
      ],
    });
  });

  async function open(url: string) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    const element = harness.routeNativeElement!;
    return {
      element,
      text: () => element.querySelector('.current')!.textContent!.replace(/\s+/g, ' ').trim(),
      buttons: () => [...element.querySelectorAll<HTMLButtonElement>('.player button')],
      stable: () => harness.fixture.whenStable(),
    };
  }

  it('should step through the notes across sections', async () => {
    const { text, buttons, stable } = await open('/songs/abc');
    const [previous, next] = buttons();
    expect(text()).toContain('E4');
    expect(text()).toContain('String 1, open');
    expect(previous.disabled).toBe(true);

    next.click();
    await stable();
    expect(text()).toContain('Bb3');
    expect(text()).toContain('String 3, fret 3, finger 4');

    next.click();
    await stable();
    expect(text()).toContain('Step 3 of 3');
    expect(next.disabled).toBe(true);
  });

  it('should mark only the exact position, with its finger', async () => {
    const { element, buttons, stable } = await open('/songs/abc');
    buttons()[1].click();
    await stable();

    const markers = element.querySelectorAll('.marker');
    expect(markers.length).toBe(1);
    expect(markers[0].textContent).toBe('4');
    const row = element.querySelectorAll('.string-row')[2];
    expect(row.querySelectorAll('.fret')[3].contains(markers[0])).toBe(true);
  });

  it('should step with the arrow keys and stop at the ends', async () => {
    const { text, stable } = await open('/songs/abc');
    const press = async (key: string) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      await stable();
    };

    await press('ArrowLeft');
    expect(text()).toContain('Step 1 of 3');
    for (let i = 0; i < 4; i++) await press('ArrowRight');
    expect(text()).toContain('Step 3 of 3');
  });

  it('should show a chord as one step, on a fretboard long enough for it', async () => {
    const { element, text, buttons, stable } = await open('/songs/chords');
    expect(text()).toContain('E2 G#5');
    expect(text()).toContain('2 notes together');
    expect(text()).toContain('Step 1 of 2');
    expect([...element.querySelectorAll('.marker')].map((m) => m.textContent)).toEqual(['4', '0']);
    expect(element.querySelectorAll('.fret-number').length).toBe(17);

    buttons()[1].click();
    await stable();
    expect(element.querySelectorAll('.marker').length).toBe(1);
  });

  it('should jump to a clicked note', async () => {
    const { element, text, stable } = await open('/songs/abc');
    element.querySelectorAll<HTMLElement>('.note')[2].click();
    await stable();
    expect(text()).toContain('A2');
  });

  it('should explain when a song has no notes', async () => {
    const { element } = await open('/songs/blank');
    expect(element.textContent).toContain('This song has no notes yet');
  });

  it('should show uploaded pictures and PDFs, and remove them', async () => {
    const pdf = { type: 'application/pdf' };
    sheets = [
      { id: 1, songId: 'blank', file: new File(['a'], 'one.png', { type: 'image/png' }) },
      { id: 2, songId: 'blank', file: new File(['b'], 'two.pdf', pdf) },
    ];
    const { element, stable } = await open('/songs/blank');
    await stable();
    expect(element.querySelector('img')?.getAttribute('src')).toBe('blob:one.png');
    expect(element.querySelector('iframe')?.getAttribute('src')).toBe('blob:two.pdf');

    element.querySelector<HTMLElement>('[aria-label="Remove one.png"]')!.click();
    await new Promise((resolve) => setTimeout(resolve));
    await stable();
    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('iframe')).not.toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:one.png');
  });

  const page = () => ({
    id: 1,
    songId: 'blank',
    file: new File(['a'], 'one.png', { type: 'image/png' }),
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const readButton = (element: HTMLElement) =>
    [...element.querySelectorAll('button')].find((b) => b.textContent!.includes('Read notes'))!;

  it('should read the notes of a picture when asked', async () => {
    sheets = [page()];
    const { element, text, stable } = await open('/songs/blank');
    await stable();
    readButton(element).click();
    await settle();
    await stable();

    expect(text()).toContain('G4');
    expect(element.textContent).toContain('Compare them with the page.');
    // The title is the user's own, so only the missing composer is filled in
    expect(save).toHaveBeenCalledExactlyOnceWith({
      ...songs[1],
      composer: 'Tárrega',
      sections: score.sections,
    });
  });

  it('should show why reading failed and keep the song as it was', async () => {
    read.mockRejectedValue(new Error('No API key'));
    sheets = [page()];
    const { element, stable } = await open('/songs/blank');
    await stable();
    readButton(element).click();
    await settle();
    await stable();

    expect(element.querySelector('[role=alert]')!.textContent).toBe('No API key');
    expect(readButton(element).disabled).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it('should ask before replacing notes', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    sheets = [page()];
    const { element, stable } = await open('/songs/abc');
    await stable();
    readButton(element).click();
    await settle();

    expect(confirm).toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('should read by itself after an upload, but not again after a refresh', async () => {
    sheets = [page()];
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const state = { notices: [], readNotes: true };

    // The first navigation of the app is what a refresh looks like
    await router.navigate(['/songs', 'blank'], { state });
    await settle();
    expect(read).not.toHaveBeenCalled();

    await router.navigate(['/songs']);
    await router.navigate(['/songs', 'blank'], { state });
    await settle();
    await harness.fixture.whenStable();
    expect(read).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].title).toBe('Adelita');
  });

  it('should go back to the list when the song does not exist', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/songs/missing');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/songs');
  });
});
