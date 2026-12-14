import type Anthropic from '@anthropic-ai/sdk';

export const mediaTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
] as const;

/** One picture or PDF, base64 encoded. */
export interface Page {
  mediaType: (typeof mediaTypes)[number];
  data: string;
}

/** A problem with a message that can be shown to the user. */
export class ReadError extends Error {}

const prompt = `Transcribe this classical guitar music. The result is used to teach someone the piece note by note, so every pitch must be right. Read each note from its exact line or space, not from what you would expect to come next, and don't rely on recognising the piece.

Go through every measure in order, including empty ones and ones that look like repeats of earlier measures. Write out printed notes once; don't expand repeat signs.

Each measure has one or more voices. Notes with stems up and notes with stems down are usually separate voices that each fill the measure. A voice is a list of events separated by spaces. An event is NOTES/LENGTH:

- NOTES is r for a rest, or one or more notes joined with + when they are a chord.
- LENGTH is 1, 2, 4, 8, 16 or 32 (whole to thirty-second), followed by . if dotted, or t if it is in a triplet. Use g for a grace note.
- A note is its pitch as written on the staff, such as E4 for the bottom line of the treble clef, E5 for the top space and C4 for the first ledger line below. Guitar sounds an octave lower than written; give the written pitch and don't adjust for that, even if there is a small 8 under the clef.
- Put # or b on every altered note, including ones altered by the key signature or by an accidental earlier in the same measure. Write naturals without a sign.
- Put ~ before a note that is tied to the same note before it and so isn't plucked again.
- After the pitch, add what is printed for that note, in this order: @ and the string number (1 is high E, often a circled number), : and the fret, = and the left-hand finger 1 to 4. Leave out anything that isn't printed; never guess it. Right-hand letters (p i m a) are not fingers.
- If there is only tablature, leave the pitch out and give string and fret: @6:3. If there is a staff with tablature below it, transcribe the music once, with pitches from the staff and strings and frets from the tablature.

Examples: "E4/8 E5/8 G#4/8 E5/8 B4/8 E5/8", "E3/2.", "r/4 C5@2:1=1/4 B4/4", "E4+G#4+B4+E5/2".

For each measure also give the time signature when it is printed at that measure, and the rehearsal mark or section heading when there is one.

Check that each voice adds up to the time signature. If it doesn't, look again, and if the page really is printed that way, transcribe what is printed. In "uncertain", list in plain words what the reader should compare with the page, with the measure number: notes that are blurred, cut off or ambiguous. Leave it empty if everything is clear.

If there is no readable music, return no measures.`;

const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] };

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'composer', 'tuning', 'measures', 'uncertain'],
  properties: {
    title: { ...nullableString, description: 'As printed on the page' },
    composer: { ...nullableString, description: 'As printed on the page' },
    tuning: {
      anyOf: [{ type: 'array', items: { type: 'string' } }, { type: 'null' }],
      description:
        'Only if a non-standard tuning is printed: the sounding pitch of all six open strings, string 1 first. Drop D is ["E4","B3","G3","D3","A2","D2"].',
    },
    measures: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['time', 'section', 'voices'],
        properties: {
          time: { ...nullableString, description: 'Such as 3/4' },
          section: nullableString,
          voices: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    uncertain: { type: 'array', items: { type: 'string' } },
  },
};

/** Asks Claude to transcribe one page. Returns JSON in the shape of the schema above. */
export async function readSheet(
  client: Anthropic,
  page: Page,
  signal?: AbortSignal,
): Promise<unknown> {
  const { mediaType, data } = page;
  const file: Anthropic.Beta.BetaContentBlockParam =
    mediaType === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: mediaType, data } }
      : { type: 'image', source: { type: 'base64', media_type: mediaType, data } };

  const message = await client.beta.messages
    .stream(
      {
        model: 'claude-opus-5-5',
        max_tokens: 64000,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'high', format: { type: 'json_schema', schema } },
        // If a safety filter declines by mistake, another model answers instead
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: [{ role: 'user', content: [file, { type: 'text', text: prompt }] }],
      },
      { signal },
    )
    .finalMessage();

  const { input_tokens, output_tokens } = message.usage;
  console.log(`Read a page: ${input_tokens} tokens in, ${output_tokens} out (${message.model})`);

  if (message.stop_reason === 'refusal') throw new ReadError("Claude couldn't read this page.");
  if (message.stop_reason === 'max_tokens') {
    throw new ReadError('This file is too long to read at once. Upload it in smaller parts.');
  }

  const text = message.content.flatMap((block) => (block.type === 'text' ? [block.text] : []));
  return JSON.parse(text.join(''));
}
