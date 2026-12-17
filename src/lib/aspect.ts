// Khổ video. "goc" = giữ khổ của clip gốc (mặc định khi bạn không chọn).
export type AspectId = 'goc' | '9:16' | '4:5' | '1:1' | '16:9';

export const ASPECTS: {id: AspectId; label: string}[] = [
  {id: 'goc', label: 'Giữ khổ gốc'},
  {id: '9:16', label: '9:16 (TikTok)'},
  {id: '4:5', label: '4:5'},
  {id: '1:1', label: '1:1'},
  {id: '16:9', label: '16:9'},
];

const LONG_SIDE = 1920;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export function outputSize(aspect: AspectId, sourceWidth: number, sourceHeight: number): {width: number; height: number} {
  switch (aspect) {
    case '9:16':
      return {width: 1080, height: 1920};
    case '4:5':
      return {width: 1080, height: 1350};
    case '1:1':
      return {width: 1080, height: 1080};
    case '16:9':
      return {width: 1920, height: 1080};
    case 'goc': {
      const scale = Math.min(1, LONG_SIDE / Math.max(sourceWidth, sourceHeight));
      return {width: even(sourceWidth * scale), height: even(sourceHeight * scale)};
    }
  }
}

// Phóng clip vừa phủ kín khung rồi dời theo điểm cần giữ (mặt bạn).
// focusX, focusY từ 0 đến 1; 0.5 là giữa. Bước 3 Gemini sẽ trả điểm này.
export function coverBox(
  frameWidth: number,
  frameHeight: number,
  sourceWidth: number,
  sourceHeight: number,
  focusX = 0.5,
  focusY = 0.5,
): {width: number; height: number; left: number; top: number} {
  const scale = Math.max(frameWidth / sourceWidth, frameHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  const left = clamp(frameWidth / 2 - focusX * width, frameWidth - width, 0);
  const top = clamp(frameHeight / 2 - focusY * height, frameHeight - height, 0);
  return {width, height, left, top};
}
