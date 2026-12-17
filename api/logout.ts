import {clearedCookie, json} from '../server/auth.js';

export async function POST(): Promise<Response> {
  return json({ok: true}, 200, {'set-cookie': clearedCookie()});
}
