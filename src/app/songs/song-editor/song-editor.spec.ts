import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SongEditorComponent } from './song-editor';

describe('SongEditor', () => {
  let component: SongEditorComponent;
  let fixture: ComponentFixture<SongEditorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SongEditorComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SongEditorComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
