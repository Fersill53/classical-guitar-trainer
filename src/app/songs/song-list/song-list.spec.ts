import '../../../testing/file-array-buffer';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SheetService } from '../../core/sheet.service';
import { SongService } from '../../core/song.service';
import { Song } from '../../models/song.model';
import { SongListComponent } from './song-list.component';

describe('SongListComponent', () => {
  const song: Song = { id: 'abc', title: 'Lagrima', sections: [] };
  const save = vi.fn();
  const addSheets = vi.fn();
  const deleteSheets = vi.fn();
  let component: SongListComponent;
  let fixture: ComponentFixture<SongListComponent>;

  beforeEach(async () => {
    save.mockReset();
    addSheets.mockReset().mockResolvedValue(undefined);
    deleteSheets.mockReset().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [SongListComponent],
      providers: [
        provideRouter([]),
        { provide: SongService, useValue: { getAll: () => [song], delete: () => {}, save } },
        {
          provide: SheetService,
          useValue: {
            accept: '',
            isSupported: (file: File) => file.name.endsWith('.png'),
            add: addSheets,
            deleteForSong: deleteSheets,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SongListComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should navigate to the song when Open is clicked', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const open = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.song-card button',
    )!;

    open.click();

    expect(navigate).toHaveBeenCalledWith(['/songs', 'abc']);
  });

  function choose(...files: File[]) {
    return component.upload({ files, value: '' } as unknown as HTMLInputElement);
  }

  it('should turn uploaded files into a song and open it', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const pages = [new File(['1'], 'Adelita p.1.png'), new File(['2'], 'page 2.png')];

    await choose(...pages);

    const created: Song = save.mock.calls[0][0];
    expect(created.title).toBe('Adelita p.1');
    expect(addSheets).toHaveBeenCalledWith(created.id, pages);
    expect(navigate).toHaveBeenCalledWith(['/songs', created.id], {
      state: { notices: [], readNotes: true },
    });
  });

  it('should show why an upload failed and not create a song', async () => {
    addSheets.mockRejectedValue(new Error('Storage is full'));

    await choose(new File(['x'], 'song.png'));
    await fixture.whenStable();

    expect(save).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toBe('Storage is full');
  });

  it('should refuse other files before saving anything', async () => {
    await choose(new File(['x'], 'song.png'), new File(['x'], 'song.mid'));

    expect(addSheets).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(component.uploadError()).toContain('Can\'t open "song.mid"');
  });

  it('should import the notes of a MusicXML file and keep pictures with it', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const xml = `<score-partwise><part id="P1"><measure><note>
      <pitch><step>E</step><octave>5</octave></pitch></note></measure></part></score-partwise>`;
    const picture = new File(['1'], 'page.png');

    await choose(new File([xml], 'Study.musicxml'), picture);

    const created: Song = save.mock.calls[0][0];
    expect(created.title).toBe('Study');
    expect(created.sections[0].notes[0]).toMatchObject({ name: 'E4', string: 1, fret: 0 });
    expect(addSheets).toHaveBeenCalledWith(created.id, [picture]);
    expect(navigate.mock.calls[0][1]?.state?.['notices'][0]).toContain('octave lower');
    expect(navigate.mock.calls[0][1]?.state?.['readNotes']).toBe(false);
  });

  it('should delete the files together with the song', () => {
    component.deleteSong(song);
    expect(deleteSheets).toHaveBeenCalledWith('abc');
  });
});
