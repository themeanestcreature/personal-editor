import {AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio, Video} from '@remotion/media';
import {coverBox} from '../lib/aspect';
import type {OutCaption, Piece} from '../lib/plan';

export type CaptionStyle = {font: string; color: 'white' | 'butter'};

export type EditVideoProps = {
  src: string;
  sourceWidth: number;
  sourceHeight: number;
  // null: chưa có kế hoạch, chiếu nguyên clip
  pieces: Piece[] | null;
  captions: OutCaption[];
  muteOriginal: boolean;
  musicSrc: string | null;
  musicVolume: number;
  captionStyle: CaptionStyle;
};

const Shot: React.FC<{
  src: string;
  sourceWidth: number;
  sourceHeight: number;
  focusX: number;
  focusY: number;
  zoomFrom: number;
  zoomTo: number;
  durationInFrames: number;
  trimBefore?: number;
  muted: boolean;
}> = ({src, sourceWidth, sourceHeight, focusX, focusY, zoomFrom, zoomTo, durationInFrames, trimBefore, muted}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const box = coverBox(width, height, sourceWidth, sourceHeight, focusX, focusY);
  // Zoom cả khung quanh điểm mặt: mặt đứng yên, không bao giờ bị kéo méo.
  const zoom = interpolate(frame, [0, Math.max(1, durationInFrames)], [zoomFrom, zoomTo], {extrapolateRight: 'clamp'});
  const originX = box.left + focusX * box.width;
  const originY = box.top + focusY * box.height;
  return (
    <AbsoluteFill style={{transform: `scale(${zoom})`, transformOrigin: `${originX}px ${originY}px`}}>
      <div style={{position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height}}>
        <Video
          src={src}
          objectFit="fill"
          style={{width: '100%', height: '100%'}}
          trimBefore={trimBefore}
          trimAfter={trimBefore === undefined ? undefined : trimBefore + durationInFrames}
          muted={muted}
        />
      </div>
    </AbsoluteFill>
  );
};

const CaptionView: React.FC<{caption: OutCaption; style: CaptionStyle}> = ({caption, style}) => {
  const frame = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const pop = spring({frame, fps, config: {damping: 12, stiffness: 180}, durationInFrames: 8});
  const scale = interpolate(pop, [0, 1], [0.85, 1]);
  const opacity = interpolate(frame, [0, 3], [0, 1], {extrapolateRight: 'clamp'});

  const text = caption.text.trim();
  const words = text.split(/\s+/).filter(Boolean);
  const chars = text.length + (caption.emphasis ? 2 : 0);
  const shortSide = Math.min(width, height);
  const base = shortSide * 0.075;
  // Luôn 1 dòng: dài thì thu nhỏ chữ, không xuống dòng.
  const fontSize = Math.min(base, (width * 0.86) / Math.max(1, chars * 0.52));
  const fill = style.color === 'butter' ? '#fff3b8' : '#ffffff';
  const stroke = Math.max(2, fontSize * 0.14);

  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: height * 0.2}}>
      <div
        style={{
          fontFamily: `'${style.font}', 'Baloo 2', sans-serif`,
          fontWeight: 700,
          fontSize,
          lineHeight: 1.1,
          whiteSpace: 'nowrap',
          color: fill,
          WebkitTextStroke: `${stroke}px #ff7eb6`,
          paintOrder: 'stroke fill',
          textShadow: `0 ${fontSize * 0.06}px ${fontSize * 0.25}px rgba(214, 49, 127, 0.45)`,
          transform: `scale(${scale})`,
          opacity,
        }}
      >
        {words.map((word, i) => (
          <span key={i} style={word === caption.emphasis ? {color: '#ff5fa8', WebkitTextStroke: `${stroke}px #ffffff`} : undefined}>
            {i > 0 ? ' ' : ''}
            {word}
            {word === caption.emphasis ? ' ✦' : ''}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const EditVideo: React.FC<EditVideoProps> = ({
  src,
  sourceWidth,
  sourceHeight,
  pieces,
  captions,
  muteOriginal,
  musicSrc,
  musicVolume,
  captionStyle,
}) => {
  const {durationInFrames} = useVideoConfig();
  return (
    <AbsoluteFill style={{backgroundColor: 'black', overflow: 'hidden'}}>
      {pieces === null ? (
        <Shot
          src={src}
          sourceWidth={sourceWidth}
          sourceHeight={sourceHeight}
          focusX={0.5}
          focusY={0.5}
          zoomFrom={1}
          zoomTo={1}
          durationInFrames={durationInFrames}
          muted={muteOriginal}
        />
      ) : (
        pieces.map((p, i) => (
          <Sequence key={i} from={p.from} durationInFrames={p.durationInFrames} premountFor={20}>
            <Shot
              src={src}
              sourceWidth={sourceWidth}
              sourceHeight={sourceHeight}
              focusX={p.focusX}
              focusY={p.focusY}
              zoomFrom={p.zoomFrom}
              zoomTo={p.zoomTo}
              durationInFrames={p.durationInFrames}
              trimBefore={p.trimBefore}
              muted={muteOriginal}
            />
          </Sequence>
        ))
      )}
      {captions.map((c, i) => (
        <Sequence key={`c${i}`} from={c.from} durationInFrames={c.durationInFrames}>
          <CaptionView caption={c} style={captionStyle} />
        </Sequence>
      ))}
      {musicSrc ? <Audio src={musicSrc} volume={musicVolume} /> : null}
    </AbsoluteFill>
  );
};
