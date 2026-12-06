import { Stage } from '../stageshow/kit';
import { SceneDefs } from '../scene/SceneDefs';
import { generateLevel } from '../generator/level';
import { Picture } from './Picture';
import './look.css';

const LEVEL = generateLevel(1);
const CLOSE = { x: 420, y: 234, w: 320, h: 240 };

/**
 * The 404 illustration: a close crop of level 1 where something is missing, with a hint's amber
 * ring on the spot. A still; decorative, the page says what happened.
 */
export function NotFoundArt() {
  return (
    <Stage width={360} height={146} className="sd-look sd-how sd-404">
      {() => (
        <>
          <SceneDefs />
          <div className="sd-how__pair">
            <Picture
              level={LEVEL}
              which="original"
              name="a"
              view={CLOSE}
              hint={0}
              className="sd-how__pic"
            />
            <Picture
              level={LEVEL}
              which="altered"
              name="b"
              view={CLOSE}
              hint={0}
              className="sd-how__pic"
            />
          </div>
        </>
      )}
    </Stage>
  );
}

export default NotFoundArt;
