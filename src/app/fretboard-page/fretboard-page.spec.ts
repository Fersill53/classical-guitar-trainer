import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FretboardPage } from './fretboard-page.component';

describe('FretboardPage', () => {
  let component: FretboardPage;
  let fixture: ComponentFixture<FretboardPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FretboardPage]
    })
    .compileComponents();

    fixture = TestBed.createComponent(FretboardPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
