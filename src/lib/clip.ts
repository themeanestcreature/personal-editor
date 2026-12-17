export type Clip = {
  file: File;
  url: string;
  width: number;
  height: number;
  durationInSeconds: number;
};

// Đọc kích thước và độ dài clip ngay trong trình duyệt. Clip không rời máy bạn.
export function loadClip(file: File): Promise<Clip> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      const {videoWidth, videoHeight, duration} = video;
      if (!videoWidth || !videoHeight || !Number.isFinite(duration) || duration <= 0) {
        URL.revokeObjectURL(url);
        reject(new Error('Không đọc được clip này. Thử xuất lại từ Photo Booth dạng .mov hoặc .mp4.'));
        return;
      }
      resolve({file, url, width: videoWidth, height: videoHeight, durationInSeconds: duration});
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Trình duyệt không mở được clip này. Dùng Chrome và file .mov hoặc .mp4.'));
    };
    video.src = url;
  });
}

export function formatSeconds(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
