import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import worker from '../cloudflare-worker.js';

const photo = await readFile(new URL('../public/planner/assets/original.webp', import.meta.url));
const brief = {
  edit: 'Move the desk from left to right.',
  main: { piece: 'desk', from: 'left', to: 'right' },
  en: { layout: ['Move the desk.'], decor: '' },
  fa: { layout: ['میز را جابه‌جا کن.'], decor: '' },
};

test('the Worker reports the daily quota with ideas when the preview fails', async () => {
  let calls = 0;
  const env = {
    AI: {
      async run() {
        if (++calls === 1) return { response: brief };
        throw Object.assign(new Error('Quota exhausted'), { code: 3036 });
      },
    },
    IMAGE_RATE_LIMIT: { limit: async () => ({ success: true }) },
  };
  const request = new Request('https://planner.invalid/api/design?layout=open', {
    method: 'POST', headers: { 'Content-Type': 'image/webp' }, body: photo,
  });
  const result = await worker.fetch(request, env);
  assert.equal(result.status, 429);
  const payload = await result.json();
  assert.equal(payload.code, 'daily_quota_exhausted');
  assert.deepEqual(payload.ideas.en.layout, brief.en.layout);
  assert.deepEqual(payload.ideas.fa.layout, brief.fa.layout);
  assert.equal(calls, 2);
});
