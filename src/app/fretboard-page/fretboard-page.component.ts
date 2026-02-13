import { Component } from '@angular/core';
import { FretboardComponent } from '../fretboard/fretboard.component';

@Component({
  selector: 'app-fretboard-page',
  standalone: true,
  imports: [FretboardComponent],
  templateUrl: './fretboard-page.component.html',
  styleUrls: ['./fretboard-page.component.scss'],
})
export class FretboardPageComponent {}