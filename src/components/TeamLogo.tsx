interface TeamLogoProps {
  shortCode: string;
  primaryColor: string;
  secondaryColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[9px]',
  sm: 'w-8 h-8 text-[10px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-14 h-14 text-sm',
  xl: 'w-16 h-16 text-base',
};

export function TeamLogo({ shortCode, primaryColor, secondaryColor = '#0F172A', size = 'md' }: TeamLogoProps) {
  const code = shortCode.toUpperCase();
  const isLightPrimary = code === 'CSK' || code === 'PBKS' || code === 'SRH';
  const textColor = isLightPrimary ? '#0F172A' : '#FFFFFF';

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-lg shrink-0 select-none ${SIZE_MAP[size]}`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 115%)`,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22)',
      }}
      title={code}
    >
      <svg
        viewBox="0 0 40 40"
        className="w-full h-full"
        aria-hidden="true"
      >
        <path
          d="M20 3.5 L34 9.2 V19.5 C34 27.6 28 33.4 20 36.5 C12 33.4 6 27.6 6 19.5 V9.2 Z"
          fill="none"
          stroke={isLightPrimary ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.34)'}
          strokeWidth="1.4"
        />
        <text
          x="20"
          y="23.5"
          textAnchor="middle"
          fill={textColor}
          fontFamily="'Barlow Condensed', system-ui, sans-serif"
          fontWeight="700"
          fontSize={code.length >= 4 ? '10.5' : code.length === 3 ? '12.5' : '14'}
          letterSpacing="0.04em"
        >
          {code}
        </text>
      </svg>
    </div>
  );
}
