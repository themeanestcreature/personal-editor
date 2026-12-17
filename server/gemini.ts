// Gọi Gemini bằng REST, chỉ chạy trên server (hàm Vercel). Key không bao giờ ra trình duyệt.
// Model: lấy GEMINI_MODEL nếu Hiền đặt; không thì tự hỏi Google danh sách model
// và chọn bản Flash mới nhất, hết lượt miễn phí thì thử bản kế (Flash-Lite).

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getGeminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY;
  return key && key.length > 0 ? key : null;
}

let cachedCandidates: string[] | null = null;

function version(name: string): number {
  const m = name.match(/gemini-(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

async function modelCandidates(key: string): Promise<string[]> {
  const fromEnv = process.env.GEMINI_MODEL?.trim();
  if (cachedCandidates) return fromEnv ? [fromEnv, ...cachedCandidates.filter((m) => m !== fromEnv)] : cachedCandidates;
  let names: string[] = [];
  try {
    const response = await fetch(`${BASE}/models?pageSize=200`, {headers: {'x-goog-api-key': key}});
    if (response.ok) {
      const body = (await response.json()) as {models?: {name?: string; supportedGenerationMethods?: string[]}[]};
      names = (body.models ?? [])
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => (m.name ?? '').replace(/^models\//, ''))
        .filter(Boolean);
    }
  } catch {
    // mạng lỗi: dùng danh sách dự phòng bên dưới
  }
  const flash = names.filter((n) => /^gemini-\d+(\.\d+)?-flash$/.test(n)).sort((a, b) => version(b) - version(a));
  const lite = names.filter((n) => /^gemini-\d+(\.\d+)?-flash-lite$/.test(n)).sort((a, b) => version(b) - version(a));
  const aliases = ['gemini-flash-latest', 'gemini-flash-lite-latest'].filter((a) => names.includes(a));
  let list = [...flash.slice(0, 2), ...aliases, ...lite.slice(0, 1)];
  if (list.length === 0) list = ['gemini-flash-latest', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'];
  cachedCandidates = [...new Set(list)];
  return fromEnv ? [fromEnv, ...cachedCandidates.filter((m) => m !== fromEnv)] : cachedCandidates;
}

export type GeminiPart = {text: string} | {inlineData: {mimeType: string; data: string}};

export async function generateJson(key: string, system: string, parts: GeminiPart[]): Promise<{model: string; text: string}> {
  const candidates = await modelCandidates(key);
  let lastError: GeminiError | null = null;
  for (const model of candidates) {
    const response = await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {'content-type': 'application/json', 'x-goog-api-key': key},
      body: JSON.stringify({
        systemInstruction: {parts: [{text: system}]},
        contents: [{role: 'user', parts}],
        generationConfig: {responseMimeType: 'application/json', temperature: 0.9},
      }),
    });
    if (response.ok) {
      const body = (await response.json()) as {
        candidates?: {content?: {parts?: {text?: string; thought?: boolean}[]}; finishReason?: string}[];
        promptFeedback?: {blockReason?: string};
      };
      const text = (body.candidates?.[0]?.content?.parts ?? [])
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('');
      if (!text) {
        const reason = body.promptFeedback?.blockReason ?? body.candidates?.[0]?.finishReason ?? 'không rõ';
        throw new GeminiError(`Gemini không trả kế hoạch (lý do: ${reason}). Thử lại hoặc đổi clip.`, 502);
      }
      return {model, text};
    }
    const detail = await response.text().catch(() => '');
    if (response.status === 400 && /API key/i.test(detail)) {
      throw new GeminiError('GEMINI_API_KEY trên Vercel không đúng. Kiểm lại key trong Google AI Studio.', 500);
    }
    if (response.status === 403) {
      throw new GeminiError('Google từ chối key này (403). Kiểm key trong Google AI Studio.', 500);
    }
    if (response.status === 404 || response.status === 429 || response.status >= 500) {
      lastError = new GeminiError(
        response.status === 429
          ? 'Hết lượt Gemini miễn phí lúc này. Đợi một lát rồi bấm Dựng video lại.'
          : `Gemini đang lỗi (${response.status}). Thử lại sau ít phút.`,
        response.status === 429 ? 429 : 502,
      );
      if (response.status === 404) cachedCandidates = cachedCandidates?.filter((m) => m !== model) ?? null;
      continue;
    }
    throw new GeminiError(`Gemini báo lỗi ${response.status}: ${detail.slice(0, 300)}`, 502);
  }
  throw lastError ?? new GeminiError('Không gọi được model Gemini nào.', 502);
}

export function parseJsonText(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new GeminiError('Gemini trả kế hoạch sai định dạng. Bấm Dựng video lại.', 502);
  }
}
