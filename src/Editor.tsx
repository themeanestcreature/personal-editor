import {useEffect, useMemo, useRef, useState} from 'react';
import {Player} from '@remotion/player';
import {EditVideo, type EditVideoProps} from './remotion/EditVideo';
import {ASPECTS, outputSize, type AspectId} from './lib/aspect';
import {formatSeconds, loadClip, type Clip} from './lib/clip';
import {PRESETS, type PresetId} from './lib/presets';

const FPS = 30;

export const Editor: React.FC = () => {
  const [clip, setClip] = useState<Clip | null>(null);
  const [clipError, setClipError] = useState<string | null>(null);
  const [aspect, setAspect] = useState<AspectId>('goc');
  const [preset, setPreset] = useState<PresetId>('daily-vlog');
  const [length, setLength] = useState('');
  const [note, setNote] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (clip) URL.revokeObjectURL(clip.url);
    };
  }, [clip]);

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    setClipError(null);
    try {
      setClip(await loadClip(file));
    } catch (error) {
      setClipError(error instanceof Error ? error.message : 'Không mở được clip.');
    }
  };

  const size = clip ? outputSize(aspect, clip.width, clip.height) : null;
  const inputProps: EditVideoProps | null = useMemo(
    () => (clip ? {src: clip.url, sourceWidth: clip.width, sourceHeight: clip.height, focusX: 0.5, focusY: 0.5} : null),
    [clip],
  );

  return (
    <main className="editor">
      <section className="card controls">
        <div
          className={`drop ${dragging ? 'over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void openFile(e.dataTransfer.files[0]);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="video/*,.mov,.mp4"
            hidden
            onChange={(e) => void openFile(e.target.files?.[0])}
          />
          {clip ? (
            <>
              <strong>{clip.file.name}</strong>
              <span className="muted">
                {clip.width}×{clip.height} · {formatSeconds(clip.durationInSeconds)} · bấm để đổi clip
              </span>
            </>
          ) : (
            <>
              <strong>Thả clip vào đây ✦</strong>
              <span className="muted">hoặc bấm để chọn file .mov từ Photo Booth</span>
            </>
          )}
        </div>
        {clipError ? <p className="error">{clipError}</p> : null}

        <label className="field">
          <span>Preset</span>
          <select value={preset} onChange={(e) => setPreset(e.target.value as PresetId)}>
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.useFor}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Khổ</span>
          <select value={aspect} onChange={(e) => setAspect(e.target.value as AspectId)}>
            {ASPECTS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Độ dài (giây)</span>
          <input
            type="number"
            min={3}
            max={180}
            inputMode="numeric"
            placeholder="VD: 25"
            value={length}
            onChange={(e) => setLength(e.target.value)}
          />
        </label>

        <label className="field">
          <span>Ghi chú cho video này (không bắt buộc)</span>
          <textarea
            rows={3}
            placeholder="VD: hook là lúc làm đổ cà phê, cà khịa chuyện deadline"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <button className="primary" disabled title="Có ở bước 3, khi Gemini lập kế hoạch dựng">
          Dựng video
        </button>
        <p className="muted small">Nút Dựng video bật ở bước 3. Bây giờ web chỉ xem thử clip theo khổ bạn chọn.</p>
      </section>

      <section className="card preview">
        {clip && size && inputProps ? (
          <>
            <div className="player-wrap" style={{aspectRatio: `${size.width} / ${size.height}`}}>
              <Player
                component={EditVideo}
                inputProps={inputProps}
                durationInFrames={Math.max(1, Math.round(clip.durationInSeconds * FPS))}
                fps={FPS}
                compositionWidth={size.width}
                compositionHeight={size.height}
                controls
                style={{width: '100%', height: '100%'}}
                acknowledgeRemotionLicense
              />
            </div>
            <p className="muted small center">
              Xuất ra {size.width}×{size.height}
            </p>
          </>
        ) : (
          <div className="empty">
            <span className="big">🎀</span>
            <p className="muted">Chưa có clip. Thả một clip bên trái để xem thử.</p>
          </div>
        )}
      </section>
    </main>
  );
};
