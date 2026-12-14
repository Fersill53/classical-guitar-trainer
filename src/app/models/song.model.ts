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

/** Left-hand finger: 0 = open string, 1 = index … 4 = little finger. */
export type Finger = 0 | 1 | 2 | 3 | 4;

export interface Note {
  id: string;
  name: string; // e.g., "C4", "G#3", "Bb3"
  string: number; // 1 = high E … 6 = low E
  fret: number; // 0 = open string
  finger?: Finger; // left out until a finger is chosen
}