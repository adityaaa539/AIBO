import { createHandler } from '../src/handler.js';
import { fetchAreaMap, fetchLoop } from '../src/heigit.js';

export const config = { maxDuration: 60 };

const key = () => {
  const value = process.env.HEIGIT_API_KEY;
  if (!value) throw new Error('HEIGIT_API_KEY is not set');
  return value;
};

export const POST = createHandler({
  fetchLoop: async (request) => fetchLoop(request, { key: key() }),
  fetchAreaMap: async (lines) => fetchAreaMap(lines, { key: key() }),
});
