import { Component, Input, Output, EventEmitter } from '@angular/core';
import { NgFor, NgClass, NgIf } from '@angular/common';
import { FretboardService } from '../core/fretboard.service';

@Component({
  selector: 'app-fretboard',
  standalone: true,
  imports: [NgFor, NgClass, NgIf],
  templateUrl: './fretboard.component.html',
  styleUrls: ['./fretboard.component.scss'],
})
export class FretboardComponent {
  @Input() highlightNote?: string;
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

  select(string: number, fret: number) {
    this.positionSelected.emit({ string, fret });
  }
}