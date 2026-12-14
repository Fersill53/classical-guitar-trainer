import { TestBed } from '@angular/core/testing';

import { FretboardComponent } from './fretboard.component';

describe('FretboardComponent', () => {
  async function render(highlightNote?: string) {
    const fixture = TestBed.createComponent(FretboardComponent);
    fixture.componentRef.setInput('highlightNote', highlightNote);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('should put the high E string on top, like a tab', async () => {
    const { fixture, element } = await render();
    const selected = vi.fn();
    fixture.componentInstance.positionSelected.subscribe(selected);

    const labels = [...element.querySelectorAll('.string-label')].map((l) => l.textContent);
    element.querySelector<HTMLElement>('.fret')!.click();

    expect(labels).toEqual(['e', 'B', 'G', 'D', 'A', 'E']);
    expect(selected).toHaveBeenCalledWith({ string: 1, fret: 0 });
  });

  it('should highlight a note written as a flat', async () => {
    const { element } = await render('Bb3');
    // String 3 fret 3, string 4 fret 8; string 5 would need fret 13
    expect(element.querySelectorAll('.highlight').length).toBe(2);
  });
});
