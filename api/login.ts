import {getAppPassword, json, passwordMatches, sessionCookie} from '../server/auth.js';

export async function POST(request: Request): Promise<Response> {
  if (!getAppPassword()) {
    return json({error: 'Chưa đặt APP_PASSWORD trong Environment Variables của Vercel.'}, 500);
  }
  let password = '';
  try {
    const body = (await request.json()) as {password?: unknown};
    password = typeof body.password === 'string' ? body.password : '';
  } catch {
    return json({error: 'Thiếu mật khẩu.'}, 400);
  }
  if (!passwordMatches(password)) {
    // Chậm lại một chút để đoán mò tốn thời gian hơn.
    await new Promise((resolve) => setTimeout(resolve, 600));
    return json({error: 'Sai mật khẩu.'}, 401);
  }
  return json({ok: true}, 200, {'set-cookie': sessionCookie()});
}
