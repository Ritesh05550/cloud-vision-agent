interface EditorialPortraitVisualProps {
  value: string;
  variant?: 'card' | 'mini' | 'lightbox';
}

export function isMonogramImageUrl(url: string): boolean {
  return url.startsWith('monogram:');
}

export function parseMonogramValue(value: string) {
  const parts = value.split(':');
  // Supports both monogram:VT:cinema:Title:Subtitle and legacy monogram:VT:Title:Subtitle
  if (parts.length >= 5) {
    return {
      initials: (parts[1] || 'AI').slice(0, 3),
      motif: parts[2] || 'star',
      title: parts[3] || 'Catalog Profile',
      subtitle: parts.slice(4).join(':') || 'Public Figure Profile',
    };
  }
  return {
    initials: (parts[1] || 'AI').slice(0, 3),
    motif: 'star',
    title: parts[2] || 'Catalog Profile',
    subtitle: parts[3] || 'Public Figure Profile',
  };
}

function RoleMotifSvg({ motif }: { motif: string }) {
  switch (motif) {
    case 'cinema':
    case 'director':
      return (
        <g stroke="#E5C17B" strokeWidth="1.35" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <rect x="87" y="25" width="26" height="16" rx="2.5" />
          <circle cx="94" cy="33" r="2.2" />
          <circle cx="106" cy="33" r="2.2" />
          <path d="M113 30 L118 27 V39 L113 36" />
        </g>
      );
    case 'tech':
    case 'ai':
      return (
        <g stroke="#E5C17B" strokeWidth="1.3" fill="none" strokeLinecap="round">
          <circle cx="100" cy="33" r="5" />
          <path d="M100 23 V28 M100 38 V43 M90 33 H95 M105 33 H110" />
          <circle cx="100" cy="33" r="1.6" fill="#E5C17B" />
        </g>
      );
    case 'music':
      return (
        <g stroke="#E5C17B" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M95 40 V26 L108 23 V37" />
          <circle cx="92" cy="40" r="3" />
          <circle cx="105" cy="37" r="3" />
        </g>
      );
    case 'space':
      return (
        <g stroke="#E5C17B" strokeWidth="1.35" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="100" cy="33" rx="14" ry="5" transform="rotate(-18 100 33)" />
          <circle cx="100" cy="33" r="3.5" fill="#E5C17B" fillOpacity="0.25" />
        </g>
      );
    case 'books':
      return (
        <g stroke="#E5C17B" strokeWidth="1.35" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M100 28 C95 25 89 26 87 28 V41 C90 39 95 39 100 41 C105 39 110 39 113 41 V28 C111 26 105 25 100 28 Z" />
          <path d="M100 28 V41" />
        </g>
      );
    case 'enterprise':
    case 'growth':
      return (
        <g stroke="#E5C17B" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M88 40 L96 33 L102 36 L112 25" />
          <path d="M106 25 H112 V31" />
        </g>
      );
    case 'design':
      return (
        <g stroke="#E5C17B" strokeWidth="1.35" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M100 23 L103 30 L110 33 L103 36 L100 43 L97 36 L90 33 L97 30 Z" />
        </g>
      );
    default:
      return (
        <g stroke="#E5C17B" strokeWidth="1.35" fill="none">
          <circle cx="100" cy="33" r="5" />
        </g>
      );
  }
}

export function EditorialPortraitVisual({
  value,
  variant = 'card',
}: EditorialPortraitVisualProps) {
  const { initials, motif, title, subtitle } = parseMonogramValue(value);
  const accessibleLabel = `Monogram portrait for ${title}`;

  if (variant === 'mini') {
    return (
      <svg
        viewBox="0 0 48 48"
        role="img"
        aria-label={accessibleLabel}
        className="w-12 h-12 rounded-lg border border-[#DED4C4] dark:border-[#2F4D3E] shrink-0"
      >
        <title>{accessibleLabel}</title>
        <defs>
          <linearGradient id={`miniGrad-${initials}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E4D3B" />
            <stop offset="100%" stopColor="#11241B" />
          </linearGradient>
        </defs>
        <rect width="48" height="48" rx="8" fill={`url(#miniGrad-${initials})`} />
        <circle cx="24" cy="24" r="17" fill="none" stroke="#B47B2B" strokeOpacity="0.6" strokeWidth="1" />
        <text
          x="24"
          y="29"
          textAnchor="middle"
          fill="#FAF7F2"
          fontSize="14"
          fontWeight="700"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {initials}
        </text>
      </svg>
    );
  }

  const wrapperClass =
    variant === 'lightbox'
      ? 'w-full max-w-md aspect-square rounded-2xl shadow-inner'
      : 'w-full h-full rounded-lg';

  const gradId = `cardGrad-${variant}-${initials}`;

  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={accessibleLabel}
      className={wrapperClass}
    >
      <title>{accessibleLabel}</title>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E4D3B" />
          <stop offset="55%" stopColor="#16382B" />
          <stop offset="100%" stopColor="#0E2119" />
        </linearGradient>
      </defs>

      <rect width="200" height="200" rx="10" fill={`url(#${gradId})`} />

      {/* Subtle architectural hairline frame */}
      <rect
        x="8"
        y="8"
        width="184"
        height="184"
        rx="7"
        fill="none"
        stroke="#E5C17B"
        strokeOpacity="0.32"
        strokeWidth="1"
      />

      {/* Corner cranberry & evergreen holiday dots */}
      <circle cx="18" cy="18" r="2.2" fill="#A62626" />
      <circle cx="182" cy="18" r="2.2" fill="#E5C17B" fillOpacity="0.8" />

      {/* Role-specific SVG motif at top */}
      <RoleMotifSvg motif={motif} />

      {/* Concentric gold & evergreen monogram medallion */}
      <circle
        cx="100"
        cy="95"
        r="38"
        fill="#12281F"
        stroke="#B47B2B"
        strokeWidth="1.6"
      />
      <circle
        cx="100"
        cy="95"
        r="33"
        fill="none"
        stroke="#E5C17B"
        strokeOpacity="0.45"
        strokeDasharray="2 3"
        strokeWidth="1"
      />

      <text
        x="100"
        y="105"
        textAnchor="middle"
        fill="#FAF7F2"
        fontSize="28"
        fontWeight="700"
        letterSpacing="-0.5"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {initials}
      </text>

      {/* Catalog name & role caption */}
      <text
        x="100"
        y="157"
        textAnchor="middle"
        fill="#FAF7F2"
        fontSize="13.5"
        fontWeight="700"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {title.length > 21 ? `${title.slice(0, 20)}…` : title}
      </text>

      <text
        x="100"
        y="175"
        textAnchor="middle"
        fill="#D7E2DC"
        fontSize="9.5"
        fontWeight="500"
        style={{ fontFamily: 'var(--font-sans)' }}
      >
        {subtitle.length > 34 ? `${subtitle.slice(0, 33)}…` : subtitle}
      </text>
    </svg>
  );
}
