export interface Song {
  id: string;
  title: string;
  composer?: string;
  sections: SongSection[];
}

export interface SongSection {
  id: string;
  name: string;
  notes: Note[];
}

export interface Note {
  id: string;
  name: string; // e.g., "C4", "G#3"
}