import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SheetReaderService } from '../../core/sheet-reader.service';
import { Sheet, SheetService } from '../../core/sheet.service';
import { SongService } from '../../core/song.service';
import { FretboardComponent } from '../../fretboard/fretboard.component';
import { Note, Song, toSteps } from '../../models/song.model';

interface SheetView {
  id: number;
  name: string;
  url: string;
  pdfUrl?: SafeResourceUrl; // only set for PDFs
}

@Component({
  selector: 'app-song-viewer',
  imports: [FretboardComponent, MatButtonModule, MatIconModule, MatProgressBarModule, RouterLink],
  templateUrl: './song-viewer.html',
  styleUrl: './song-viewer.scss',
  host: {
    '(document:keydown.arrowleft)': 'previous()',
    '(document:keydown.arrowright)': 'next()',
  },
})
export class SongViewerComponent {
  protected readonly sheetService = inject(SheetService);
  private readonly sheetReader = inject(SheetReaderService);
  private readonly songService = inject(SongService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  private readonly router = inject(Router);

  readonly song = signal<Song | undefined>(this.songService.getById(this.id));

  readonly sections = computed(
    () =>
      this.song()?.sections.map(({ id, name, notes }) => ({ id, name, steps: toSteps(notes) })) ??
      [],
  );
  /** Every note and chord in playing order, across all sections. */
  readonly steps = computed<Note[][]>(() => this.sections().flatMap((section) => section.steps));
  readonly index = signal(0);
  readonly current = computed<Note[] | undefined>(() => this.steps()[this.index()]);
  readonly lastFret = computed(() =>
    Math.max(
      12,
      ...this.steps()
        .flat()
        .map((note) => note.fret),
    ),
  );

  /** Handed over by the song list after an upload. */
  private readonly navigation = this.router.currentNavigation();
  private readonly upload = this.navigation?.extras.state;
  /** What to check after an import. */
  readonly notices = signal<string[]>(this.upload?.['notices'] ?? []);

  /** Shown while the notes are being read from the pictures. */
  readonly reading = signal('');
  readonly readError = signal('');

  readonly sheets = signal<SheetView[]>([]);
  readonly sheetError = signal('');
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.releaseSheets();
    });

    if (this.song()) {
      this.loadSheets();
      // Refreshing the page or going back brings the state back, but reading again costs money
      const isNew = this.router.navigated && this.navigation?.trigger === 'imperative';
      if (isNew && this.upload?.['readNotes']) this.readNotes(true);
    } else {
      this.router.navigate(['/songs']);
    }
  }

  async addSheets(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ''; // so the same file can be chosen again
    if (files.length === 0) return;

    this.sheetError.set('');
    try {
      await this.sheetService.add(this.id, files);
    } catch (error) {
      this.sheetError.set((error as Error).message);
      return;
    }
    await this.loadSheets();
  }

  async removeSheet(sheet: SheetView) {
    this.sheetError.set('');
    try {
      await this.sheetService.delete(sheet.id);
    } catch {
      this.sheetError.set(`Couldn't remove "${sheet.name}".`);
      return;
    }
    await this.loadSheets();
  }

  /** Reads the notes from the song's pictures. After an upload, the title is read as well. */
  async readNotes(isUpload = false) {
    const before = this.songService.getById(this.id);
    if (!before || this.reading()) return;
    if (
      before.sections.some((section) => section.notes.length > 0) &&
      !confirm("This replaces the song's notes with the ones read from the picture. Continue?")
    ) {
      return;
    }

    this.readError.set('');
    this.reading.set('Reading the notes…');
    try {
      const files = (await this.sheetService.getForSong(this.id)).map((sheet) => sheet.file);
      const score = await this.sheetReader.read(files, (page) => {
        if (files.length > 1) this.reading.set(`Reading page ${page} of ${files.length}…`);
      });

      // Reading takes a while, so the song may have been edited or deleted in the meantime
      const song = this.songService.getById(this.id);
      if (!song) return;
      if (JSON.stringify(song.sections) !== JSON.stringify(before.sections)) {
        throw new Error('The notes were edited while the picture was being read, so they were kept.');
      }

      song.sections = score.sections;
      song.composer ||= score.composer;
      if (isUpload) song.title = score.title ?? song.title;
      this.songService.save(song);

      this.song.set(song);
      this.index.set(0);
      this.notices.set(score.notices);
    } catch (error) {
      this.readError.set((error as Error).message);
    } finally {
      this.reading.set('');
    }
  }

  previous() {
    this.goTo(this.index() - 1);
  }

  next() {
    this.goTo(this.index() + 1);
  }

  select(step: Note[]) {
    this.goTo(this.steps().indexOf(step));
  }

  names(step: Note[]): string {
    return step.map((note) => note.name).join(' ');
  }

  private async loadSheets() {
    let saved: Sheet[];
    try {
      saved = await this.sheetService.getForSong(this.id);
    } catch {
      this.sheetError.set("Couldn't load the sheet music.");
      return;
    }
    if (this.destroyed) return;

    this.releaseSheets();
    this.sheets.set(
      saved.map(({ id, file }) => {
        const url = URL.createObjectURL(file);
        return {
          id,
          name: file.name,
          url,
          // Safe to trust: SheetService only stores images and PDFs, never HTML
          pdfUrl:
            file.type === 'application/pdf'
              ? this.sanitizer.bypassSecurityTrustResourceUrl(url)
              : undefined,
        };
      }),
    );
  }

  /** Object URLs hold the file in memory until they are revoked. */
  private releaseSheets() {
    this.sheets().forEach((sheet) => URL.revokeObjectURL(sheet.url));
  }

  private goTo(index: number) {
    if (index >= 0 && index < this.steps().length) this.index.set(index);
  }
}
