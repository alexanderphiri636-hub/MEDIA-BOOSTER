import { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Link2, ShieldCheck, Sparkles } from 'lucide-react';
import { placePromotionOrder } from '../services/firestoreService';
import {
  EngagementTargets,
  MarketingService,
  PromotionOrder,
  SocialBoosterPlatform,
  UserAccount,
} from '../types/mediaBooster';
import { isValidHttpUrl, LIMITS } from '../utils/validation';
import {
  DEFAULT_ENGAGEMENT_TARGETS,
  EngagementTargetSelector,
  sumEngagementTargets,
} from './EngagementTargetSelector';
import { PlatformSelectorCards, SocialBrandLogo } from './SocialBrandLogos';

interface FreeOrderDashboardProps {
  profile: UserAccount;
  services: MarketingService[];
  existingOrders: PromotionOrder[];
  onOrderSubmitted: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function FreeOrderDashboard({
  profile,
  services,
  existingOrders,
  onOrderSubmitted,
  onNotify,
}: FreeOrderDashboardProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<SocialBoosterPlatform>('Instagram');
  const [targetUrl, setTargetUrl] = useState('');
  const [targets, setTargets] = useState<EngagementTargets>({ ...DEFAULT_ENGAGEMENT_TARGETS });
  const [quantityInput, setQuantityInput] = useState<string>(() =>
    String(sumEngagementTargets(DEFAULT_ENGAGEMENT_TARGETS))
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const parsedQuantity = Math.max(
    0,
    Math.min(10_000_000, Math.floor(Number(quantityInput) || 0))
  );

  const matchingService = services.find(
    (s) => s.active && !s.id.startsWith('catalog-') && s.platform === selectedPlatform
  );

  const handleTargetsChange = (next: EngagementTargets) => {
    setTargets(next);
    const total = sumEngagementTargets(next);
    setQuantityInput(String(total > 0 ? total : 1));
  };

  const handleSubmitFreeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidHttpUrl(targetUrl)) {
      onNotify('error', 'Enter a valid post, video, or profile URL starting with https://.');
      return;
    }

    const totalTargets = sumEngagementTargets(targets);
    const finalQuantity = Math.floor(parsedQuantity > 0 ? parsedQuantity : totalTargets);

    if (finalQuantity < 1 || finalQuantity > 10_000_000) {
      onNotify(
        'error',
        'Choose at least 1 Like, Follower, Comment, View, Share, or Quantity to submit your free order.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await placePromotionOrder({
        user: profile,
        service: matchingService,
        platform: selectedPlatform,
        targetUrl: targetUrl.trim(),
        quantity: finalQuantity,
        notes: notes.trim() || undefined,
        engagementTargets: targets,
        existingOrders,
      });
      setTargetUrl('');
      setNotes('');
      await onOrderSubmitted();
      onNotify(
        'success',
        `Free ${selectedPlatform} order submitted ($0.00) and queued for admin approval.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to submit free order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="relative rounded-lg border border-[#E2DDD2] dark:border-[#242E42] bg-white dark:bg-[#121824] overflow-hidden"
    >
      {/* Classic Navy & Antique Brass Top Accent */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#1B315E] via-[#C69749] to-[#1B315E]" />

      <div className="p-5 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#EFECE4] dark:border-[#242E42]">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-lg bg-[#FAF8F4] dark:bg-[#171F2E] border border-[#E2DDD2] dark:border-[#2B364C] shrink-0">
              <SocialBrandLogo platform={selectedPlatform} size="lg" />
            </div>
            <div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                  Free Order Dashboard
                </h2>
                <span className="text-[11px] font-mono font-semibold text-[#1B5E43] dark:text-[#5DC296]">
                  $0.00 Free Submission · No Checkout Required
                </span>
              </div>
              <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-1">
                Click a social platform logo below, choose your exact Likes, Followers, Comments, Views, and Shares, and submit your request with zero payment or deposit required.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4] dark:bg-[#171F2E] text-xs shrink-0">
            <span className="text-[#575B66] dark:text-[#A6AEBE]">Selected Platform:</span>
            <SocialBrandLogo platform={selectedPlatform} size="sm" />
            <span className="font-semibold text-[#181A1F] dark:text-[#F4F1EA]">{selectedPlatform}</span>
          </div>
        </div>

        <form onSubmit={handleSubmitFreeOrder} className="space-y-5">
          {/* 1. Clickable Authentic Brand Logos */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#575B66] dark:text-[#A6AEBE]">
              1. Click a Social Media Platform Logo
            </label>
            <PlatformSelectorCards
              selected={selectedPlatform}
              onSelect={(platform) => setSelectedPlatform(platform)}
            />
          </div>

          {/* 2. Post or Profile URL & Quantity Selection */}
          <div className="grid md:grid-cols-12 gap-4">
            <div className="md:col-span-8">
              <label
                htmlFor="free-order-url"
                className="block text-xs font-semibold text-[#3C4049] dark:text-[#D5DAE4] mb-1.5"
              >
                2. Post, Video, or Profile URL ({selectedPlatform})
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-[#8B6428] dark:text-[#C69749] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="free-order-url"
                  type="url"
                  required
                  maxLength={LIMITS.URL_MAX}
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder={`https://${selectedPlatform.toLowerCase()}.com/...`}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA] placeholder:text-[#7E828E] focus:outline-none focus:ring-2 focus:ring-[#1B315E] dark:focus:ring-[#C69749] min-h-[44px]"
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="free-order-qty"
                className="block text-xs font-semibold text-[#3C4049] dark:text-[#D5DAE4] mb-1.5"
              >
                Total Quantity Selection
              </label>
              <input
                id="free-order-qty"
                type="number"
                min={1}
                max={10000000}
                step={1}
                required
                value={quantityInput}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '') {
                    setQuantityInput('');
                    return;
                  }
                  const num = Math.floor(Number(val));
                  if (Number.isFinite(num)) {
                    setQuantityInput(String(Math.max(0, Math.min(10_000_000, num))));
                  }
                }}
                onBlur={() => {
                  if (parsedQuantity < 1) {
                    const total = sumEngagementTargets(targets);
                    setQuantityInput(String(total > 0 ? total : 1));
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] focus:outline-none focus:ring-2 focus:ring-[#1B315E] dark:focus:ring-[#C69749] min-h-[44px]"
              />
            </div>
          </div>

          {/* 3. Exact Engagement Targets (Likes, Followers, Comments, Views, Shares) */}
          <div className="rounded-lg border border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4] dark:bg-[#0B0F17] p-4">
            <EngagementTargetSelector value={targets} onChange={handleTargetsChange} />
          </div>

          {/* 4. Optional Notes */}
          <div>
            <label
              htmlFor="free-order-notes"
              className="block text-xs font-semibold text-[#3C4049] dark:text-[#D5DAE4] mb-1.5"
            >
              Campaign Audience / Fulfillment Notes (Optional)
            </label>
            <input
              id="free-order-notes"
              type="text"
              maxLength={LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Target region, content topic, or audience preferences..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] placeholder:text-[#7E828E] focus:outline-none focus:ring-2 focus:ring-[#1B315E] dark:focus:ring-[#C69749]"
            />
          </div>

          {/* Summary Bar + Submit Free Order CTA */}
          <div className="rounded-lg border border-[#E2DDD2] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#171F2E] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[#3C4049] dark:text-[#D5DAE4] tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-[#1B5E43] dark:text-[#5DC296]" />
                  Checkout Fee: <strong className="text-[#1B5E43] dark:text-[#5DC296]">$0.00 (Free Request)</strong>
                </span>
                <span className="text-[#9E978B]">·</span>
                <span>
                  Platform: <strong>{selectedPlatform}</strong>
                </span>
                <span className="text-[#9E978B]">·</span>
                <span>
                  Total Requested: <strong className="font-mono">{parsedQuantity.toLocaleString()}</strong>
                </span>
              </div>
              <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#8B6428] dark:text-[#C69749] shrink-0" />
                <span>
                  Submitting requests is completely free with no card or deposit required. Actual delivery via authorized providers is reviewed and fulfilled by the administrator.
                </span>
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] px-6 py-3 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs sm:text-sm font-semibold tracking-wide transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{submitting ? 'SUBMITTING...' : 'SUBMIT FREE ORDER'}</span>
            </button>
          </div>
        </form>
      </div>
    </motion.section>
  );
}
