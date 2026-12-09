import { useId } from 'react';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import { ServicePlatform, SocialBoosterPlatform } from '../types/mediaBooster';

interface LogoProps {
  platform: ServicePlatform;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LogoProps['size']>, string> = {
  sm: 'w-6 h-6',
  md: 'w-7 h-7',
  lg: 'w-10 h-10',
  xl: 'w-12 h-12',
};

export function SocialBrandLogo({ platform, size = 'md', className = '' }: LogoProps) {
  const uid = useId();
  const igGradId = `igBrandGrad-${uid}`;
  const mpGradId = `mpBrandGrad-${uid}`;
  const sizeCls = `${SIZE_CLASSES[size]} shrink-0 ${className}`.trim();

  if (platform === 'Facebook') {
    return (
      <svg
        viewBox="0 0 48 48"
        className={sizeCls}
        role="img"
        aria-label="Facebook logo"
      >
        <circle cx="24" cy="24" r="22" fill="#1877F2" />
        <path
          d="M29.8 30.2l.95-6.2h-5.95v-4.02c0-1.7.83-3.35 3.5-3.35H31v-5.28s-2.46-.42-4.8-.42c-4.9 0-8.1 2.97-8.1 8.35V24h-5.45v6.2h5.45v15.46a22.1 22.1 0 0 0 6.7 0V30.2h5z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (platform === 'Instagram') {
    return (
      <svg
        viewBox="0 0 48 48"
        className={sizeCls}
        role="img"
        aria-label="Instagram logo"
      >
        <defs>
          <radialGradient id={igGradId} cx="30%" cy="107%" r="150%">
            <stop offset="0%" stopColor="#fdf497" />
            <stop offset="5%" stopColor="#fdf497" />
            <stop offset="45%" stopColor="#fd5949" />
            <stop offset="60%" stopColor="#d6249f" />
            <stop offset="90%" stopColor="#285AEB" />
          </radialGradient>
        </defs>
        <rect x="3" y="3" width="42" height="42" rx="12" fill={`url(#${igGradId})`} />
        <rect
          x="10.5"
          y="10.5"
          width="27"
          height="27"
          rx="8"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.2"
        />
        <circle
          cx="24"
          cy="24"
          r="6.6"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.2"
        />
        <circle cx="32.2" cy="15.8" r="2" fill="#FFFFFF" />
      </svg>
    );
  }

  if (platform === 'TikTok') {
    return (
      <svg
        viewBox="0 0 48 48"
        className={sizeCls}
        role="img"
        aria-label="TikTok logo"
      >
        <rect x="3" y="3" width="42" height="42" rx="12" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />
        {/* Cyan offset layer */}
        <path
          d="M32.4 16.9a8.1 8.1 0 0 1-4.8-5.1v-.7h-4.4v18.1a3.7 3.7 0 1 1-2.6-3.5v-4.5a8.2 8.2 0 1 0 7 8.1V20a12.3 12.3 0 0 0 6.8 2.1v-4.4a8 8 0 0 1-2-.8z"
          fill="#25F4EE"
          transform="translate(-1.3 -1.2)"
        />
        {/* Magenta offset layer */}
        <path
          d="M32.4 16.9a8.1 8.1 0 0 1-4.8-5.1v-.7h-4.4v18.1a3.7 3.7 0 1 1-2.6-3.5v-4.5a8.2 8.2 0 1 0 7 8.1V20a12.3 12.3 0 0 0 6.8 2.1v-4.4a8 8 0 0 1-2-.8z"
          fill="#FE2C55"
          transform="translate(1.3 1.2)"
        />
        {/* Primary crisp white note */}
        <path
          d="M32.4 16.9a8.1 8.1 0 0 1-4.8-5.1v-.7h-4.4v18.1a3.7 3.7 0 1 1-2.6-3.5v-4.5a8.2 8.2 0 1 0 7 8.1V20a12.3 12.3 0 0 0 6.8 2.1v-4.4a8 8 0 0 1-2-.8z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (platform === 'YouTube') {
    return (
      <svg
        viewBox="0 0 48 48"
        className={sizeCls}
        role="img"
        aria-label="YouTube logo"
      >
        <path
          d="M44.2 14.3a5.5 5.5 0 0 0-3.9-3.9C36.8 9.5 24 9.5 24 9.5s-12.8 0-16.3.9a5.5 5.5 0 0 0-3.9 3.9C3 17.8 3 24 3 24s0 6.2.8 9.7a5.5 5.5 0 0 0 3.9 3.9c3.5.9 16.3.9 16.3.9s12.8 0 16.3-.9a5.5 5.5 0 0 0 3.9-3.9c.8-3.5.8-9.7.8-9.7s0-6.2-.8-9.7z"
          fill="#FF0000"
        />
        <polygon points="19.8,30.2 30.8,24 19.8,17.8" fill="#FFFFFF" />
      </svg>
    );
  }

  if (platform === 'X') {
    return (
      <svg
        viewBox="0 0 48 48"
        className={sizeCls}
        role="img"
        aria-label="X logo"
      >
        <rect x="3" y="3" width="42" height="42" rx="11" fill="#0F172A" stroke="#334155" strokeWidth="1.5" />
        <path
          d="M26.4 22.1L35.7 11.5h-2.2l-8.1 9.2-6.4-9.2H11.5l9.7 13.9-9.7 11.1h2.2l8.5-9.7 6.8 9.7h7.5l-10.1-14.4zm-3 3.4l-1-1.4-7.9-11h3.4l6.4 8.9 1 1.4 8.3 11.6h-3.4l-6.8-9.5z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // Multi-Platform emblem
  return (
    <svg
      viewBox="0 0 48 48"
      className={sizeCls}
      role="img"
      aria-label="Multi-Platform logo"
    >
      <defs>
        <linearGradient id={mpGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="12" fill={`url(#${mpGradId})`} />
      <circle cx="17" cy="18" r="4.5" fill="#FFFFFF" />
      <circle cx="31" cy="18" r="4.5" fill="#FFFFFF" fillOpacity="0.85" />
      <circle cx="24" cy="31" r="4.5" fill="#FFFFFF" />
      <path d="M17 18L31 18L24 31Z" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeOpacity="0.9" />
    </svg>
  );
}

interface PlatformOption {
  id: SocialBoosterPlatform;
  name: string;
  subtitle: string;
  accentGlow: string;
}

const CORE_PLATFORM_OPTIONS: PlatformOption[] = [
  {
    id: 'Facebook',
    name: 'Facebook',
    subtitle: 'Pages, Posts & Reels',
    accentGlow: 'hover:border-[#1B315E]/60 dark:hover:border-[#C69749]/60',
  },
  {
    id: 'Instagram',
    name: 'Instagram',
    subtitle: 'Reels, Posts & Profiles',
    accentGlow: 'hover:border-[#1B315E]/60 dark:hover:border-[#C69749]/60',
  },
  {
    id: 'TikTok',
    name: 'TikTok',
    subtitle: 'Spark Videos & Creators',
    accentGlow: 'hover:border-[#1B315E]/60 dark:hover:border-[#C69749]/60',
  },
  {
    id: 'YouTube',
    name: 'YouTube',
    subtitle: 'Videos, Shorts & Channels',
    accentGlow: 'hover:border-[#1B315E]/60 dark:hover:border-[#C69749]/60',
  },
];

interface PlatformSelectorCardsProps {
  selected: SocialBoosterPlatform | 'X';
  onSelect: (platform: SocialBoosterPlatform) => void;
}

export function PlatformSelectorCards({ selected, onSelect }: PlatformSelectorCardsProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {CORE_PLATFORM_OPTIONS.map((item) => {
        const isSelected = selected === item.id;
        return (
          <motion.button
            key={item.id}
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => onSelect(item.id)}
            aria-pressed={isSelected}
            className={`group relative rounded-lg p-3.5 text-left border transition-colors duration-200 flex items-center gap-3 cursor-pointer ${
              isSelected
                ? 'border-[#1B315E] bg-[#F5EFE2] dark:border-[#C69749] dark:bg-[#171F2E] ring-1 ring-[#B88A44]/50 dark:ring-[#D4A853]/50'
                : `border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4] dark:bg-[#0B0F17] ${item.accentGlow}`
            }`}
          >
            <SocialBrandLogo platform={item.id} size="lg" />
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-tight text-[#181A1F] dark:text-[#F4F1EA]">
                {item.name}
              </p>
              <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] truncate mt-0.5">
                {item.subtitle}
              </p>
            </div>
            {isSelected && (
              <span className="absolute top-2 right-2 text-[#1B315E] dark:text-[#C69749]" aria-hidden="true">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
