// Tìm beat của nhạc nền, làm trong trình duyệt.
// Cách làm: đo độ to theo từng nhịp nhỏ, lấy chỗ tiếng bật lên (onset),
// tìm tempo bằng tự tương quan (70 đến 180 BPM), rồi tìm điểm bắt đầu beat.
import {decodeMono} from './analyze';

export type Music = {url: string; name: string; seconds: number; bpm: number; beats: number[]};

const RATE = 11025;
const HOP = 128;

export function detectBeats(samples: Float32Array, sampleRate = RATE): {bpm: number; beats: number[]} {
  const hop = HOP;
  const frames = Math.floor(samples.length / hop);
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let j = f * hop; j < (f + 1) * hop; j++) sum += samples[j] * samples[j];
    energy[f] = Math.log1p(1000 * (sum / hop));
  }
  const flux = new Float32Array(frames);
  for (let f = 1; f < frames; f++) flux[f] = Math.max(0, energy[f] - energy[f - 1]);

  const framesPerSecond = sampleRate / hop;
  const minLag = Math.floor((60 / 180) * framesPerSecond);
  const maxLag = Math.ceil((60 / 70) * framesPerSecond);
  let bestLag = Math.round((60 / 120) * framesPerSecond);
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let score = 0;
    for (let f = lag; f < frames; f++) score += flux[f] * flux[f - lag];
    const bpm = (60 * framesPerSecond) / lag;
    // nghiêng nhẹ về khoảng 120 BPM để tránh chọn nửa hoặc gấp đôi tempo
    score *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  // Tinh chỉnh tempo lẻ (không tròn số khung) để beat không trôi dần theo thời gian.
  let bestPeriod = bestLag;
  let bestOffset = 0;
  let bestSum = -Infinity;
  for (let period = bestLag - 1; period <= bestLag + 1; period += 0.02) {
    for (let offset = 0; offset < period; offset++) {
      let sum = 0;
      for (let k = 0; ; k++) {
        const f = Math.round(offset + k * period);
        if (f >= frames) break;
        sum += flux[f];
      }
      if (sum > bestSum) {
        bestSum = sum;
        bestPeriod = period;
        bestOffset = offset;
      }
    }
  }

  const beats: number[] = [];
  for (let k = 0; ; k++) {
    const guess = Math.round(bestOffset + k * bestPeriod);
    if (guess >= frames) break;
    // dời về đỉnh tiếng bật gần nhất (±2 khung) cho khớp cú đánh thật
    let peak = guess;
    for (let f = Math.max(0, guess - 2); f <= Math.min(frames - 1, guess + 2); f++) if (flux[f] > flux[peak]) peak = f;
    beats.push(Math.round((peak / framesPerSecond) * 1000) / 1000);
  }
  return {bpm: Math.round((60 * framesPerSecond) / bestPeriod), beats};
}

export async function loadMusic(file: File): Promise<Music> {
  const decoded = await decodeMono(file, RATE);
  if (!decoded) throw new Error('Không đọc được file nhạc này. Thử file .mp3, .m4a hoặc .wav.');
  const {bpm, beats} = detectBeats(decoded.samples, RATE);
  return {url: URL.createObjectURL(file), name: file.name, seconds: decoded.seconds, bpm, beats};
}
