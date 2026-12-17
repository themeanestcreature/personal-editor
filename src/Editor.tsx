import {useEffect, useMemo, useRef, useState} from 'react';
import {Player} from '@remotion/player';
import {EditVideo, type EditVideoProps} from './remotion/EditVideo';
import {ASPECTS, outputSize, type AspectId} from './lib/aspect';
import {formatSeconds, loadClip, type Clip} from './lib/clip';
import {FONTS, PRESETS, presetById, type FontId, type PresetId} from './lib/presets';
import {analyzeSound, sampleFrames, type SoundAnalysis} from './lib/analyze';
import {loadMusic, type Music} from './lib/beats';
import {buildTimeline, limitWords, normalizePlan, type EditPlan} from './lib/plan';

const FPS = 30;
const MAX_BODY = 4_000_000; // Vercel nhận tối đa 4,5 MB mỗi lần gửi

type AudioMode = 'auto' | 'keep' | 'mute';
type Status = {kind: 'idle'} | {kind: 'working'; message: string} | {kind: 'error'; message: string};

export const Editor: React.FC<{onSignedOut: () => void}> = ({onSignedOut}) => {
  const [clip, setClip] = useState<Clip | null>(null);
  const [clipError, setClipError] = useState<string | null>(null);
  const [aspect, setAspect] = useState<AspectId>('goc');
  const [presetId, setPresetId] = useState<PresetId>('daily-vlog');
  const [font, setFont] = useState<FontId>(presetById('daily-vlog').font);
  const [captionColor, setCaptionColor] = useState<'white' | 'butter'>('white');
  const [audioMode, setAudioMode] = useState<AudioMode>('auto');
  const [length, setLength] = useState('');
  const [note, setNote] = useState('');
  const [music, setMusic] = useState<Music | null>(null);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [sound, setSound] = useState<SoundAnalysis | null>(null);
  const [plan, setPlan] = useState<EditPlan | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({kind: 'idle'});
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const preset = presetById(presetId);
  const targetSeconds = Number(length) > 0 ? Number(length) : null;

  useEffect(() => {
    return () => {
      if (clip) URL.revokeObjectURL(clip.url);
    };
  }, [clip]);
  useEffect(() => {
    return () => {
      if (music) URL.revokeObjectURL(music.url);
    };
  }, [music]);

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    setClipError(null);
    try {
      setClip(await loadClip(file));
      setPlan(null);
      setSound(null);
      setModel(null);
      setStatus({kind: 'idle'});
    } catch (error) {
      setClipError(error instanceof Error ? error.message : 'Không mở được clip.');
    }
  };

  const openMusic = async (file: File | undefined) => {
    if (!file) return;
    setMusicError(null);
    try {
      setMusic(await loadMusic(file));
    } catch (error) {
      setMusicError(error instanceof Error ? error.message : 'Không mở được file nhạc.');
    }
  };

  const direct = async () => {
    if (!clip) return;
    try {
      setStatus({kind: 'working', message: 'Đang lấy khung hình…'});
      let frames = await sampleFrames(
        clip.url,
        clip.durationInSeconds,
        {maxFrames: 40, longSide: 448, quality: 0.65},
        (done, total) => setStatus({kind: 'working', message: `Đang lấy khung hình ${done}/${total}…`}),
      );
      setStatus({kind: 'working', message: 'Đang nghe tiếng…'});
      const analysis = sound ?? (await analyzeSound(clip.file));
      setSound(analysis);

      const makeBody = (withAudio: boolean) =>
        JSON.stringify({
          preset: presetId,
          note,
          targetSeconds,
          duration: clip.durationInSeconds,
          width: clip.width,
          height: clip.height,
          aspect,
          audioMode,
          frames,
          audio: withAudio && analysis.wav ? {wav: analysis.wav, seconds: analysis.seconds} : null,
          silences: analysis.silences,
          speechChunks: analysis.speechChunks,
        });
      let withAudio = audioMode !== 'mute';
      let body = makeBody(withAudio);
      while (body.length > MAX_BODY && frames.length > 8) {
        frames = frames.filter((_, i) => i % 2 === 0);
        body = makeBody(withAudio);
      }
      if (body.length > MAX_BODY && withAudio) {
        withAudio = false;
        body = makeBody(false);
      }

      setStatus({kind: 'working', message: 'Gemini đang xem clip và lên kế hoạch…'});
      const response = await fetch('/api/plan', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body,
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      const data = (await response.json().catch(() => null)) as {plan?: unknown; model?: string; error?: string} | null;
      if (!response.ok || !data?.plan) {
        throw new Error(data?.error ?? `Lỗi ${response.status} khi gọi Gemini.`);
      }
      setPlan(normalizePlan(data.plan, clip.durationInSeconds, analysis.speechChunks));
      setModel(data.model ?? null);
      setStatus({kind: 'idle'});
    } catch (error) {
      setStatus({kind: 'error', message: error instanceof Error ? error.message : 'Có lỗi khi dựng.'});
    }
  };

  const noSound = sound !== null && sound.wav === null;
  const muteOriginal = audioMode === 'mute' || noSound || (audioMode === 'auto' && plan !== null && !plan.hasSpeech);

  const timeline = useMemo(
    () =>
      plan
        ? buildTimeline(plan, {
            fps: FPS,
            muteOriginal,
            beats: music?.beats ?? null,
            targetSeconds,
            maxPiece: preset.maxPiece,
          })
        : null,
    [plan, muteOriginal, music, targetSeconds, preset.maxPiece],
  );

  const size = clip ? outputSize(aspect, clip.width, clip.height) : null;
  const inputProps: EditVideoProps | null = useMemo(
    () =>
      clip
        ? {
            src: clip.url,
            sourceWidth: clip.width,
            sourceHeight: clip.height,
            pieces: timeline?.pieces ?? null,
            captions: timeline?.captions ?? [],
            muteOriginal: plan ? muteOriginal : audioMode === 'mute',
            musicSrc: plan ? (music?.url ?? null) : null,
            musicVolume: muteOriginal ? 1 : 0.15,
            captionStyle: {font, color: captionColor},
          }
        : null,
    [clip, timeline, plan, muteOriginal, audioMode, music, font, captionColor],
  );
  const durationInFrames = timeline ? timeline.durationInFrames : clip ? Math.max(1, Math.round(clip.durationInSeconds * FPS)) : 1;

  const editCaption = (index: number, text: string) => {
    if (!plan) return;
    const captions = plan.captions.map((c, i) =>
      i === index
        ? {
            ...c,
            // giữ dấu cách khi đang gõ; quá 10 chữ thì cắt
            text: text.trim().split(/\s+/).filter(Boolean).length > 10 ? limitWords(text) : text.replace(/^\s+/, ''),
            emphasis: text.split(/\s+/).includes(c.emphasis) ? c.emphasis : '',
          }
        : c,
    );
    setPlan({...plan, captions});
  };
  const removeCaption = (index: number) => {
    if (!plan) return;
    setPlan({...plan, captions: plan.captions.filter((_, i) => i !== index)});
  };

  const working = status.kind === 'working';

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
          <input ref={inputRef} type="file" accept="video/*,.mov,.mp4" hidden onChange={(e) => void openFile(e.target.files?.[0])} />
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
          <select
            value={presetId}
            onChange={(e) => {
              const id = e.target.value as PresetId;
              setPresetId(id);
              setFont(presetById(id).font);
            }}
          >
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.useFor}
              </option>
            ))}
          </select>
        </label>

        <div className="row">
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
        </div>

        <label className="field">
          <span>Tiếng gốc</span>
          <select value={audioMode} onChange={(e) => setAudioMode(e.target.value as AudioMode)}>
            <option value="auto">Tự nhận: có lời thì giữ, chỉ có ồn thì tắt</option>
            <option value="keep">Giữ tiếng gốc</option>
            <option value="mute">Tắt tiếng gốc (clip chỉ có hình)</option>
          </select>
        </label>

        <label className="field">
          <span>Nhạc nền (không bắt buộc)</span>
          <input type="file" accept="audio/*,.mp3,.m4a,.wav" onChange={(e) => void openMusic(e.target.files?.[0])} />
          {music ? (
            <span className="muted small">
              {music.name} · {music.bpm} BPM · {music.beats.length} beat{' '}
              <button type="button" className="link" onClick={() => setMusic(null)}>
                bỏ nhạc
              </button>
            </span>
          ) : null}
          {musicError ? <span className="error">{musicError}</span> : null}
        </label>

        <div className="row">
          <label className="field">
            <span>Font caption</span>
            <select value={font} onChange={(e) => setFont(e.target.value as FontId)}>
              {FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Màu chữ</span>
            <select value={captionColor} onChange={(e) => setCaptionColor(e.target.value as 'white' | 'butter')}>
              <option value="white">Trắng</option>
              <option value="butter">Vàng pastel</option>
            </select>
          </label>
        </div>

        <label className="field">
          <span>Ghi chú cho video này (không bắt buộc)</span>
          <textarea
            rows={3}
            placeholder="VD: hook là lúc làm đổ cà phê, cà khịa chuyện deadline"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <button className="primary" disabled={!clip || working} onClick={() => void direct()}>
          {working ? 'Đang dựng…' : plan ? 'Dựng lại với Gemini' : 'Dựng video'}
        </button>
        {status.kind === 'working' ? <p className="muted small">{status.message}</p> : null}
        {status.kind === 'error' ? <p className="error">{status.message}</p> : null}
        <p className="muted small">
          Khi dựng, web gửi khoảng 40 khung hình nhỏ và tiếng của clip cho Gemini. File clip gốc không rời máy bạn.
        </p>
      </section>

      <section className="card preview">
        {clip && size && inputProps ? (
          <>
            <div className="player-wrap" style={{aspectRatio: `${size.width} / ${size.height}`}}>
              <Player
                component={EditVideo}
                inputProps={inputProps}
                durationInFrames={durationInFrames}
                fps={FPS}
                compositionWidth={size.width}
                compositionHeight={size.height}
                controls
                style={{width: '100%', height: '100%'}}
                acknowledgeRemotionLicense
              />
            </div>
            <p className="muted small center">
              {size.width}×{size.height}
              {timeline ? ` · ${formatSeconds(timeline.durationInFrames / FPS)} · ${timeline.pieces.length} cú cắt` : ' · clip gốc, chưa dựng'}
              {timeline?.beatSynced ? ' · cắt theo beat' : ''}
            </p>
            {plan ? (
              <div className="plan">
                <p className="muted small">
                  {plan.summary ? `${plan.summary} ` : ''}
                  {muteOriginal ? 'Đã tắt tiếng gốc.' : 'Giữ tiếng gốc, bỏ khoảng lặng.'}
                  {model ? ` (${model})` : ''}
                </p>
                <h2>Caption</h2>
                {plan.captions.length === 0 ? <p className="muted small">Gemini không viết caption nào.</p> : null}
                <ol className="captions">
                  {plan.captions.map((c, i) => (
                    <li key={i}>
                      <span className="muted small">{formatSeconds(c.start)}</span>
                      <input value={c.text} onChange={(e) => editCaption(i, e.target.value)} aria-label={`Caption ${i + 1}`} />
                      <button type="button" className="ghost" onClick={() => removeCaption(i)} aria-label={`Xoá caption ${i + 1}`}>
                        ✕
                      </button>
                    </li>
                  ))}
                </ol>
                <p className="muted small">Sửa chữ ở đây là video đổi ngay. Tối đa 10 chữ mỗi caption.</p>
              </div>
            ) : null}
          </>
        ) : (
          <div className="empty">
            <span className="big">🎀</span>
            <p className="muted">Chưa có clip. Thả một clip bên trái để bắt đầu.</p>
          </div>
        )}
      </section>
    </main>
  );
};
