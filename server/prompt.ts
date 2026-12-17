// Lời dặn Gemini. Luật cứng nằm trong code (src/lib/plan.ts); ở đây chỉ dặn để Gemini chọn đúng.
import {presetById} from '../src/lib/presets.js';

export type PlanRequest = {
  preset: string;
  note: string;
  targetSeconds: number | null;
  duration: number;
  width: number;
  height: number;
  aspect: string;
  audioMode: 'auto' | 'keep' | 'mute';
  frames: {t: number; data: string}[];
  audio: {wav: string; seconds: number} | null;
  silences: [number, number][];
  speechChunks: [number, number][];
};

export const SYSTEM = `Bạn là đạo diễn dựng video TikTok cho Hiền, một bạn nữ người Việt làm content.
Bạn nhận các khung hình rải đều của một clip quay bằng webcam MacBook (mỗi khung có ghi giây), và tiếng của clip nếu có.
Việc của bạn: lên kế hoạch dựng thành video TikTok đúng gu Hiền. Chỉ trả JSON, không viết gì khác.

Định dạng JSON:
{
  "hasSpeech": boolean,      // true nếu clip có người nói rõ ràng; false nếu tiếng chỉ là tiếng ồn, tiếng máy, nhạc lẫn
  "summary": string,         // 1 câu tiếng Việt tả clip
  "segments": [              // các đoạn giữ lại, theo thứ tự thời gian, không chồng nhau
    {"start": số giây, "end": số giây, "focusX": 0..1, "focusY": 0..1, "zoom": 1..1.3}
  ],
  "captions": [              // caption theo thời gian clip gốc, không chồng nhau
    {"start": số giây, "end": số giây, "text": string, "emphasis": string}
  ]
}

Luật:
- focusX, focusY: tâm khuôn mặt Hiền trong khung (0,0 là góc trên trái). Không thấy mặt thì lấy chỗ đang diễn ra hành động.
- zoom: 1 là giữ nguyên; tối đa 1.3 cho đoạn cần nhấn. Không bao giờ làm méo mặt.
- Caption: tiếng Việt, hài, cà khịa, dễ hiểu, tối đa 10 chữ, 1 dòng. Mỗi caption hiện 1 đến 3 giây. Không dùng hashtag, không emoji.
- "emphasis": đúng một chữ có trong text để tô hồng, hoặc chuỗi rỗng.
- Caption đầu tiên là hook, bắt đầu cùng đoạn đầu tiên, khiến người xem muốn coi tiếp.
- Có lời nói: đoạn giữ lại phải trùng ranh giới các "đoạn có tiếng" được cho; bỏ khoảng lặng, "ừm", "à", câu nói lại. Caption tóm ý câu đang nói, đặt đúng lúc câu đó.
- Không có lời (chỉ hình): chọn các đoạn hình đẹp, có chuyển động hoặc biểu cảm, mỗi đoạn 2 đến 4 giây; caption viết theo hình, kể như Hiền đang tự thoại.
- Tổng độ dài các đoạn gần với độ dài mong muốn nếu có.`;

export function buildUserText(req: PlanRequest): string {
  const preset = presetById(req.preset);
  const lines = [
    `Preset: ${preset.name}. ${preset.style}`,
    `Clip dài ${req.duration.toFixed(1)} giây, khung gốc ${req.width}×${req.height}, sẽ xuất khổ ${req.aspect === 'goc' ? 'giữ như gốc' : req.aspect}.`,
    req.targetSeconds ? `Độ dài mong muốn: khoảng ${req.targetSeconds} giây.` : 'Không đặt độ dài: giữ những gì hay, thường 15 đến 40 giây.',
  ];
  if (req.audioMode === 'mute') lines.push('Hiền chọn tắt tiếng gốc: coi như clip chỉ có hình, hasSpeech = false.');
  if (req.audioMode === 'keep') lines.push('Hiền chọn giữ tiếng gốc.');
  if (!req.audio) lines.push('Clip không có tiếng (hoặc trình duyệt không đọc được tiếng).');
  if (req.speechChunks.length > 0) {
    lines.push(
      `Đoạn có tiếng do code đo (giây): ${req.speechChunks.map(([a, b]) => `${a}-${b}`).join(', ')}.`,
    );
  }
  if (req.note.trim()) lines.push(`Ghi chú của Hiền cho video này: ${req.note.trim()}`);
  lines.push('Các khung hình (mỗi khung có giây ghi ngay trước) và tiếng (nếu có) ở bên dưới.');
  return lines.join('\n');
}
