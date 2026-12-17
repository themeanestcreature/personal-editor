// 3 preset đầu tiên. `style` là phần dặn Gemini; code dùng `maxPiece` để cắt.
export type PresetId = 'daily-vlog' | 'fashion-filler' | 'storytime';
export type FontId = 'Baloo 2' | 'Mali' | 'Quicksand';

export const FONTS: FontId[] = ['Baloo 2', 'Mali', 'Quicksand'];

export type Preset = {
  id: PresetId;
  name: string;
  useFor: string;
  font: FontId;
  maxPiece: number; // giây tối đa mỗi cú cắt
  style: string;
};

export const PRESETS: Preset[] = [
  {
    id: 'daily-vlog',
    name: 'Daily vlog ngây thơ',
    useFor: 'Vlog hằng ngày',
    font: 'Baloo 2',
    maxPiece: 3,
    style:
      'Vlog một ngày của Hiền. Giọng ngây thơ, dễ thương, tự kể, hài nhẹ và hơi cà khịa chính mình. Giữ những khoảnh khắc có cảm xúc, hành động rõ, mặt Hiền đẹp; bỏ đoạn lặp, đoạn mờ, đoạn chuyển máy.',
  },
  {
    id: 'fashion-filler',
    name: 'Fashion filler',
    useFor: 'Video outfit ngắn lấp timeline',
    font: 'Quicksand',
    maxPiece: 2,
    style:
      'Video khoe outfit ngắn, nhịp nhanh. Chọn các góc thấy rõ bộ đồ, phụ kiện, dáng; mỗi đoạn một góc khác nhau. Caption ít chữ, kiểu tự tin hơi lố, cà khịa vui.',
  },
  {
    id: 'storytime',
    name: 'Storytime cà khịa',
    useFor: 'Kể chuyện',
    font: 'Mali',
    maxPiece: 3,
    style:
      'Hiền kể chuyện. Giữ mạch kể trọn vẹn, chỉ bỏ chỗ lặng, chỗ "ừm", "à", câu nói lại. Caption tóm ý câu đang nói, đẩy chỗ cao trào, cà khịa nhân vật trong chuyện.',
  },
];

export const presetById = (id: string): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS[0];
