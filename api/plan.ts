// POST /api/plan: nhận khung hình + tiếng của clip, nhờ Gemini lập kế hoạch dựng.
// Phải đăng nhập. Key Gemini chỉ đọc ở đây (biến GEMINI_API_KEY trên Vercel).
import {getAppPassword, isSignedIn, json} from '../server/auth.js';
import {GeminiError, generateJson, getGeminiKey, parseJsonText, type GeminiPart} from '../server/gemini.js';
import {SYSTEM, buildUserText, type PlanRequest} from '../server/prompt.js';

const MAX_FRAMES = 80;

function readRequest(body: unknown): PlanRequest | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const frames = Array.isArray(b.frames) ? b.frames : [];
  if (frames.length === 0 || frames.length > MAX_FRAMES) return null;
  const okFrames = frames.every(
    (f) => f && typeof f === 'object' && typeof (f as {t: unknown}).t === 'number' && typeof (f as {data: unknown}).data === 'string',
  );
  if (!okFrames) return null;
  const pairs = (value: unknown): [number, number][] =>
    Array.isArray(value)
      ? value.filter((p): p is [number, number] => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number').slice(0, 300)
      : [];
  const audio = b.audio as {wav?: unknown; seconds?: unknown} | null | undefined;
  const audioMode = b.audioMode === 'keep' || b.audioMode === 'mute' ? b.audioMode : 'auto';
  return {
    preset: typeof b.preset === 'string' ? b.preset : 'daily-vlog',
    note: typeof b.note === 'string' ? b.note.slice(0, 1000) : '',
    targetSeconds: typeof b.targetSeconds === 'number' && b.targetSeconds > 0 ? Math.min(600, b.targetSeconds) : null,
    duration: typeof b.duration === 'number' ? b.duration : 0,
    width: typeof b.width === 'number' ? b.width : 0,
    height: typeof b.height === 'number' ? b.height : 0,
    aspect: typeof b.aspect === 'string' ? b.aspect.slice(0, 10) : 'goc',
    audioMode,
    frames: frames as {t: number; data: string}[],
    audio:
      audio && typeof audio.wav === 'string' && audio.wav.length > 0
        ? {wav: audio.wav, seconds: typeof audio.seconds === 'number' ? audio.seconds : 0}
        : null,
    silences: pairs(b.silences),
    speechChunks: pairs(b.speechChunks),
  };
}

export async function POST(request: Request): Promise<Response> {
  if (!getAppPassword()) return json({error: 'Chưa đặt APP_PASSWORD trên Vercel.'}, 500);
  if (!isSignedIn(request)) return json({error: 'Bạn cần đăng nhập lại.'}, 401);
  const key = getGeminiKey();
  if (!key) {
    return json({error: 'Chưa có GEMINI_API_KEY trong Environment Variables của Vercel. Thêm vào rồi Redeploy.'}, 500);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({error: 'Gói gửi lên bị hỏng hoặc quá lớn.'}, 400);
  }
  const req = readRequest(body);
  if (!req) return json({error: 'Thiếu khung hình của clip.'}, 400);

  const parts: GeminiPart[] = [{text: buildUserText(req)}];
  for (const frame of req.frames) {
    parts.push({text: `Khung ở giây ${frame.t.toFixed(2)}:`});
    parts.push({inlineData: {mimeType: 'image/jpeg', data: frame.data}});
  }
  if (req.audio && req.audioMode !== 'mute') {
    parts.push({text: `Tiếng của clip (${req.audio.seconds.toFixed(1)} giây đầu, mono):`});
    parts.push({inlineData: {mimeType: 'audio/wav', data: req.audio.wav}});
  }

  try {
    const {model, text} = await generateJson(key, SYSTEM, parts);
    return json({model, plan: parseJsonText(text)});
  } catch (error) {
    if (error instanceof GeminiError) return json({error: error.message}, error.status);
    return json({error: 'Gọi Gemini bị lỗi. Thử lại sau ít phút.'}, 502);
  }
}
