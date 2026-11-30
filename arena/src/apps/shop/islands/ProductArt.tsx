/**
 * Product illustrations drawn in code: one simple SVG per kind of product, painted in the variant's colour
 * (product data). Shading uses the app's own tokens, so no raw colours live here.
 */
import type { ReactNode } from 'react';

interface Props {
  art: string;
  /** Main colour, from the product's colour variants. */
  color: string;
  /** Accessible name; without one the image is decorative. */
  label?: string;
  className?: string;
}

const SHADE = { fill: 'var(--app-text)', opacity: 0.18 };
const LIGHT = { fill: 'var(--app-surface)', opacity: 0.55 };
const SOLE = { fill: 'var(--app-text)', opacity: 0.7 };

function shape(art: string, c: string): ReactNode {
  switch (art) {
    case 'jacket':
      return (
        <>
          <path d="M58 28 72 20q8 8 16 0l14 8 22 40-12 7-8-16v41H56V59l-8 16-12-7z" fill={c} />
          <path d="M80 26v70" stroke="var(--app-surface)" strokeWidth="2.5" opacity="0.7" />
          <path d="M72 20q8 12 16 0l-3 10q-5 4-10 0z" {...SHADE} />
          <rect x="62" y="64" width="12" height="3" rx="1.5" {...LIGHT} />
          <rect x="86" y="64" width="12" height="3" rx="1.5" {...LIGHT} />
        </>
      );
    case 'vest':
      return (
        <>
          <path d="M60 28 72 20q8 10 16 0l12 8q-4 20 6 30v42H54V58q10-10 6-30z" fill={c} />
          <path d="M80 26v74" stroke="var(--app-surface)" strokeWidth="2.5" opacity="0.7" />
          {[44, 58, 72, 86].map((y) => (
            <path key={y} d={`M56 ${y}h48`} stroke="var(--app-text)" strokeWidth="1.5" opacity="0.18" />
          ))}
        </>
      );
    case 'boot':
      return (
        <>
          <path d="M50 26h30l2 44q30 2 38 16v10H46V58z" fill={c} />
          <rect x="44" y="96" width="78" height="8" rx="3" {...SOLE} />
          {[36, 46, 56, 66].map((y) => (
            <path key={y} d={`M62 ${y}h16`} stroke="var(--app-surface)" strokeWidth="2" opacity="0.75" />
          ))}
          <path d="M50 26h30v8H50z" {...SHADE} />
        </>
      );
    case 'shoe':
    case 'slipper':
      return (
        <>
          <path
            d={
              art === 'shoe'
                ? 'M36 70q22-16 40-12 22 14 48 20 8 6 4 16H36z'
                : 'M34 74q10-20 40-18 30 6 52 22 4 8 0 16H34z'
            }
            fill={c}
          />
          <rect x="34" y="92" width="96" height="8" rx="3" {...SOLE} />
          {art === 'shoe' &&
            [62, 70, 78].map((x) => (
              <path
                key={x}
                d={`M${x} ${62 + (x - 62) / 2}l6 4`}
                stroke="var(--app-surface)"
                strokeWidth="2"
              />
            ))}
          {art === 'slipper' && (
            <path
              d="M40 80q30-6 84 4"
              stroke="var(--app-surface)"
              strokeWidth="2"
              opacity="0.6"
              fill="none"
            />
          )}
        </>
      );
    case 'sandal':
      return (
        <>
          <rect x="34" y="84" width="96" height="10" rx="5" {...SOLE} />
          <path d="M56 84q8-26 26-26t26 26" stroke={c} strokeWidth="8" fill="none" />
          <path d="M40 84q4-16 16-18" stroke={c} strokeWidth="7" fill="none" />
        </>
      );
    case 'pack':
      return (
        <>
          <rect x="50" y="26" width="60" height="76" rx="16" fill={c} />
          <path d="M50 46q30-14 60 0V40q0-14-14-14H64q-14 0-14 14z" {...SHADE} />
          <rect x="60" y="64" width="40" height="28" rx="8" {...LIGHT} />
          <path d="M66 26q14-12 28 0" stroke={c} strokeWidth="5" fill="none" />
        </>
      );
    case 'hippack':
      return (
        <>
          <path d="M22 62q58 12 116 0" stroke="var(--app-text)" strokeWidth="4" opacity="0.4" fill="none" />
          <rect x="46" y="52" width="68" height="40" rx="18" fill={c} />
          <path
            d="M52 66q28 10 56 0"
            stroke="var(--app-surface)"
            strokeWidth="2.5"
            opacity="0.75"
            fill="none"
          />
        </>
      );
    case 'duffel':
      return (
        <>
          <path
            d="M60 50q0-16 20-16t20 16"
            stroke="var(--app-text)"
            strokeWidth="4"
            opacity="0.45"
            fill="none"
          />
          <rect x="28" y="48" width="104" height="50" rx="24" fill={c} />
          <path d="M40 60h80" stroke="var(--app-surface)" strokeWidth="2.5" opacity="0.75" />
          <rect x="70" y="70" width="20" height="14" rx="3" {...SHADE} />
        </>
      );
    case 'tent':
      return (
        <>
          <path d="M24 98 80 28l56 70z" fill={c} />
          <path d="M80 28 64 98h32z" {...LIGHT} />
          <path d="M80 28v70" stroke="var(--app-text)" strokeWidth="1.5" opacity="0.35" />
          <rect x="18" y="98" width="124" height="4" rx="2" {...SOLE} />
        </>
      );
    case 'sleepingbag':
      return (
        <>
          <path d="M62 20h36q10 0 10 12l-6 66q0 4-6 4H64q-6 0-6-4l-6-66q0-12 10-12z" fill={c} />
          <ellipse cx="80" cy="34" rx="16" ry="9" {...LIGHT} />
          {[54, 68, 82].map((y) => (
            <path key={y} d={`M58 ${y}h44`} stroke="var(--app-text)" strokeWidth="1.5" opacity="0.2" />
          ))}
        </>
      );
    case 'pad':
      return (
        <>
          <rect x="34" y="38" width="92" height="52" rx="10" fill={c} transform="rotate(-8 80 64)" />
          {[50, 64, 78, 92, 106].map((x) => (
            <path
              key={x}
              d={`M${x} 42v44`}
              stroke="var(--app-text)"
              strokeWidth="1.5"
              opacity="0.22"
              transform="rotate(-8 80 64)"
            />
          ))}
        </>
      );
    case 'stove':
      return (
        <>
          <rect x="62" y="64" width="36" height="36" rx="10" fill={c} />
          <rect x="74" y="50" width="12" height="16" rx="2" {...SOLE} />
          <path
            d="M56 50h48M62 50l-6-10M98 50l6-10M80 50V38"
            stroke="var(--app-text)"
            strokeWidth="3"
            opacity="0.6"
          />
          <path d="M74 32q6-10 6-16 6 8 6 16" fill="var(--app-warning)" opacity="0.8" />
        </>
      );
    case 'lantern':
      return (
        <>
          <path d="M68 30q12-16 24 0" stroke="var(--app-text)" strokeWidth="3" opacity="0.55" fill="none" />
          <rect x="62" y="30" width="36" height="10" rx="3" fill={c} />
          <rect x="64" y="40" width="32" height="44" rx="6" fill="var(--app-surface)" />
          <circle cx="80" cy="62" r="10" fill="var(--app-warning)" opacity="0.6" />
          <rect x="60" y="84" width="40" height="14" rx="4" fill={c} />
        </>
      );
    case 'socks':
      return (
        <>
          <path d="M62 22h24v50q0 8 8 12l14 6q10 6 4 14-4 6-12 2l-34-14q-4-2-4-8z" fill={c} />
          <rect x="62" y="22" width="24" height="10" {...LIGHT} />
          <path d="M98 88q6 2 10 8" stroke="var(--app-surface)" strokeWidth="3" opacity="0.7" fill="none" />
        </>
      );
    case 'beanie':
      return (
        <>
          <circle cx="80" cy="30" r="9" fill={c} />
          <path d="M46 80q0-44 34-44t34 44z" fill={c} />
          <rect x="44" y="76" width="72" height="18" rx="6" fill={c} />
          {[52, 62, 72, 82, 92, 102].map((x) => (
            <path key={x} d={`M${x} 78v14`} stroke="var(--app-text)" strokeWidth="2" opacity="0.22" />
          ))}
        </>
      );
    case 'headlamp':
      return (
        <>
          <ellipse cx="80" cy="64" rx="44" ry="22" stroke={c} strokeWidth="8" fill="none" />
          <rect x="66" y="70" width="28" height="22" rx="6" fill="var(--app-text)" opacity="0.75" />
          <circle cx="80" cy="81" r="7" fill="var(--app-warning)" opacity="0.85" />
        </>
      );
    case 'bottle':
      return (
        <>
          <rect x="70" y="18" width="20" height="12" rx="3" {...SOLE} />
          <rect x="62" y="30" width="36" height="74" rx="12" fill={c} />
          <rect x="62" y="56" width="36" height="20" {...LIGHT} />
        </>
      );
    case 'poles':
      return (
        <>
          {[62, 96].map((x, i) => (
            <g key={x} transform={`rotate(${i ? 8 : -8} ${x} 64)`}>
              <rect x={x - 5} y="18" width="10" height="22" rx="4" fill={c} />
              <path d={`M${x} 40v62`} stroke="var(--app-text)" strokeWidth="3" opacity="0.55" />
              <circle cx={x} cy="92" r="6" {...SHADE} />
            </g>
          ))}
        </>
      );
    case 'gloves':
      return (
        <>
          <path
            d="M58 100V60q0-6 6-6V30q0-6 5-6t5 6v22V24q0-6 5-6t5 6v28V28q0-6 5-6t5 6v30l8-10q5-5 9 0 3 4-1 9l-14 22v21z"
            fill={c}
          />
          <rect x="58" y="92" width="44" height="10" rx="3" {...SHADE} />
        </>
      );
    default:
      return <rect x="50" y="30" width="60" height="64" rx="10" fill={c} />;
  }
}

export function ProductArt({ art, color, label, className }: Props) {
  return (
    <svg
      viewBox="0 0 160 120"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <rect width="160" height="120" fill="var(--app-raised)" />
      {shape(art, color)}
    </svg>
  );
}
