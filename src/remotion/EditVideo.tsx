import {AbsoluteFill, useVideoConfig} from 'remotion';
import {Video} from '@remotion/media';
import {coverBox} from '../lib/aspect';

export type EditVideoProps = {
  src: string;
  sourceWidth: number;
  sourceHeight: number;
  focusX: number;
  focusY: number;
};

// Bước 1: chỉ đặt clip vào khung theo khổ đã chọn.
// Các bước sau thêm cắt, caption, zoom, sticker, look màu vào đây.
export const EditVideo: React.FC<EditVideoProps> = ({src, sourceWidth, sourceHeight, focusX, focusY}) => {
  const {width, height} = useVideoConfig();
  const box = coverBox(width, height, sourceWidth, sourceHeight, focusX, focusY);
  return (
    <AbsoluteFill style={{backgroundColor: 'black', overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height}}>
        <Video src={src} objectFit="fill" style={{width: '100%', height: '100%'}} />
      </div>
    </AbsoluteFill>
  );
};
