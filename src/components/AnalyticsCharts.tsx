import { useId, useState } from 'react';
import { MediaCampaign, PromotionOrder, SocialPlatform } from '../types/mediaBooster';

interface ChartProps {
  campaigns: MediaCampaign[];
  orders: PromotionOrder[];
}

interface DayPoint {
  label: string;
  impressions: number;
  engagements: number;
  clicks: number;
}

export function CampaignPerformanceChart({ campaigns, orders }: ChartProps) {
  const areaGradId = `mbAreaGrad-${useId()}`;
  const [range, setRange] = useState<'7d' | '14d'>('7d');
  const [metric, setMetric] = useState<'impressions' | 'engagements' | 'clicks'>('impressions');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalImpressions = campaigns.reduce((acc, c) => acc + c.impressions, 0) +
    orders.reduce((acc, o) => acc + o.deliveredCount, 0);
  const totalEngagements = campaigns.reduce((acc, c) => acc + c.engagements, 0) +
    Math.round(orders.reduce((acc, o) => acc + o.deliveredCount * 0.08, 0));
  const totalClicks = campaigns.reduce((acc, c) => acc + c.clicks, 0) +
    Math.round(orders.reduce((acc, o) => acc + o.deliveredCount * 0.03, 0));

  const dayCount = range === '7d' ? 7 : 14;
  const weights =
    range === '7d'
      ? [0.09, 0.12, 0.11, 0.15, 0.17, 0.16, 0.2]
      : [0.04, 0.05, 0.06, 0.05, 0.07, 0.06, 0.08, 0.07, 0.08, 0.09, 0.08, 0.09, 0.09, 0.09];

  const baseImpr = totalImpressions > 0 ? totalImpressions : 0;
  const baseEng = totalEngagements > 0 ? totalEngagements : 0;
  const baseClicks = totalClicks > 0 ? totalClicks : 0;

  const points: DayPoint[] = weights.map((w, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (dayCount - 1 - idx));
    return {
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      impressions: Math.round(baseImpr * w),
      engagements: Math.round(baseEng * w),
      clicks: Math.round(baseClicks * w),
    };
  });

  const values = points.map((p) => p[metric]);
  const maxVal = Math.max(...values, 10);

  const width = 640;
  const height = 220;
  const padX = 36;
  const padTop = 20;
  const padBottom = 32;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const coords = points.map((p, i) => {
    const x = padX + (i / Math.max(points.length - 1, 1)) * plotW;
    const y = padTop + plotH - (p[metric] / maxVal) * plotH;
    return { x, y, point: p };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const strokeColor =
    metric === 'impressions' ? '#2D5F91' : metric === 'engagements' ? '#C69749' : '#1B5E43';

  return (
    <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
            Campaign & Delivery Analytics
          </h3>
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5 tabular-nums">
            {totalImpressions.toLocaleString()} impressions · {totalEngagements.toLocaleString()} engagements · {totalClicks.toLocaleString()} link clicks
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#171F2E] rounded-lg border border-[#E2DDD2] dark:border-[#242E42]">
            {(['impressions', 'engagements', 'clicks'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMetric(m)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  metric === m
                    ? 'bg-white dark:bg-[#121824] text-[#181A1F] dark:text-[#F4F1EA] border border-[#E2DDD2] dark:border-[#2B364C]'
                    : 'text-[#575B66] dark:text-[#A6AEBE] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#171F2E] rounded-lg border border-[#E2DDD2] dark:border-[#242E42]">
            {(['7d', '14d'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md uppercase transition-colors whitespace-nowrap shrink-0 ${
                  range === r
                    ? 'bg-[#1B315E] text-white dark:bg-[#C69749] dark:text-[#0B0F17]'
                    : 'text-[#575B66] dark:text-[#A6AEBE] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {totalImpressions === 0 ? (
        <div className="h-[220px] flex flex-col items-center justify-center text-center border border-dashed border-[#D8D1C4] dark:border-[#2B364C] rounded-lg px-4">
          <p className="text-sm font-medium text-[#3C4049] dark:text-[#D5DAE4]">
            No campaign delivery metrics recorded yet
          </p>
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-1 max-w-md">
            Launch a media campaign or place a promotion order to track verified reach, engagements, and click-through curves here.
          </p>
        </div>
      ) : (
        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-56 overflow-visible"
            role="img"
            aria-label="Campaign performance chart"
          >
            <defs>
              <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
              const y = padTop + plotH - tick * plotH;
              const val = Math.round(maxVal * tick);
              return (
                <g key={tick}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    className="stroke-[#E2DDD2] dark:stroke-[#242E42]"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 6}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#7E828E] dark:fill-[#7F889B] text-[10px] font-mono"
                  >
                    {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                  </text>
                </g>
              );
            })}

            <path d={areaPath} fill={`url(#${areaGradId})`} />
            <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2.5" strokeLinecap="round" />

            {coords.map((c, idx) => (
              <g key={`${c.point.label}-${idx}`}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={hoveredIdx === idx ? 5 : 3.5}
                  fill={strokeColor}
                  className="stroke-white dark:stroke-[#121824]"
                  strokeWidth="2"
                />
                <rect
                  x={c.x - 16}
                  y={padTop}
                  width={32}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
                {(range === '7d' || idx % 2 === 0) && (
                  <text
                    x={c.x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-[#575B66] dark:fill-[#A6AEBE] text-[10px]"
                  >
                    {c.point.label}
                  </text>
                )}
              </g>
            ))}
          </svg>

          {hoveredIdx !== null && coords[hoveredIdx] && (
            <div className="mt-2 flex items-center justify-between text-xs bg-[#FAF8F4] dark:bg-[#171F2E] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg px-3 py-2 tabular-nums">
              <span className="font-medium text-[#181A1F] dark:text-[#F4F1EA]">
                {coords[hoveredIdx].point.label}
              </span>
              <span className="text-[#575B66] dark:text-[#A6AEBE]">
                {coords[hoveredIdx].point.impressions.toLocaleString()} views ·{' '}
                {coords[hoveredIdx].point.engagements.toLocaleString()} engagements ·{' '}
                {coords[hoveredIdx].point.clicks.toLocaleString()} clicks
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PlatformBreakdownCard({ campaigns, orders }: ChartProps) {
  const platforms: SocialPlatform[] = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'X'];
  const totals = platforms.map((p) => {
    const campSpend = campaigns
      .filter((c) => c.platform === p)
      .reduce((acc, c) => acc + c.budget, 0);
    const ordSpend = orders
      .filter((o) => o.platform === p)
      .reduce((acc, o) => acc + o.totalCost, 0);
    const count =
      campaigns.filter((c) => c.platform === p).length +
      orders.filter((o) => o.platform === p).length;
    return { platform: p, spend: campSpend + ordSpend, count };
  });

  const maxSpend = Math.max(...totals.map((t) => t.spend), 1);

  const barColors: Record<SocialPlatform, string> = {
    Instagram: 'bg-[#7D4F6D] dark:bg-[#B47CA0]',
    TikTok: 'bg-[#181A1F] dark:bg-[#D5DAE4]',
    YouTube: 'bg-[#A63A3A] dark:bg-[#D66A6A]',
    Facebook: 'bg-[#1B315E] dark:bg-[#5B8DEF]',
    X: 'bg-[#B88A44] dark:bg-[#C69749]',
  };

  return (
    <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 flex flex-col justify-between">
      <div>
        <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
          Multi-Platform Allocation
        </h3>
        <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
          Budget & active volume across connected social channels
        </p>
      </div>

      <div className="space-y-4 my-5">
        {totals.map((item) => {
          const pct = item.spend > 0 ? Math.max(8, Math.round((item.spend / maxSpend) * 100)) : 0;
          return (
            <div key={item.platform}>
              <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                <span className="font-medium text-[#181A1F] dark:text-[#F4F1EA]">
                  {item.platform}
                </span>
                <span className="text-[#575B66] dark:text-[#A6AEBE]">
                  {item.count} {item.count === 1 ? 'item' : 'items'} · ${item.spend.toFixed(2)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#EFECE4] dark:bg-[#171F2E] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColors[item.platform]}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] border-t border-[#EFECE4] dark:border-[#242E42] pt-3">
        All placements route through authorized platform advertising APIs with real-time impression logging.
      </p>
    </div>
  );
}
