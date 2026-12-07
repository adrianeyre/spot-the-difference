import { OPTIONS_BY_ID } from './catalogue';
import { colourOf, outfitColours, type AvatarConfig } from './config';

/**
 * Flat 2D portrait of the avatar in its theme/outfit colours (AV11): shown when WebGL is
 * unavailable, and while the 3D avatar loads. Decorative unless given a label.
 */
export function AvatarPortrait({
  config,
  label,
  className,
}: {
  config: AvatarConfig;
  label?: string;
  className?: string;
}) {
  const outfit = outfitColours(config);
  const skin = colourOf(config.skinTone, '#dda57e');
  const hair = colourOf(config.hairColour, '#6a3f26');
  const iris = colourOf(config.eyeColour, '#3b2a22');
  const bald = config.hairStyle === 'hair-bald';
  const long = /long|wavy|flowing|shoulder|bob|braid|locs|fringe/.test(config.hairStyle);
  const hasHat = config.headwear !== 'hat-none';
  const beard = config.facialHair !== 'beard-none';
  const theme = OPTIONS_BY_ID.get(config.theme)?.name ?? '';
  return (
    <svg
      viewBox="0 0 120 140"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-avatar-portrait={theme}
    >
      <ellipse cx="60" cy="134" rx="34" ry="4" fill="#000" opacity="0.08" />
      {/* Body and arms */}
      <rect
        x="20"
        y="96"
        width="18"
        height="24"
        rx="5"
        fill={outfit.primary}
        transform="rotate(25 29 100)"
      />
      <rect
        x="82"
        y="96"
        width="18"
        height="24"
        rx="5"
        fill={outfit.primary}
        transform="rotate(-25 91 100)"
      />
      <rect x="18" y="114" width="13" height="12" rx="3" fill={skin} />
      <rect x="89" y="114" width="13" height="12" rx="3" fill={skin} />
      <rect x="36" y="92" width="48" height="36" rx="8" fill={outfit.primary} />
      <rect x="36" y="112" width="48" height="6" fill={outfit.accent} />
      <rect x="40" y="124" width="17" height="10" rx="3" fill={outfit.secondary} />
      <rect x="63" y="124" width="17" height="10" rx="3" fill={outfit.secondary} />
      {/* Hair behind the head */}
      {!bald && long && <rect x="20" y="30" width="80" height="62" rx="10" fill={hair} />}
      {/* Head */}
      <rect x="24" y="24" width="72" height="66" rx="12" fill={skin} />
      <rect x="18" y="52" width="9" height="14" rx="3" fill={skin} />
      <rect x="93" y="52" width="9" height="14" rx="3" fill={skin} />
      {/* Hair on top */}
      {!bald && (
        <path d="M22 44 Q22 18 60 16 Q98 18 98 44 L98 36 Q80 30 60 32 Q36 30 22 40 Z" fill={hair} />
      )}
      {/* Face */}
      <rect x="44" y="52" width="7" height="12" rx="2" fill={iris} />
      <rect x="69" y="52" width="7" height="12" rx="2" fill={iris} />
      <rect x="45" y="53" width="2.5" height="2.5" fill="#fff" />
      <rect x="70" y="53" width="2.5" height="2.5" fill="#fff" />
      {beard ? (
        <path d="M34 70 Q60 96 86 70 L86 78 Q60 104 34 78 Z" fill={hair} />
      ) : (
        <path
          d="M52 74 Q60 80 68 74"
          stroke="#6b2f2c"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      )}
      {hasHat && <rect x="20" y="14" width="80" height="14" rx="6" fill={outfit.accent} />}
    </svg>
  );
}
