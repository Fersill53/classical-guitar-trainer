import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { App } from './app';
import { routes } from './app.routes';
import { FretboardPageComponent } from './fretboard-page/fretboard-page.component';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('should render the layout', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.topbar')?.textContent).toContain('Classical Guitar Trainer');
  });

  it('should route /fretboard to the fretboard page', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/fretboard', FretboardPageComponent);
  });
});
