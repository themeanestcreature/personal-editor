import {getAppPassword, isSignedIn, json} from '../server/auth.js';

export async function GET(request: Request): Promise<Response> {
  if (!getAppPassword()) {
    return json({signedIn: false, error: 'Chưa đặt APP_PASSWORD trong Environment Variables của Vercel.'}, 500);
  }
  return json({signedIn: isSignedIn(request)}, isSignedIn(request) ? 200 : 401);
}
