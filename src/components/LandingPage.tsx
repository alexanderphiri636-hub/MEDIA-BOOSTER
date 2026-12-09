import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  Moon,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { COUNTRY_CONFIGS } from '../data/countries';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_SERVICES_CATALOG, fetchPublicServices } from '../services/firestoreService';
import { MarketingService, ServicePlatform } from '../types/mediaBooster';
import { PlatformMark } from './StatusText';

function ClassicOrnamentDivider() {
  return (
    <div className="max-w-7xl mx-auto px-6" aria-hidden="true">
      <div className="relative flex items-center justify-center py-2">
        <div className="w-full h-px bg-[#E2DDD2] dark:bg-[#242E42]" />
        <div className="absolute bg-[#FAF8F4] dark:bg-[#0B0F17] px-4 flex items-center gap-2 text-[#B88A44] dark:text-[#D4A853]">
          <span className="block w-4 h-px bg-current opacity-60" />
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current" strokeWidth="1.5">
            <path d="M12 3L16 12L12 21L8 12Z" />
            <circle cx="12" cy="12" r="2" fill="currentColor" />
          </svg>
          <span className="block w-4 h-px bg-current opacity-60" />
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { signInWithGoogle, authError } = useAuth();
  const [selectedCountry, setSelectedCountry] = useState('ZM');
  const [referralCode, setReferralCode] = useState('');
  const [platformFilter, setPlatformFilter] = useState<ServicePlatform | 'All'>('All');
  const [services, setServices] = useState<
    (MarketingService | ((typeof DEFAULT_SERVICES_CATALOG)[number] & { id: string }))[]
  >(
    DEFAULT_SERVICES_CATALOG.map((s, idx) => ({ ...s, id: `default-${idx}` }))
  );
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    fetchPublicServices()
      .then((list) => {
        if (list.length > 0) setServices(list.filter((s) => s.active));
      })
      .catch(() => {
        // retain public catalog fallback
      });
  }, []);

  const filteredServices =
    platformFilter === 'All'
      ? services
      : services.filter((s) => s.platform === platformFilter);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle(selectedCountry, referralCode.trim() || undefined);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181A1F] dark:bg-[#0B0F17] dark:text-[#F4F1EA]">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4]/95 dark:bg-[#0B0F17]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#181A1F] dark:text-[#F4F1EA] whitespace-nowrap shrink-0"
          >
            Media Booster
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#575B66] dark:text-[#A6AEBE]">
            <a
              href="#platforms"
              className="py-1 border-b border-transparent hover:border-[#B88A44] hover:text-[#181A1F] dark:hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Platforms
            </a>
            <a
              href="#services"
              className="py-1 border-b border-transparent hover:border-[#B88A44] hover:text-[#181A1F] dark:hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Services
            </a>
            <a
              href="#studio"
              className="py-1 border-b border-transparent hover:border-[#B88A44] hover:text-[#181A1F] dark:hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              AI Studio
            </a>
            <a
              href="#compliance"
              className="py-1 border-b border-transparent hover:border-[#B88A44] hover:text-[#181A1F] dark:hover:text-[#F4F1EA] transition-colors whitespace-nowrap shrink-0"
            >
              Compliance
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="px-4 py-2 rounded-md bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {signingIn ? 'Connecting...' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-12 lg:pt-16 lg:pb-16">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4 mb-6">
                  <div className="flex items-center gap-2.5">
                    <PlatformMark platform="Facebook" size="sm" />
                    <PlatformMark platform="Instagram" size="sm" />
                    <PlatformMark platform="TikTok" size="sm" />
                    <PlatformMark platform="YouTube" size="sm" />
                    <span className="text-xs font-medium text-[#8B6428] dark:text-[#D4A853] ml-1">
                      Authorized Multi-Platform Studio
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label="Toggle Light or Dark Theme"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E2DDD2] dark:border-[#242E42] bg-white dark:bg-[#121824] text-xs font-medium text-[#464A54] dark:text-[#C5CBD6] hover:border-[#B88A44] transition-colors whitespace-nowrap shrink-0"
                  >
                    {theme === 'dark' ? (
                      <>
                        <Sun className="w-3.5 h-3.5 text-[#D4A853]" />
                        <span>Light Mode</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5 text-[#1B315E]" />
                        <span>Dark Mode</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="w-12 h-0.5 bg-[#B88A44] dark:bg-[#D4A853] mb-5" />

                <h1
                  className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#181A1F] dark:text-[#F4F1EA] leading-[1.08]"
                  style={{ textWrap: 'balance' }}
                >
                  Grow your social presence with verified ad campaigns.
                </h1>

                <p className="mt-5 text-base text-[#575B66] dark:text-[#A6AEBE] leading-relaxed max-w-xl">
                  Media Booster brings together AI photo restoration, authorized social growth campaigns, content scheduling, and audience analytics inside one disciplined studio.
                </p>
              </div>

              {/* Classic Framed Onboarding Block */}
              <div className="mt-8 bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                <div className="grid sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label
                      htmlFor="landing-country"
                      className="block text-xs font-semibold text-[#3C4049] dark:text-[#D5DAE4] mb-1.5"
                    >
                      Country & Region
                    </label>
                    <select
                      id="landing-country"
                      value={selectedCountry}
                      onChange={(e) => setSelectedCountry(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-md border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA] focus:outline-none focus:ring-2 focus:ring-[#1B315E] dark:focus:ring-[#C69749]"
                    >
                      {COUNTRY_CONFIGS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.currency})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="landing-referral"
                      className="block text-xs font-semibold text-[#3C4049] dark:text-[#D5DAE4] mb-1.5"
                    >
                      Referral Code (Optional)
                    </label>
                    <input
                      id="landing-referral"
                      type="text"
                      maxLength={24}
                      placeholder="e.g. MBALEX01"
                      value={referralCode}
                      onChange={(e) =>
                        setReferralCode(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-md border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA] placeholder:text-[#8B8F99] focus:outline-none focus:ring-2 focus:ring-[#1B315E] dark:focus:ring-[#C69749] font-mono"
                    />
                  </div>
                </div>

                {authError && (
                  <p className="text-xs text-rose-700 dark:text-rose-400 mb-3">
                    {authError}
                  </p>
                )}

                <div className="pt-3 border-t border-[#ECE7DC] dark:border-[#242E42] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={signingIn}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    Includes AI Photo Booster & Social Booster
                  </p>
                </div>
              </div>
            </div>

            {/* Right Gallery-Framed Media Showcase */}
            <div className="lg:col-span-6">
              <div className="h-72 sm:h-96 lg:h-full min-h-[370px] p-2.5 bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg">
                <div className="relative w-full h-full rounded-sm overflow-hidden bg-[#121824]">
                  <img
                    src="/src/assets/images/hero_media_workspace_1796726238024.jpg"
                    alt="Media Booster campaign strategy and analytics studio"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17]/90 via-[#0B0F17]/30 to-transparent" />
                  <div className="absolute inset-3 border border-white/15 pointer-events-none" />
                  <div className="absolute bottom-6 left-6 right-6">
                    <p className="text-xs font-medium text-[#E5C27A]">
                      Authorized Advertising Integrations
                    </p>
                    <p className="font-display text-lg font-semibold text-white mt-0.5 leading-snug">
                      Real audience reach without fake bots or vanity inflation
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Full-Width Capability Strip */}
          <div
            id="platforms"
            className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-5 border-t border-[#E2DDD2] dark:border-[#242E42] pt-8"
          >
            {[
              {
                num: '01.',
                kicker: 'Supported Channels',
                value: '5 Social APIs',
                desc: 'Instagram, Facebook, TikTok, YouTube & X',
              },
              {
                num: '02.',
                kicker: 'AI Photo Restoration',
                value: 'HD · 2K · 4K',
                desc: 'Upscaling, face clarity, denoise & sharpening',
              },
              {
                num: '03.',
                kicker: 'Campaign Telemetry',
                value: 'Live Metrics',
                desc: 'Views, engagements, link clicks & spend tracking',
              },
              {
                num: '04.',
                kicker: 'Partner Rewards',
                value: '$5.00 / Invite',
                desc: 'Reward credits for verified creator referrals',
              },
            ].map((item) => (
              <div
                key={item.num}
                className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#575B66] dark:text-[#A6AEBE]">
                    {item.kicker}
                  </p>
                  <span className="font-display text-sm font-semibold text-[#B88A44] dark:text-[#D4A853] tabular-nums">
                    {item.num}
                  </span>
                </div>
                <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1.5 tabular-nums">
                  {item.value}
                </p>
                <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-1.5">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        <ClassicOrnamentDivider />

        {/* Marketing Services & Bento Proof */}
        <section id="services" className="max-w-7xl mx-auto px-6 py-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-medium text-[#8B6428] dark:text-[#D4A853] mb-1">
                Authorized Catalog
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                Promotion & Digital Marketing Services
              </h2>
              <p className="text-sm text-[#575B66] dark:text-[#A6AEBE] mt-1.5 max-w-2xl">
                Every service uses official ad placements, spark amplification, or managed brand strategy—never automated bot traffic.
              </p>
            </div>

            {/* Interactive Segmented Platform Filter */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#121824] rounded-md border border-[#E2DDD2] dark:border-[#242E42]">
              {(['All', 'Instagram', 'TikTok', 'YouTube', 'Facebook', 'X'] as const).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatformFilter(plat)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    platformFilter === plat
                      ? 'bg-[#1B315E] dark:bg-[#C69749] text-white dark:text-[#0B0F17]'
                      : 'text-[#575B66] dark:text-[#A6AEBE] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
                  }`}
                >
                  {plat !== 'All' && <PlatformMark platform={plat} size="sm" />}
                  <span>{plat}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredServices.map((svc) => (
              <div
                key={svc.id}
                className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 flex flex-col justify-between hover:border-[#B88A44]/70 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2.5 mb-3">
                    <PlatformMark platform={svc.platform} size="md" />
                    <div className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                      <span>{svc.platform}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{svc.category}</span>
                    </div>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    {svc.name}
                  </h3>
                  <p className="text-sm text-[#575B66] dark:text-[#A6AEBE] mt-2 leading-relaxed">
                    {svc.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#ECE7DC] dark:border-[#242E42] flex items-center justify-between gap-3">
                  <div className="tabular-nums">
                    <span className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400">
                      $0.00 FREE
                    </span>
                    <span className="block text-[11px] text-[#575B66] dark:text-[#A6AEBE]">
                      No checkout or deposit fee
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="px-3.5 py-2 rounded-md bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    SUBMIT FREE ORDER
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Visual Proof Bento Row */}
          <div className="mt-10 grid md:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden grid sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 h-48 sm:h-auto bg-[#121824]">
                <img
                  src="/src/assets/images/campaign_studio_video_1796726238950.jpg"
                  alt="Creator producing short-form brand video"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-[#8B6428] dark:text-[#D4A853]">
                  01. Short-Form Video Promotion
                </p>
                <h3 className="font-display text-lg font-semibold text-[#181A1F] dark:text-[#F4F1EA] mt-1">
                  Creator & Brand Video Amplification
                </h3>
                <p className="text-sm text-[#575B66] dark:text-[#A6AEBE] mt-2">
                  Route TikTok Spark Ads, Instagram Reels, and YouTube Discovery placements to high-intent regional viewers with verifiable view-through metrics.
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden grid sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 h-48 sm:h-auto bg-[#121824]">
                <img
                  src="/src/assets/images/brand_strategy_meeting_1796726238980.jpg"
                  alt="Marketing strategists reviewing campaign analytics"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-[#1B315E] dark:text-[#93B4E8]">
                  02. Managed Digital Marketing
                </p>
                <h3 className="font-display text-lg font-semibold text-[#181A1F] dark:text-[#F4F1EA] mt-1">
                  Full-Funnel Analytics & Brand Audits
                </h3>
                <p className="text-sm text-[#575B66] dark:text-[#A6AEBE] mt-2">
                  Track campaign spend, cost-per-click, engagement rates, and audience growth inside one clean dashboard built for creators and agencies.
                </p>
              </div>
            </div>
          </div>
        </section>

        <ClassicOrnamentDivider />

        {/* AI Photo Booster & Social Media Booster Showcase */}
        <section id="studio" className="max-w-7xl mx-auto px-6 py-12">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#8B6428] dark:text-[#D4A853] mb-2">
                <Sparkles className="w-4 h-4" />
                <span>AI Studio & Social Growth</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                Built for Creators, Agencies & Global Brands
              </h2>
              <p className="text-sm text-[#575B66] dark:text-[#A6AEBE] mt-3 leading-relaxed">
                Automatically enhance campaign visuals up to 4K resolution, connect Facebook, Instagram, TikTok, and YouTube via official authorization, and schedule posts with AI-guided engagement strategies.
              </p>
            </div>

            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-6 space-y-2.5">
                <Sparkles className="w-5 h-5 text-[#1B315E] dark:text-[#D4A853]" />
                <h3 className="font-display text-lg font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                  Automatic AI Photo Booster
                </h3>
                <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] leading-relaxed">
                  Paste any image URL or upload from your device. Run HD, 2K, or 4K upscaling, blur and noise removal, AI face restoration, and interactive Before & After comparison.
                </p>
              </div>
              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-6 space-y-2.5">
                <Share2 className="w-5 h-5 text-[#8B6428] dark:text-[#D4A853]" />
                <h3 className="font-display text-lg font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                  Social Media Booster
                </h3>
                <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] leading-relaxed">
                  Connect authorized Facebook, Instagram, TikTok, and YouTube channels, schedule upcoming posts, track real views and comments, and get genuine growth recommendations.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Compliance & Security */}
        <section id="compliance" className="max-w-7xl mx-auto px-6 pb-14 pt-4">
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-6 sm:p-8 grid md:grid-cols-3 gap-6">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#8B6428] dark:text-[#D4A853] mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>Platform Integrity</span>
              </div>
              <h2 className="font-display text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                Legitimate Growth, Audited Operations
              </h2>
              <p className="text-sm text-[#575B66] dark:text-[#A6AEBE] mt-2">
                We strictly enforce platform ad policies and zero-trust data protection across every account.
              </p>
            </div>
            <ul className="space-y-2.5 text-sm text-[#3C4049] dark:text-[#D5DAE4]">
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>Authorized Meta, TikTok, Google Video & X Ads integrations only</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>No bot followers, fake engagement, or fabricated viral guarantees</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                <span>Isolated PII storage and role-based access control rules</span>
              </li>
            </ul>
            <div className="flex flex-col justify-between gap-4">
              <div className="flex items-start gap-2 text-sm text-[#3C4049] dark:text-[#D5DAE4]">
                <BarChart3 className="w-4 h-4 text-[#1B315E] dark:text-[#D4A853] mt-0.5 shrink-0" />
                <span>Real-time campaign analytics, order tracking, and admin activity logs.</span>
              </div>
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full px-4 py-2.5 rounded-md bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Open Media Booster Dashboard
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2DDD2] dark:border-[#242E42] py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#575B66] dark:text-[#A6AEBE]">
          <p className="font-display text-sm font-bold text-[#181A1F] dark:text-[#F4F1EA]">
            Media Booster
          </p>
          <p>Authorized Social Media Growth & Digital Marketing Infrastructure</p>
        </div>
      </footer>
    </div>
  );
}
