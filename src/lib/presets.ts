// 3 preset đầu tiên. Phong cách thật (font, zoom, hiệu ứng, hook) vào ở bước 4.
export type PresetId = 'daily-vlog' | 'fashion-filler' | 'storytime';

export const PRESETS: {id: PresetId; name: string; useFor: string}[] = [
  {id: 'daily-vlog', name: 'Daily vlog ngây thơ', useFor: 'Vlog hằng ngày'},
  {id: 'fashion-filler', name: 'Fashion filler', useFor: 'Video outfit ngắn lấp timeline'},
  {id: 'storytime', name: 'Storytime cà khịa', useFor: 'Kể chuyện'},
];
