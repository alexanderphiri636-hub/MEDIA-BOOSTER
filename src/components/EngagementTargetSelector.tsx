import { Eye, Heart, MessageCircle, Minus, Plus, RotateCcw, Share2, UserPlus } from 'lucide-react';
import { EngagementTargets } from '../types/mediaBooster';

export const DEFAULT_ENGAGEMENT_TARGETS: EngagementTargets = {
  likes: 1000,
  followers: 500,
  comments: 100,
  views: 5000,
  shares: 250,
};

export const EMPTY_ENGAGEMENT_TARGETS: EngagementTargets = {
  likes: 0,
  followers: 0,
  comments: 0,
  views: 0,
  shares: 0,
};

interface EngagementFieldConfig {
  key: keyof EngagementTargets;
  label: string;
  hint: string;
  sliderMax: number;
  step: number;
  presets: number[];
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

const ENGAGEMENT_FIELDS: EngagementFieldConfig[] = [
  {
    key: 'likes',
    label: 'Likes',
    hint: 'Choose the number of likes',
    sliderMax: 50000,
    step: 50,
    presets: [0, 500, 1000, 5000, 10000, 25000],
    icon: Heart,
    accentClass: 'accent-rose-700 dark:accent-rose-400 text-rose-700 dark:text-rose-400',
  },
  {
    key: 'followers',
    label: 'Followers',
    hint: 'Choose the number of followers',
    sliderMax: 50000,
    step: 50,
    presets: [0, 250, 1000, 2500, 5000, 15000],
    icon: UserPlus,
    accentClass: 'accent-[#1B315E] dark:accent-[#C69749] text-[#1B315E] dark:text-[#C69749]',
  },
  {
    key: 'comments',
    label: 'Comments',
    hint: 'Choose the number of comments',
    sliderMax: 10000,
    step: 10,
    presets: [0, 50, 100, 500, 1000, 5000],
    icon: MessageCircle,
    accentClass: 'accent-[#1B5E43] dark:accent-[#5DC296] text-[#1B5E43] dark:text-[#5DC296]',
  },
  {
    key: 'views',
    label: 'Views',
    hint: 'Choose the number of video views',
    sliderMax: 100000,
    step: 100,
    presets: [0, 1000, 5000, 10000, 25000, 50000],
    icon: Eye,
    accentClass: 'accent-[#8B6428] dark:accent-[#D4A853] text-[#8B6428] dark:text-[#D4A853]',
  },
  {
    key: 'shares',
    label: 'Shares',
    hint: 'Choose the number of shares',
    sliderMax: 25000,
    step: 25,
    presets: [0, 100, 250, 1000, 2500, 10000],
    icon: Share2,
    accentClass: 'accent-[#2D5F91] dark:accent-[#7FB0DE] text-[#2D5F91] dark:text-[#7FB0DE]',
  },
];

export function sumEngagementTargets(targets: EngagementTargets): number {
  return (
    Math.max(0, targets.likes || 0) +
    Math.max(0, targets.followers || 0) +
    Math.max(0, targets.comments || 0) +
    Math.max(0, targets.views || 0) +
    Math.max(0, targets.shares || 0)
  );
}

interface EngagementTargetSelectorProps {
  value: EngagementTargets;
  onChange: (next: EngagementTargets) => void;
  compact?: boolean;
}

export function EngagementTargetSelector({
  value,
  onChange,
  compact = false,
}: EngagementTargetSelectorProps) {
  const totalSelected = sumEngagementTargets(value);

  const updateField = (key: keyof EngagementTargets, raw: number) => {
    const clean = Number.isFinite(raw) ? Math.max(0, Math.min(10_000_000, Math.floor(raw))) : 0;
    onChange({ ...value, [key]: clean });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
            Custom Engagement Selection
          </p>
          <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">
            Select exact target goals for Likes, Followers, Comments, Views, and Shares.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...EMPTY_ENGAGEMENT_TARGETS })}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D8D1C4] dark:border-[#2B364C] text-[11px] font-medium text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#1B315E] dark:hover:border-[#C69749] transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset to 0</span>
        </button>
      </div>

      <div className={`grid ${compact ? 'grid-cols-1 gap-2.5' : 'md:grid-cols-2 gap-3'}`}>
        {ENGAGEMENT_FIELDS.map((field) => {
          const Icon = field.icon;
          const currentVal = value[field.key] ?? 0;
          const sliderVal = Math.min(field.sliderMax, currentVal);

          return (
            <div
              key={field.key}
              className="rounded-lg border border-[#E2DDD2] dark:border-[#242E42] bg-white dark:bg-[#121824] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${field.accentClass}`} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#181A1F] dark:text-[#F4F1EA] leading-tight">
                      {field.label}
                    </p>
                    <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] truncate">
                      {field.hint}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Decrease ${field.label}`}
                    onClick={() => updateField(field.key, currentVal - field.step)}
                    className="w-8 h-8 rounded-md border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] flex items-center justify-center text-[#181A1F] dark:text-[#F4F1EA] hover:border-[#1B315E] dark:hover:border-[#C69749]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    step={1}
                    aria-label={field.label}
                    value={currentVal}
                    onChange={(e) => updateField(field.key, Number(e.target.value))}
                    className="w-24 h-8 px-2 rounded-md border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-right text-xs font-mono font-semibold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] focus:outline-none focus:ring-2 focus:ring-[#1B315E] dark:focus:ring-[#C69749]"
                  />
                  <button
                    type="button"
                    aria-label={`Increase ${field.label}`}
                    onClick={() => updateField(field.key, currentVal + field.step)}
                    className="w-8 h-8 rounded-md border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] flex items-center justify-center text-[#181A1F] dark:text-[#F4F1EA] hover:border-[#1B315E] dark:hover:border-[#C69749]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={field.sliderMax}
                step={field.step}
                aria-label={`${field.label} slider`}
                value={sliderVal}
                onChange={(e) => updateField(field.key, Number(e.target.value))}
                className={`w-full cursor-pointer ${field.accentClass}`}
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {field.presets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateField(field.key, preset)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap ${
                      currentVal === preset
                        ? 'bg-[#1B315E] text-white dark:bg-[#C69749] dark:text-[#0B0F17] font-semibold'
                        : 'bg-[#FAF8F4] dark:bg-[#171F2E] border border-[#E2DDD2] dark:border-[#242E42] text-[#575B66] dark:text-[#A6AEBE] hover:border-[#B88A44]'
                    }`}
                  >
                    {preset === 0 ? '0' : preset >= 1000 ? `${preset / 1000}k` : preset}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2DDD2] dark:border-[#242E42] text-xs tabular-nums">
        <span className="text-[#575B66] dark:text-[#A6AEBE]">
          {value.likes.toLocaleString()} likes · {value.followers.toLocaleString()} followers ·{' '}
          {value.comments.toLocaleString()} comments · {value.views.toLocaleString()} views ·{' '}
          {value.shares.toLocaleString()} shares
        </span>
        <span className="font-mono font-bold text-[#181A1F] dark:text-[#F4F1EA]">
          Total: {totalSelected.toLocaleString()}
        </span>
      </div>
    </div>
  );
}
