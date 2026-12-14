import { Component } from '@angular/core';
import { NgFor, NgIf } from '@angular/common'
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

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

  constructor(
    private songService: SongService,
    private router: Router
  ) {}

  ngOnInit() {
    this.songs = this.songService.getAll();
  }

  openSong(song: Song) {
    this.router.navigate(['/songs', song.id]);
  }

  deleteSong( song: Song) {
    this.songService.delete(song.id);
    this.songs = this.songService.getAll()
  }

}
