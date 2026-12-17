// Chuẩn bị clip để gửi Gemini, làm hết trong trình duyệt:
// - lấy khung hình nhỏ (JPEG) rải đều theo thời gian
// - tách tiếng, hạ xuống mono 16 kHz (WAV) và tìm các khoảng lặng
// Gửi khung + tiếng thay vì cả video để gói gửi lên dưới giới hạn 4,5 MB của Vercel.

export type FrameSample = {t: number; data: string}; // data: base64 JPEG, không có tiền tố data:

export type SoundAnalysis = {
  wav: string | null; // base64 WAV mono, null nếu clip không có tiếng
  sampleRate: number;
  seconds: number; // số giây tiếng có trong wav
  silences: [number, number][]; // khoảng lặng dài từ 0,4 giây
  speechChunks: [number, number][]; // phần còn lại: chỗ có tiếng
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      resolve();
    };
    video.addEventListener('seeked', finish);
    video.currentTime = t;
    void wait(3000).then(finish);
  });
}

export async function sampleFrames(
  url: string,
  duration: number,
  options: {maxFrames: number; longSide: number; quality: number},
  onProgress?: (done: number, total: number) => void,
): Promise<FrameSample[]> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error('Không đọc được hình trong clip.'));
  });

  const step = Math.max(0.5, duration / options.maxFrames);
  const times: number[] = [];
  for (let t = step / 2; t < duration; t += step) times.push(Math.round(t * 100) / 100);

  const scale = Math.min(1, options.longSide / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không vẽ được khung hình.');

  const frames: FrameSample[] = [];
  for (let i = 0; i < times.length; i++) {
    await seek(video, times[i]);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', options.quality);
    frames.push({t: times[i], data: dataUrl.slice(dataUrl.indexOf(',') + 1)});
    onProgress?.(i + 1, times.length);
  }
  video.removeAttribute('src');
  video.load();
  return frames;
}

// Giải mã tiếng của file và trộn về mono ở tần số cho trước.
export async function decodeMono(file: Blob, sampleRate: number): Promise<{samples: Float32Array; seconds: number} | null> {
  let decoded: AudioBuffer;
  const ctx = new AudioContext();
  try {
    decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    return null;
  } finally {
    void ctx.close();
  }
  const length = Math.max(1, Math.ceil(decoded.duration * sampleRate));
  const offline = new OfflineAudioContext(1, length, sampleRate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return {samples: rendered.getChannelData(0), seconds: decoded.duration};
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buffer);
}

// Tìm khoảng lặng: đo độ to mỗi 50 ms, ngưỡng tự chỉnh theo tiếng nền của clip.
export function findSilences(
  samples: Float32Array,
  sampleRate: number,
  minSilence = 0.4,
): {silences: [number, number][]; speechChunks: [number, number][]} {
  const hop = Math.round(sampleRate * 0.05);
  const db: number[] = [];
  for (let i = 0; i + hop <= samples.length; i += hop) {
    let sum = 0;
    for (let j = i; j < i + hop; j++) sum += samples[j] * samples[j];
    db.push(10 * Math.log10(sum / hop + 1e-10));
  }
  const seconds = samples.length / sampleRate;
  if (db.length === 0) return {silences: [], speechChunks: []};
  const sorted = [...db].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const peak = sorted[Math.floor(sorted.length * 0.95)];
  // Ngưỡng nằm giữa nền và chỗ to, nhưng không thấp hơn -50 dB.
  const threshold = Math.max(-50, floor + Math.max(6, (peak - floor) * 0.35));

  const silences: [number, number][] = [];
  let start: number | null = null;
  for (let i = 0; i <= db.length; i++) {
    const quiet = i < db.length && db[i] < threshold;
    if (quiet && start === null) start = i;
    if (!quiet && start !== null) {
      const a = start * 0.05;
      const b = Math.min(seconds, i * 0.05);
      if (b - a >= minSilence) silences.push([round2(a), round2(b)]);
      start = null;
    }
  }

  const speechChunks: [number, number][] = [];
  let cursor = 0;
  for (const [a, b] of silences) {
    // chừa 0,08 giây hai đầu để không cụt chữ
    if (a - cursor > 0.15) speechChunks.push([round2(Math.max(0, cursor - 0.08)), round2(Math.min(seconds, a + 0.08))]);
    cursor = b;
  }
  if (seconds - cursor > 0.15) speechChunks.push([round2(Math.max(0, cursor - 0.08)), round2(seconds)]);
  return {silences, speechChunks};
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function analyzeSound(file: File): Promise<SoundAnalysis> {
  // Clip dài thì hạ chất lượng tiếng để gói gửi vẫn nhỏ.
  const probe = await decodeMono(file, 16000);
  if (!probe) return {wav: null, sampleRate: 16000, seconds: 0, silences: [], speechChunks: []};
  const {silences, speechChunks} = findSilences(probe.samples, 16000);
  let samples = probe.samples;
  let sampleRate = 16000;
  if (probe.seconds > 70) {
    const factor = 2;
    const down = new Float32Array(Math.floor(samples.length / factor));
    for (let i = 0; i < down.length; i++) down[i] = (samples[i * 2] + samples[i * 2 + 1]) / 2;
    samples = down;
    sampleRate = 8000;
  }
  const maxSeconds = 150;
  if (samples.length > maxSeconds * sampleRate) samples = samples.subarray(0, maxSeconds * sampleRate);
  return {
    wav: toBase64(encodeWav(samples, sampleRate)),
    sampleRate,
    seconds: samples.length / sampleRate,
    silences,
    speechChunks,
  };
}
