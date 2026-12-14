import { Component, inject } from '@angular/core';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { Accidental, FretboardService } from '../../core/fretboard.service';
import { SongService } from '../../core/song.service';
import { FretboardComponent } from '../../fretboard/fretboard.component';
import { Finger, Note, Song, SongSection } from '../../models/song.model';

@Component({
  selector: 'app-song-editor',
  imports: [
    DragDropModule,
    FormsModule,
    FretboardComponent,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    RouterLink,
  ],
  templateUrl: './song-editor.html',
  styleUrl: './song-editor.scss',
})
export class SongEditorComponent {
  private fretboard = inject(FretboardService);
  private songService = inject(SongService);
  private router = inject(Router);

  readonly isNew: boolean;
  readonly fingers: Finger[] = [1, 2, 3, 4];

  song: Song = { id: crypto.randomUUID(), title: '', sections: [this.newSection(1)] };
  activeSection: SongSection | undefined = this.song.sections[0];
  accidental: Accidental = 'sharp';

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id');
    this.isNew = id === null;
    if (id === null) return;

    const saved = this.songService.getById(id);
    if (saved) {
      this.song = saved;
      this.activeSection = saved.sections[0];
    } else {
      this.router.navigate(['/songs']);
    }
  }

  get canSave(): boolean {
    return this.song.title.trim() !== '';
  }

  addSection() {
    const section = this.newSection(this.song.sections.length + 1);
    this.song.sections.push(section);
    this.activeSection = section;
  }

  removeSection(section: SongSection) {
    this.song.sections = this.song.sections.filter((s) => s !== section);
    if (this.activeSection === section) {
      this.activeSection = this.song.sections.at(-1);
    }
  }

  addNote({ string, fret }: { string: number; fret: number }) {
    this.activeSection?.notes.push({
      id: crypto.randomUUID(),
      name: this.fretboard.getNoteAt(string, fret, this.accidental),
      string,
      fret,
      finger: fret === 0 ? 0 : undefined,
    });
  }

  removeNote(section: SongSection, note: Note) {
    section.notes = section.notes.filter((n) => n !== note);
  }

  moveNote(section: SongSection, event: CdkDragDrop<unknown>) {
    moveItemInArray(section.notes, event.previousIndex, event.currentIndex);
  }

  respelled(note: Note): string {
    return this.fretboard.respell(note.name);
  }

  save() {
    if (!this.canSave) return;

    this.songService.save({
      ...this.song,
      title: this.song.title.trim(),
      composer: this.song.composer?.trim() || undefined,
    });
    this.router.navigate(['/songs']);
  }

  private newSection(number: number): SongSection {
    return { id: crypto.randomUUID(), name: `Section ${number}`, notes: [] };
  }
}
