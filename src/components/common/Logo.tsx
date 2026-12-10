import React from 'react';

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
  const iconSizes = {
    sm: 'w-9 h-9 rounded-lg',
    md: 'w-11 h-11 rounded-xl',
    lg: 'w-14 h-14 rounded-xl',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  const isLight = variant === 'light';

  return (
    <div className="flex items-center gap-3 group select-none">
      <div
        className={`${iconSizes[size]} flex items-center justify-center shrink-0 border transition-colors ${
          isLight
            ? 'bg-[#FFFDF6] border-[#DCE4D3]/30 text-[#3F5135]'
            : 'bg-[#3F5135] border-[#536B43]/40 text-[#FFFDF6]'
        }`}
      >
        <svg
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-3/5 h-3/5"
          aria-hidden="true"
        >
          {/* Minimalist architectural vine V-stem and paired branching leaves */}
          <path
            d="M8.5 9.5C11.5 16.5 14.5 22.5 18 27.5C21.5 22.5 24.5 16.5 27.5 9.5"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M18 27.5V16.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M18 16.5C18 13 20.8 10.5 24 10.5C24 13.8 21.5 16.5 18 16.5Z"
            fill={isLight ? '#536B43' : '#DCE4D3'}
          />
          <path
            d="M18 19.5C18 16 15.2 13.5 12 13.5C12 16.8 14.5 19.5 18 19.5Z"
            fill={isLight ? '#879779' : '#879779'}
          />
        </svg>
      </div>
      <div className="flex flex-col leading-tight">
        <span
          className={`font-bold ${textSizes[size]} tracking-tight whitespace-nowrap ${
            isLight ? 'text-white' : 'text-[#292D25]'
          }`}
        >
          Vine<span className={isLight ? 'text-[#DCE4D3]' : 'text-[#536B43]'}>Link</span>
        </span>
        {showChurchName && (
          <span
            className={`text-[10px] font-medium tracking-wide uppercase whitespace-nowrap ${
              isLight ? 'text-[#DCE4D3]/80' : 'text-[#74796D]'
            }`}
          >
            RCCG True Vine Assembly
          </span>
        )}
      </div>
    </div>
  );
};
