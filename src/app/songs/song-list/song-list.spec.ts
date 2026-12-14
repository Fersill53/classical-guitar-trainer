import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SongService } from '../../core/song.service';
import { Song } from '../../models/song.model';
import { SongListComponent } from './song-list.component';

describe('SongListComponent', () => {
  const song: Song = { id: 'abc', title: 'Lagrima', sections: [] };
  let component: SongListComponent;
  let fixture: ComponentFixture<SongListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SongListComponent],
      providers: [
        provideRouter([]),
        { provide: SongService, useValue: { getAll: () => [song], delete: () => {} } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SongListComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should navigate to the song when Open is clicked', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const open = (fixture.nativeElement as HTMLElement).querySelector('button')!;

    open.click();

    expect(navigate).toHaveBeenCalledWith(['/songs', 'abc']);
  });
});
