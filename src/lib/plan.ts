// Kế hoạch dựng Gemini trả về, và cách code biến nó thành dòng thời gian Remotion.
// Gemini chỉ chọn đoạn, điểm mặt, caption. Luật cứng (1 dòng, tối đa 10 chữ,
// cắt khoảng 3 giây, zoom cả khung) do code ở đây giữ, không để AI tự quyết.

export type Segment = {start: number; end: number; focusX: number; focusY: number; zoom: number};
export type Caption = {start: number; end: number; text: string; emphasis: string};
export type EditPlan = {hasSpeech: boolean; summary: string; segments: Segment[]; captions: Caption[]};

export type Piece = {
  from: number;
  durationInFrames: number;
  trimBefore: number;
  focusX: number;
  focusY: number;
  zoomFrom: number;
  zoomTo: number;
};
export type OutCaption = {from: number; durationInFrames: number; text: string; emphasis: string};
export type Timeline = {durationInFrames: number; pieces: Piece[]; captions: OutCaption[]; beatSynced: boolean};

export const MAX_CAPTION_WORDS = 10;

const num = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round2 = (n: number) => Math.round(n * 100) / 100;

export function limitWords(text: string, max = MAX_CAPTION_WORDS): string {
  return text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, max).join(' ');
}

function snap(value: number, targets: number[], within: number): number {
  let best = value;
  let bestDistance = within;
  for (const t of targets) {
    const d = Math.abs(t - value);
    if (d <= bestDistance) {
      best = t;
      bestDistance = d;
    }
  }
  return best;
}

export function normalizePlan(raw: unknown, duration: number, speechChunks: [number, number][] = []): EditPlan {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const hasSpeech = obj.hasSpeech === true;
  const summary = typeof obj.summary === 'string' ? obj.summary : '';

  const chunkStarts = speechChunks.map((c) => c[0]);
  const chunkEnds = speechChunks.map((c) => c[1]);
  let segments: Segment[] = (Array.isArray(obj.segments) ? obj.segments : [])
    .map((s: unknown) => {
      const r = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
      let start = clamp(num(r.start, 0), 0, duration);
      let end = clamp(num(r.end, start), 0, duration);
      if (hasSpeech && speechChunks.length > 0) {
        start = snap(start, chunkStarts, 0.3);
        end = snap(end, chunkEnds, 0.3);
      }
      return {
        start: round2(start),
        end: round2(end),
        focusX: clamp(num(r.focusX, 0.5), 0, 1),
        focusY: clamp(num(r.focusY, 0.4), 0, 1),
        zoom: clamp(num(r.zoom, 1), 1, 1.3),
      };
    })
    .sort((a, b) => a.start - b.start);

  const cleaned: Segment[] = [];
  for (const s of segments) {
    const prev = cleaned[cleaned.length - 1];
    const start = prev ? Math.max(s.start, prev.end) : s.start;
    if (s.end - start >= 0.3) cleaned.push({...s, start});
  }
  segments = cleaned.length > 0 ? cleaned : [{start: 0, end: round2(duration), focusX: 0.5, focusY: 0.4, zoom: 1}];

  const captions: Caption[] = [];
  const rawCaptions = (Array.isArray(obj.captions) ? obj.captions : [])
    .map((c: unknown) => {
      const r = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
      const text = limitWords(typeof r.text === 'string' ? r.text : '');
      const start = clamp(num(r.start, 0), 0, duration);
      const end = clamp(num(r.end, start + 1.5), start, duration);
      const emphasisRaw = typeof r.emphasis === 'string' ? r.emphasis.trim() : '';
      const emphasis = emphasisRaw && text.split(' ').includes(emphasisRaw) ? emphasisRaw : '';
      return {start: round2(start), end: round2(Math.max(end, start + 0.6)), text, emphasis};
    })
    .filter((c) => c.text.length > 0)
    .sort((a, b) => a.start - b.start);
  for (const c of rawCaptions) {
    const prev = captions[captions.length - 1];
    if (prev && prev.end > c.start) prev.end = c.start;
    if (prev && prev.end - prev.start < 0.4) captions.pop();
    captions.push(c);
  }

  return {hasSpeech, summary, segments, captions};
}

type SourcePiece = {srcStart: number; srcEnd: number; outStart: number; seg: Segment};

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function piecesEven(segments: Segment[], maxPiece: number, targetSeconds: number | null): SourcePiece[] {
  const out: SourcePiece[] = [];
  let t = 0;
  for (const seg of segments) {
    const len = seg.end - seg.start;
    const n = Math.max(1, Math.ceil(len / maxPiece - 0.15));
    const each = len / n;
    for (let i = 0; i < n; i++) {
      if (targetSeconds !== null && t >= targetSeconds - 0.2) return out;
      const srcStart = seg.start + i * each;
      let srcEnd = srcStart + each;
      if (targetSeconds !== null) srcEnd = Math.min(srcEnd, srcStart + (targetSeconds - t));
      out.push({srcStart, srcEnd, outStart: t, seg});
      t += srcEnd - srcStart;
    }
  }
  return out;
}

