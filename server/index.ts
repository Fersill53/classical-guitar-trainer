import Anthropic from '@anthropic-ai/sdk';

import { createApp } from './app.ts';

const port = 3333; // also in proxy.conf.json

// Uses ANTHROPIC_API_KEY, which `npm run server` loads from the .env file
createApp(new Anthropic()).listen(port, '127.0.0.1', () => {
  console.log(`Picture reading is ready on port ${port}. Keep this window open.`);
});
