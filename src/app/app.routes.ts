import { Routes } from '@angular/router';
import { FretboardPageComponent } from './fretboard-page/fretboard-page.component';
import { SongListComponent } from './songs/song-list/song-list.component';
import { SongViewerComponent } from './songs/song-viewer/song-viewer';

// Loaded on demand: the editor pulls in the form and drag-and-drop code
const songEditor = () =>
    import('./songs/song-editor/song-editor').then((m) => m.SongEditorComponent);

export const routes: Routes = [
    { path: '', redirectTo: 'songs', pathMatch: 'full' },
    { path: 'songs', component: SongListComponent },
    { path: 'songs/new', loadComponent: songEditor },
    { path: 'songs/:id', component: SongViewerComponent },
    { path: 'songs/:id/edit', loadComponent: songEditor },
    { path: 'fretboard', component: FretboardPageComponent },
];
