import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FretboardPageComponent } from './fretboard-page.component';

describe('FretboardPageComponent', () => {
  let component: FretboardPageComponent;
  let fixture: ComponentFixture<FretboardPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FretboardPageComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(FretboardPageComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
