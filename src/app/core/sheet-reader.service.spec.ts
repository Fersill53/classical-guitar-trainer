import { SheetReaderService } from './sheet-reader.service';

describe('SheetReaderService', () => {
  const pdf = (name: string) => new File([name], name, { type: 'application/pdf' });
  const reading = (voice: string) => ({
    title: null,
    composer: null,
    tuning: null,
    measures: [{ time: null, section: null, voices: [voice] }],
    uncertain: [],
  });
  const answer = (body: string, status = 200) => Promise.resolve(new Response(body, { status }));
  const service = new SheetReaderService();
  const fetch = vi.fn();

  beforeEach(() => {
    fetch.mockReset();
    vi.stubGlobal('fetch', fetch);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('should read the pages one after the other and join them', async () => {
    fetch
      .mockReturnValueOnce(answer(JSON.stringify(reading('E5/4'))))
      .mockReturnValueOnce(answer(JSON.stringify(reading('G5/4'))));
    const onPage = vi.fn();

    const score = await service.read([pdf('a'), pdf('b')], onPage);

    expect(score.sections.flatMap((s) => s.notes.map((n) => n.name))).toEqual(['E4', 'G4']);
    expect(onPage.mock.calls).toEqual([[1], [2]]);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      mediaType: 'application/pdf',
      data: btoa('a'),
    });
  });

  it('should pass on what the server says went wrong', async () => {
    fetch.mockReturnValue(answer('{"error":"There is no API key."}', 502));
    await expect(service.read([pdf('a')], () => {})).rejects.toThrow('There is no API key.');
  });

  it('should explain how to start the server when it is not running', async () => {
    const answers = [
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => answer('', 500), // the proxy of ng serve
      () => answer('<!doctype html>'), // the app itself
    ];
    for (const reply of answers) {
      fetch.mockImplementation(reply);
      await expect(service.read([pdf('a')], () => {})).rejects.toThrow('npm run server');
    }
  });
});