// Chỉ dùng khi tắt tiếng gốc và có nhạc: mỗi cú cắt rơi đúng beat.
function piecesOnBeat(segments: Segment[], beats: number[], maxPiece: number, targetSeconds: number | null): SourcePiece[] {
  const out: SourcePiece[] = [];
  const interval = beats.length > 1 ? median(beats.slice(1).map((b, i) => b - beats[i])) : 0.5;
  let t = 0;
  for (const seg of segments) {
    let pos = seg.start;
    while (seg.end - pos > 0.2) {
      if (targetSeconds !== null && t >= targetSeconds - 0.2) return out;
      const remain = seg.end - pos;
      let limit = Math.min(remain, maxPiece + interval / 2);
      if (targetSeconds !== null) limit = Math.min(limit, targetSeconds - t + interval / 2);
      let next: number | null = null;
      for (const b of beats) {
        if (b - t < Math.max(0.3, interval * 0.75)) continue;
        if (b - t > limit) break;
        next = b;
      }
      if (next === null) {
        // nhạc hết beat: cắt đều như bình thường
        if (beats.length === 0 || t > beats[beats.length - 1]) {
          const d = Math.min(remain, maxPiece, targetSeconds !== null ? targetSeconds - t : Infinity);
          out.push({srcStart: pos, srcEnd: pos + d, outStart: t, seg});
          t += d;
          pos += d;
          continue;
        }
        break; // đoạn còn lại ngắn hơn một beat: bỏ phần thừa của đoạn này
      }
      const d = next - t;
      out.push({srcStart: pos, srcEnd: pos + d, outStart: t, seg});
      t += d;
      pos += d;
    }
  }
  return out;
}

export function buildTimeline(
  plan: EditPlan,
  options: {fps: number; muteOriginal: boolean; beats: number[] | null; targetSeconds: number | null; maxPiece?: number},
): Timeline {
  const {fps} = options;
  const maxPiece = options.maxPiece ?? 3;
  // Có lời thì không cắt bớt theo độ dài mong muốn, để không cụt câu.
  const target = options.muteOriginal ? options.targetSeconds : null;
  let source: SourcePiece[] = [];
  let beatSynced = false;
  if (options.muteOriginal && options.beats && options.beats.length > 1) {
    source = piecesOnBeat(plan.segments, options.beats, maxPiece, target);
    beatSynced = source.length > 0;
  }
  if (source.length === 0) source = piecesEven(plan.segments, maxPiece, target);

  let lastSeg: Segment | null = null;
  let inSeg = 0;
  const pieces: Piece[] = source.map((p) => {
    inSeg = p.seg === lastSeg ? inSeg + 1 : 0;
    lastSeg = p.seg;
    const from = Math.round(p.outStart * fps);
    const end = Math.round((p.outStart + (p.srcEnd - p.srcStart)) * fps);
    // cắt liền nhau trong cùng một đoạn thì đổi cỡ (punch-in) để thấy cú cắt
    const base = p.seg.zoom * (inSeg % 2 === 1 ? 1.12 : 1);
    return {
      from,
      durationInFrames: Math.max(1, end - from),
      trimBefore: Math.round(p.srcStart * fps),
      focusX: p.seg.focusX,
      focusY: p.seg.focusY,
      zoomFrom: clamp(base, 1, 1.45),
      zoomTo: clamp(base * 1.03, 1, 1.5),
    };
  });
  const last = pieces[pieces.length - 1];
  const durationInFrames = last ? last.from + last.durationInFrames : 1;

  const used = new Set<number>();
  const captions: OutCaption[] = [];
  for (const c of plan.captions) {
    let bestStart = -1;
    let bestEnd = -1;
    for (const p of source) {
      const a = Math.max(c.start, p.srcStart);
      const b = Math.min(c.end, p.srcEnd);
      if (b - a <= 0.05) continue;
      const outA = p.outStart + (a - p.srcStart);
      const outB = p.outStart + (b - p.srcStart);
      if (bestStart >= 0 && Math.abs(outA - bestEnd) < 0.1) bestEnd = outB;
      else if (bestStart < 0 || outB - outA > bestEnd - bestStart) {
        bestStart = outA;
        bestEnd = outB;
      }
    }
    if (bestStart < 0) {
      // đoạn của caption bị bỏ khi cắt theo beat: đặt vào mảnh gần nhất còn trống
      const mid = (c.start + c.end) / 2;
      let best: SourcePiece | null = null;
      let bestIndex = -1;
      source.forEach((p, i) => {
        if (used.has(i)) return;
        const d = Math.abs((p.srcStart + p.srcEnd) / 2 - mid);
        if (!best || d < Math.abs((best.srcStart + best.srcEnd) / 2 - mid)) {
          best = p;
          bestIndex = i;
        }
      });
      if (!best) continue;
      const chosen: SourcePiece = best;
      used.add(bestIndex);
      bestStart = chosen.outStart;
      bestEnd = chosen.outStart + Math.min(chosen.srcEnd - chosen.srcStart, Math.max(1.2, c.end - c.start));
    } else {
      source.forEach((p, i) => {
        if (p.outStart < bestEnd && p.outStart + (p.srcEnd - p.srcStart) > bestStart) used.add(i);
      });
    }
    const from = Math.round(bestStart * fps);
    const end = Math.round(Math.max(bestEnd, bestStart + 0.8) * fps);
    captions.push({from, durationInFrames: Math.max(1, end - from), text: c.text, emphasis: c.emphasis});
  }
  captions.sort((a, b) => a.from - b.from);
  for (let i = 0; i < captions.length - 1; i++) {
    const limit = captions[i + 1].from - captions[i].from;
    if (captions[i].durationInFrames > limit) captions[i].durationInFrames = Math.max(1, limit);
  }
  const visible = captions.filter((c) => c.from < durationInFrames && c.durationInFrames > Math.round(fps * 0.3));
  for (const c of visible) c.durationInFrames = Math.min(c.durationInFrames, durationInFrames - c.from);

  return {durationInFrames, pieces, captions: visible, beatSynced};
}
