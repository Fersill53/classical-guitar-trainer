import { Component, signal } from '@angular/core';
import { NgFor, NgIf } from '@angular/common'
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

import { SheetService } from '../../core/sheet.service';
import { SongService } from '../../core/song.service';
import { Song } from '../../models/song.model';


@Component({
  selector: 'app-song-list',
  imports: [
    NgFor,
    NgIf,
    MatCardModule,
    MatButtonModule,
    RouterModule,
    MatIconModule
  ],
  templateUrl: './song-list.component.html',
  styleUrl: './song-list.component.scss',
})
export class SongListComponent {
  songs: Song[] = [];
  uploadError = signal('');
  readonly accept: string;

  constructor(
    private songService: SongService,
    private sheets: SheetService,
    private router: Router
  ) {
    this.accept = `${sheets.accept},.musicxml,.xml,.mxl`;
  }

  ngOnInit() {
    this.songs = this.songService.getAll();
  }

  openSong(song: Song) {
    this.router.navigate(['/songs', song.id]);
  }

  deleteSong( song: Song) {
    this.songService.delete(song.id);
    this.songs = this.songService.getAll()
    // The song is already gone; a leftover file is never shown
    this.sheets.deleteForSong(song.id).catch(console.error);
  }

  /**
   * Makes one song from the chosen files and opens it. Pictures and PDFs are kept as pages.
   * The notes come from a MusicXML file, or else the viewer reads them from the pages.
   */
  async upload(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ''; // so the same file can be chosen again
    if (files.length === 0) return;

    this.uploadError.set('');
    try {
      await this.createSong(files);
    } catch (error) {
      this.uploadError.set((error as Error).message);
    }
  }

  private async createSong(files: File[]) {
    // Loaded on demand: most visits don't import anything
    const { importMusicXml, isScore } = await import('../../core/music-xml');

    const scores = files.filter(isScore);
    const pages = files.filter((file) => !isScore(file));
    const unsupported = pages.find((file) => !this.sheets.isSupported(file));
    if (unsupported) {
      throw new Error(
        `Can't open "${unsupported.name}". Choose a MusicXML file, a PDF, or a PNG, JPEG, WebP or GIF picture.`,
      );
    }
    if (scores.length > 1) throw new Error('Choose one MusicXML file at a time.');

    const score = scores.length > 0 ? await importMusicXml(scores[0]) : undefined;
    const song: Song = {
      id: crypto.randomUUID(),
      title: score?.title ?? files[0].name.replace(/\.[^.]+$/, ''),
      composer: score?.composer,
      sections: score?.sections ?? [],
    };

    if (pages.length > 0) await this.sheets.add(song.id, pages);
    this.songService.save(song);
    this.router.navigate(['/songs', song.id], {
      state: { notices: score?.notices ?? [], readNotes: !score },
    });
  }
}
