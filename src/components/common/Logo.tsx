import React from 'react';

export const VINELINK_LOGO_SRC =
  '/assets/aistudio/file_00000000e6d48210921b6fadd7bd7c8b_3f43b0a1.png';

interface LogoProps {
  variant?: 'light' | 'dark' | 'auto';
  size?: 'sm' | 'md' | 'lg';
  showChurchName?: boolean;
}

export const Logo: React.FC<LogoProps> = ({
  variant = 'auto',
  size = 'md',
  showChurchName = true,
}) => {
  const imageHeights = {
    sm: 'h-11',
    md: 'h-14',
    lg: 'h-20',
  };

  const containerPadding = {
    sm: 'px-2 py-1 rounded-lg',
    md: 'px-2.5 py-1 rounded-xl',
    lg: 'px-3.5 py-2 rounded-2xl',
  };

  const isLight = variant === 'light';

  return (
    <div className="flex items-center gap-3 group select-none">
      <div
        className={`inline-flex items-center justify-center shrink-0 transition-colors ${
          containerPadding[size]
        } ${
          isLight
            ? 'bg-[#FFFDF6] border border-[#DCE4D3]/35 shadow-sm'
            : 'bg-white/90 border border-[#E9E2D0]/80 shadow-2xs'
        }`}
      >
        <img
          src={VINELINK_LOGO_SRC}
          alt="VineLink — Connect · Engage · Grow"
          className={`${imageHeights[size]} w-auto object-contain block`}
        />
      </div>

      {showChurchName && (
        <div
          className={`flex flex-col leading-tight border-l pl-3 ${
            isLight ? 'border-[#DCE4D3]/25' : 'border-[#E9E2D0]'
          }`}
        >
          <span
            className={`text-[11px] font-bold tracking-wider uppercase whitespace-nowrap ${
              isLight ? 'text-[#FFFDF6]' : 'text-[#292D25]'
            }`}
          >
            RCCG True Vine
          </span>
          <span
            className={`text-[10px] font-medium tracking-widest uppercase whitespace-nowrap ${
              isLight ? 'text-[#DCE4D3]/80' : 'text-[#74796D]'
            }`}
          >
            Assembly
          </span>
        </div>
      )}
    </div>
  );
};
