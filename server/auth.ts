// Đăng nhập bằng một mật khẩu duy nhất (APP_PASSWORD trên Vercel).
// Cookie chỉ chứa một dấu HMAC của mật khẩu, không chứa mật khẩu.
// Mọi hàm /api cần bảo vệ (ví dụ /api/plan gọi Gemini) phải gọi isSignedIn trước.
import {createHash, createHmac, timingSafeEqual} from 'node:crypto';

export const COOKIE_NAME = 'pe_session';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export function getAppPassword(): string | null {
  const value = process.env.APP_PASSWORD;
  return value && value.length > 0 ? value : null;
}

function sessionToken(password: string): string {
  return createHmac('sha256', password).update('personal-editor-session-v1').digest('hex');
}

function sameText(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function passwordMatches(input: string): boolean {
  const password = getAppPassword();
  if (!password) return false;
  return sameText(input, password);
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function isSignedIn(request: Request): boolean {
  const password = getAppPassword();
  if (!password) return false;
  const cookie = readCookie(request, COOKIE_NAME);
  if (!cookie) return false;
  return sameText(cookie, sessionToken(password));
}

export function sessionCookie(): string {
  const password = getAppPassword();
  if (!password) throw new Error('APP_PASSWORD missing');
  return `${COOKIE_NAME}=${sessionToken(password)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE_SECONDS}`;
}

export function clearedCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers},
  });
}
