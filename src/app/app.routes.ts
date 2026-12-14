import { Routes } from '@angular/router';
import { FretboardPageComponent } from './fretboard-page/fretboard-page.component';
import { SongListComponent } from './songs/song-list/song-list.component';

// Loaded on demand to keep the first page load small
const songEditor = () =>
    import('./songs/song-editor/song-editor').then((m) => m.SongEditorComponent);
const songViewer = () =>
    import('./songs/song-viewer/song-viewer').then((m) => m.SongViewerComponent);

export const routes: Routes = [
    { path: '', redirectTo: 'songs', pathMatch: 'full' },
    { path: 'songs', component: SongListComponent },
    { path: 'songs/new', loadComponent: songEditor },
    { path: 'songs/:id', loadComponent: songViewer },
    { path: 'songs/:id/edit', loadComponent: songEditor },
    { path: 'fretboard', component: FretboardPageComponent },
];
