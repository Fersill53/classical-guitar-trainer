/** Reads one file from a ZIP archive, or returns undefined when it isn't in there. */
export async function unzip(
  zip: Uint8Array<ArrayBuffer>,
  path: string,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);

  // The end record is the last thing in the file, followed only by an optional comment
  let end = zip.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Not a ZIP file');

  const count = view.getUint16(end + 10, true);
  let entry = view.getUint32(end + 16, true);

  for (let i = 0; i < count; i++) {
    const nameLength = view.getUint16(entry + 28, true);
    const name = new TextDecoder().decode(zip.subarray(entry + 46, entry + 46 + nameLength));

    if (name === path) {
      const method = view.getUint16(entry + 10, true);
      const size = view.getUint32(entry + 20, true);
      const header = view.getUint32(entry + 42, true);
      const start =
        header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
      const data = zip.slice(start, start + size);

      if (method === 0) return data; // stored without compression
      const inflated = new Response(data).body!.pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(inflated).arrayBuffer());
    }

    entry += 46 + nameLength + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true);
  }
  return undefined;
}
