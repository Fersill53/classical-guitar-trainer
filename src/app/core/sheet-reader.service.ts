import { Injectable } from '@angular/core';

import { ImportedScore } from './arrange';
import { PageReading, toScore } from './picture-score';

const maxEdge = 2576; // Claude scales bigger pictures down anyway
const maxPictureSize = 3.5 * 1024 * 1024; // bigger ones are compressed to stay within Claude's limit
const maxFileSize = 20 * 1024 * 1024;

/** Reads the notes from pictures and PDFs, with the help of the server in the server folder. */
@Injectable({ providedIn: 'root' })
export class SheetReaderService {
  /** Reads the pages of one song. Rejects with a message that can be shown to the user. */
  async read(files: File[], onPage: (page: number) => void): Promise<ImportedScore> {
    const pages: PageReading[] = [];
    for (const [i, file] of files.entries()) {
      onPage(i + 1);
      pages.push(await this.readPage(file));
    }
    return toScore(pages);
  }

  private async readPage(file: File): Promise<PageReading> {
    const page = file.type === 'application/pdf' ? file : await shrink(file);
    if (page.size > maxFileSize) throw new Error(`"${file.name}" is too big to read.`);
    const body = JSON.stringify({ mediaType: page.type, data: await toBase64(page) });

    const response = await fetch('/api/read-sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    }).catch(() => undefined);

    // Without the server, something else answers: an empty error or the page of the app itself
    const answer = await response?.json().catch(() => undefined);
    if (response?.ok && answer) return answer;
    throw new Error(
      answer?.error ??
        'Picture reading isn\'t running. Start it with "npm run server", then try again.',
    );
  }
}

/** Phone photos are far bigger than needed, which makes them slow to send. */
async function shrink(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error(`Can't open "${file.name}". The file may be damaged.`);
  });
  const scale = Math.min(1, maxEdge / Math.max(picture.width, picture.height));
  if (scale === 1 && file.size <= maxPictureSize) {
    picture.close();
    return file;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = 'white'; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(`Can't open "${file.name}".`))),
      'image/jpeg',
      0.92,
    ),
  );
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(new Error("Couldn't open the file."));
    reader.readAsDataURL(blob);
  });
}
