import { Component, Input, Output, EventEmitter } from '@angular/core';
import { NgFor, NgClass, NgIf } from '@angular/common';
import { FretboardService } from '../core/fretboard.service';
import { Note } from '../models/song.model';

@Component({
  selector: 'app-fretboard',
  standalone: true,
  imports: [NgFor, NgClass, NgIf],
  templateUrl: './fretboard.component.html',
  styleUrls: ['./fretboard.component.scss'],
})
export class FretboardComponent {
  /** Highlights every place this note can be played. */
  @Input() highlightNote?: string;
  /** Marks exact positions, with their finger numbers if they have one. */
  @Input() markers: Pick<Note, 'string' | 'fret' | 'finger'>[] = [];
  @Input() set lastFret(fret: number) {
    this.frets = Array.from({ length: fret + 1 }, (_, i) => i);
  }
  @Output() positionSelected = new EventEmitter<{ string: number; fret: number }>();

  // Standard tab order: high E on top, low E at the bottom
  strings = [1, 2, 3, 4, 5, 6];
  stringLabels = ['e', 'B', 'G', 'D', 'A', 'E'];
  frets = Array.from({ length: 13 }, (_, i) => i);

  constructor(private fb: FretboardService) {}

  isHighlighted(string: number, fret: number): boolean {
    if (!this.highlightNote) return false;
    return this.fb.isSamePitch(this.fb.getNoteAt(string, fret), this.highlightNote);
  }

  markersAt(string: number, fret: number) {
    return this.markers.filter((m) => m.string === string && m.fret === fret);
  }

  select(string: number, fret: number) {
    this.positionSelected.emit({ string, fret });
  }
}