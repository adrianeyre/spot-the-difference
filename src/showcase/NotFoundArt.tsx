import { Stage } from '../stageshow/kit';
import { closeUp, useDemoLevel } from './demoLevel';
import { Picture } from './Picture';
import './look.css';
import './howto-demos.css';

/**
 * The 404 illustration: a close crop of level 1 where something is missing, with a hint's amber
 * ring on the spot. A still; decorative, the page says what happened.
 */
export function NotFoundArt() {
  const level = useDemoLevel('classic', 1);
  const close = level && closeUp(level);
  return (
    <Stage width={360} height={146} className="sd-look sd-how sd-404">
      {() =>
        level &&
        close && (
          <div className="sd-how__pair">
            <Picture
              level={level}
              which="original"
              name="a"
              view={close}
              hint={0}
              className="sd-how__pic"
            />
            <Picture
              level={level}
              which="altered"
              name="b"
              view={close}
              hint={0}
              className="sd-how__pic"
            />
          </div>
        )
      }
    </Stage>
  );
}

export default NotFoundArt;
