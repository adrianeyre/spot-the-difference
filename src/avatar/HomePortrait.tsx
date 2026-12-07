import { AvatarPortrait } from './AvatarPortrait';
import { useAvatarConfig } from './state';

/** The player's avatar as a 2D portrait on Home when WebGL is unavailable (AV11). */
export default function HomePortrait({ className }: { className?: string }) {
  const avatar = useAvatarConfig();
  return avatar ? <AvatarPortrait config={avatar} className={className} /> : null;
}
