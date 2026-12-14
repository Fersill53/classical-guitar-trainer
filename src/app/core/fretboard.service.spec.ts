import { FretboardService } from './fretboard.service';

describe('FretboardService', () => {
  const service = new FretboardService();

  it('should name the open strings, 1 (high E) to 6 (low E)', () => {
    const open = [1, 2, 3, 4, 5, 6].map((string) => service.getNoteAt(string, 0));
    expect(open).toEqual(['E4', 'B3', 'G3', 'D3', 'A2', 'E2']);
  });

  it('should move up an octave at C', () => {
    expect(service.getNoteAt(2, 1)).toBe('C4');
    expect(service.getNoteAt(1, 12)).toBe('E5');
  });

  it('should spell accidentals as sharps or flats', () => {
    expect(service.getNoteAt(3, 3)).toBe('A#3');
    expect(service.getNoteAt(3, 3, 'flat')).toBe('Bb3');
  });

  it('should match different spellings of the same pitch', () => {
    expect(service.isSamePitch('A#3', 'Bb3')).toBe(true);
    expect(service.isSamePitch('Cb4', 'B3')).toBe(true);
    expect(service.isSamePitch('Bb3', 'Bb4')).toBe(false);
  });

  it('should respell accidentals and leave naturals alone', () => {
    expect(service.respell('A#3')).toBe('Bb3');
    expect(service.respell('Bb3')).toBe('A#3');
    expect(service.respell('B3')).toBe('B3');
  });
});
