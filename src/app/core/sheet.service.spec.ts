import { SheetService } from './sheet.service';

describe('SheetService', () => {
  it('should refuse files that are not pictures or PDFs', async () => {
    const html = new File(['<script></script>'], 'song.html', { type: 'text/html' });
    await expect(new SheetService().add('abc', [html])).rejects.toThrow('Can\'t open "song.html"');
  });
});
