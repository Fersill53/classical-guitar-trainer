import { Routes } from '@angular/router';
import { SongListComponent } from './songs/song-list/song-list.component';
import { SongEditorComponent } from './songs/song-editor/song-editor';
import { SongViewerComponent } from './songs/song-viewer/song-viewer';

export const routes: Routes = [
    { path: '', redirectTo: 'songs', pathMatch: 'full' },
    { path: 'songs', component: SongListComponent },
    { path: 'songs/new', component: SongEditorComponent },
    { path: 'songs/:id', component: SongViewerComponent },
];
