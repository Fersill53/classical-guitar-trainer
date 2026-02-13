import { Injectable } from '@angular/core';
import { Song } from '../models/song.model';

@Injectable({ providedIn: 'root' })
export class SongService {
  private storageKey = 'guitar_songs';

  getAll(): Song[] {
    return JSON.parse(localStorage.getItem(this.storageKey) || '[]');
  }

  getById(id: string): Song | undefined {
    return this.getAll().find(s => s.id === id);
  }

  save(song: Song) {
    const songs = this.getAll();
    const index = songs.findIndex(s => s.id === song.id);

    if (index >= 0) {
      songs[index] = song;
    } else {
      songs.push(song);
    }

    localStorage.setItem(this.storageKey, JSON.stringify(songs));
  }

  delete(id: string) {
    const songs = this.getAll().filter(s => s.id !== id);
    localStorage.setItem(this.storageKey, JSON.stringify(songs));
  }
}