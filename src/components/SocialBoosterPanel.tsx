import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
} from 'lucide-react';
import { getCountryConfig } from '../data/countries';
import {
  EngagementRecommendationsResult,
  fetchSocialOAuthUrl,
  fetchSocialProviders,
  generateEngagementRecommendations,
  SocialProviderStatus,
} from '../services/apiClient';
import {
  createMediaCampaign,
  createScheduledPost,
  deleteSocialAccount,
  disconnectSocialAccount,
  updateScheduledPostStatus,
  upsertSocialAccount,
} from '../services/firestoreService';
import {
  EngagementTargets,
  MediaCampaign,
  ScheduledPost,
  SocialAccount,
  SocialBoosterPlatform,
  UserAccount,
} from '../types/mediaBooster';
import { isValidHttpUrl, LIMITS, roundMoney } from '../utils/validation';
import { CampaignPerformanceChart, PlatformBreakdownCard } from './AnalyticsCharts';
import {
  DEFAULT_ENGAGEMENT_TARGETS,
  EngagementTargetSelector,
  sumEngagementTargets,
} from './EngagementTargetSelector';
import { PlatformSelectorCards } from './SocialBrandLogos';
import { PlatformMark, StatusText } from './StatusText';

interface SocialBoosterPanelProps {
  profile: UserAccount;
  socialAccounts: SocialAccount[];
  scheduledPosts: ScheduledPost[];
  campaigns: MediaCampaign[];
  onRefresh: () => Promise<void>;
  onOpenCreateCampaign: (platform?: SocialBoosterPlatform) => void;
  onToggleCampaignPause: (camp: MediaCampaign) => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const SUPPORTED_PLATFORMS: SocialBoosterPlatform[] = [
  'Facebook',
  'Instagram',
  'TikTok',
  'YouTube',
];

function isAllowedPostMessageOrigin(origin: string): boolean {
  if (origin === window.location.origin) return true;
  try {
    const parsed = new URL(origin);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname.endsWith('.run.app')
    );
  } catch {
    return false;
  }
}

export function SocialBoosterPanel({
  profile,
  socialAccounts,
  scheduledPosts,
  campaigns,
  onRefresh,
  onOpenCreateCampaign,
  onToggleCampaignPause,
  onNotify,
}: SocialBoosterPanelProps) {
  const [providers, setProviders] = useState<SocialProviderStatus[]>([]);
  const [oauthConnecting, setOauthConnecting] = useState<string | null>(null);
  const [setupHint, setSetupHint] = useState<string | null>(null);

  // Channel Link Modal
  const [linkingPlatform, setLinkingPlatform] = useState<SocialBoosterPlatform | null>(null);
  const [linkHandle, setLinkHandle] = useState('');
  const [linkDisplayName, setLinkDisplayName] = useState('');
  const [linkFollowers, setLinkFollowers] = useState('0');
  const [savingLink, setSavingLink] = useState(false);

  // Schedule Post Form
  const [postPlatform, setPostPlatform] = useState<SocialBoosterPlatform>('Instagram');
  const [postHandle, setPostHandle] = useState('');
  const [postTitle, setPostTitle] = useState('');
  const [postCaption, setPostCaption] = useState('');
  const [postMediaUrl, setPostMediaUrl] = useState('');
  const [postScheduledFor, setPostScheduledFor] = useState(() => {
    const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [submittingPost, setSubmittingPost] = useState(false);

  // AI Engagement Recommendations
  const [recPlatforms, setRecPlatforms] = useState<SocialBoosterPlatform[]>([
    'Instagram',
    'TikTok',
    'YouTube',
    'Facebook',
  ]);
  const [recNiche, setRecNiche] = useState('Digital brand & creator marketing');
  const [recGoal, setRecGoal] = useState('Increase genuine watch-time, saves, and comment engagement');
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recsResult, setRecsResult] = useState<EngagementRecommendationsResult | null>(null);

  // Custom Engagement Goal Builder
  const [goalPlatform, setGoalPlatform] = useState<SocialBoosterPlatform>('Instagram');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalUrl, setGoalUrl] = useState('');
  const [goalRegion, setGoalRegion] = useState(() => getCountryConfig(profile.countryCode).name);
  const [goalBudget, setGoalBudget] = useState('25');
  const [goalTargets, setGoalTargets] = useState<EngagementTargets>({ ...DEFAULT_ENGAGEMENT_TARGETS });
  const [launchingGoalCampaign, setLaunchingGoalCampaign] = useState(false);

  const loadProviders = useCallback(async () => {
    try {
      const data = await fetchSocialProviders();
      setProviders(data.providers || []);
    } catch {
      // Fallback UI handles missing server config cleanly
    }
  }, []);

  useEffect(() => {
    void loadProviders();
  }, [loadProviders]);

  // Keep postHandle synced when platform or connected accounts change
  useEffect(() => {
    const connected = socialAccounts.find(
      (a) => a.platform === postPlatform && a.status === 'connected'
    );
    if (connected) {
      setPostHandle(connected.accountHandle);
    } else {
      const fallbackHandle = `@${profile.displayName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'creator'}`;
      setPostHandle((prev) => prev || fallbackHandle);
    }
  }, [postPlatform, socialAccounts, profile.displayName]);

  // Listen for OAuth popup completion
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (!isAllowedPostMessageOrigin(event.origin)) return;
      const data = event.data as {
        type?: string;
        platform?: string;
        displayName?: string;
        accountHandle?: string;
        followersCount?: number;
        error?: string;
      };
      if (!data || !data.type) return;

      if (data.type === 'OAUTH_AUTH_ERROR') {
        setOauthConnecting(null);
        onNotify('error', data.error || 'Social OAuth authorization failed.');
        return;
      }

      if (data.type === 'OAUTH_AUTH_SUCCESS' && data.platform) {
        const capPlatform = (
          data.platform === 'youtube'
            ? 'YouTube'
            : data.platform === 'tiktok'
            ? 'TikTok'
            : data.platform === 'instagram'
            ? 'Instagram'
            : 'Facebook'
        ) as SocialBoosterPlatform;

        try {
          await upsertSocialAccount({
            userId: profile.uid,
            platform: capPlatform,
            accountHandle: data.accountHandle || `@${data.platform}_channel`,
            displayName: data.displayName || `${capPlatform} Channel`,
            connectionMode: 'official_oauth',
            followersCount: Number(data.followersCount || 0),
            existingAccounts: socialAccounts,
          });
          await onRefresh();
          onNotify('success', `Connected ${capPlatform} account via official OAuth.`);
        } catch (err) {
          onNotify(
            'error',
            err instanceof Error ? err.message : 'Failed to save authorized account.'
          );
        } finally {
          setOauthConnecting(null);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onNotify, onRefresh, profile.uid, socialAccounts]);

  const handleConnectOAuth = async (platform: SocialBoosterPlatform) => {
    const key = platform.toLowerCase() as 'facebook' | 'instagram' | 'tiktok' | 'youtube';
    setOauthConnecting(platform);
    setSetupHint(null);
    try {
      const { url } = await fetchSocialOAuthUrl(key);
      const popup = window.open(
        url,
        `oauth_${key}`,
        'width=620,height=720,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        setOauthConnecting(null);
        onNotify('error', 'Popup blocked by browser. Allow popups for official OAuth login.');
      }
    } catch (err) {
      setOauthConnecting(null);
      const msg =
        err instanceof Error ? err.message : 'Unable to start official OAuth connection.';
      setSetupHint(msg);
      // Automatically open authorized channel link option so user can still manage campaigns & posts
      setLinkingPlatform(platform);
      setLinkHandle('');
      setLinkDisplayName('');
      setLinkFollowers('0');
    }
  };

  const handleSaveChannelLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingPlatform) return;
    const cleanHandle = linkHandle.trim();
    const cleanDisplayName = linkDisplayName.trim() || cleanHandle;
    const parsedFollowers = Number(linkFollowers || 0);
    if (cleanHandle.length < 2 || cleanDisplayName.length < 2) {
      onNotify('error', 'Account handle and display name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(parsedFollowers) || parsedFollowers < 0) {
      onNotify('error', 'Followers count must be 0 or greater.');
      return;
    }
    setSavingLink(true);
    try {
      await upsertSocialAccount({
        userId: profile.uid,
        platform: linkingPlatform,
        accountHandle: cleanHandle,
        displayName: cleanDisplayName,
        connectionMode: 'channel_link',
        followersCount: Math.floor(parsedFollowers),
        existingAccounts: socialAccounts,
      });
      setLinkingPlatform(null);
      await onRefresh();
      onNotify('success', `Linked ${linkingPlatform} channel (${cleanHandle}).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not link social channel.');
    } finally {
      setSavingLink(false);
    }
  };

  const handleSchedulePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      postHandle.trim().length < 2 ||
      postTitle.trim().length < 2 ||
      postCaption.trim().length < 2 ||
      postScheduledFor.trim().length < 4
    ) {
      onNotify('error', 'Enter a valid channel handle, post title, caption (min 2 characters), and publish time.');
      return;
    }
    if (postMediaUrl.trim() && !isValidHttpUrl(postMediaUrl.trim())) {
      onNotify('error', 'Media URL must start with https:// or http://.');
      return;
    }

    setSubmittingPost(true);
    try {
      await createScheduledPost({
        userId: profile.uid,
        platform: postPlatform,
        accountHandle: postHandle.trim().startsWith('@')
          ? postHandle.trim()
          : `@${postHandle.trim()}`,
        title: postTitle.trim(),
        caption: postCaption.trim(),
        mediaUrl: postMediaUrl.trim() || undefined,
        scheduledFor: postScheduledFor,
      });
      setPostTitle('');
      setPostCaption('');
      setPostMediaUrl('');
      await onRefresh();
      onNotify('success', `Post scheduled on ${postPlatform}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to schedule post.');
    } finally {
      setSubmittingPost(false);
    }
  };

  const handlePostStatusChange = async (
    postId: string,
    status: 'published' | 'cancelled'
  ) => {
    try {
      await updateScheduledPostStatus(postId, status);
      await onRefresh();
      onNotify('success', `Scheduled post marked ${status}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update scheduled post.');
    }
  };

  // Real verified engagement metrics from campaigns and posts
  const boosterMetrics = useMemo(() => {
    const socialCamps = campaigns.filter((c) =>
      SUPPORTED_PLATFORMS.includes(c.platform as SocialBoosterPlatform)
    );
    const campViews = socialCamps.reduce((s, c) => s + (c.impressions || 0), 0);
    const campEng = socialCamps.reduce((s, c) => s + (c.engagements || 0), 0);
    const campClicks = socialCamps.reduce((s, c) => s + (c.clicks || 0), 0);
    const postViews = scheduledPosts.reduce((s, p) => s + (p.viewsCount || 0), 0);
    const postLikes = scheduledPosts.reduce((s, p) => s + (p.likesCount || 0), 0);
    const postComments = scheduledPosts.reduce((s, p) => s + (p.commentsCount || 0), 0);

    const totalViews = campViews + postViews;
    const totalLikes = campEng + postLikes;
    const engagementRate =
      totalViews > 0 ? ((totalLikes + postComments + campClicks) / totalViews) * 100 : 0;

    return {
      totalViews,
      totalLikes,
      totalComments: postComments,
      totalClicks: campClicks,
      engagementRate,
      socialCampaigns: socialCamps,
    };
  }, [campaigns, scheduledPosts]);

  const handleGenerateRecommendations = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingRecs(true);
    try {
      const res = await generateEngagementRecommendations({
        platforms: recPlatforms.length > 0 ? recPlatforms : SUPPORTED_PLATFORMS,
        niche: recNiche,
        goal: recGoal,
        currentMetrics: {
          views: boosterMetrics.totalViews,
          likes: boosterMetrics.totalLikes,
          comments: boosterMetrics.totalComments,
          shares: boosterMetrics.totalClicks,
          campaignsCount: boosterMetrics.socialCampaigns.length,
        },
      });
      setRecsResult(res);
      onNotify('success', 'Generated AI engagement recommendations for your channels.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to generate recommendations.'
      );
    } finally {
      setLoadingRecs(false);
    }
  };

  const toggleRecPlatform = (p: SocialBoosterPlatform) => {
    setRecPlatforms((prev) =>
      prev.includes(p) ? prev.filter((item) => item !== p) : [...prev, p]
    );
  };

  const handleLaunchEngagementCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (goalTitle.trim().length < 2 || !isValidHttpUrl(goalUrl.trim())) {
      onNotify('error', 'Enter a campaign title (min 2 characters) and a valid https:// post or profile URL.');
      return;
    }
    if (sumEngagementTargets(goalTargets) <= 0) {
      onNotify('error', 'Select at least one engagement target (Likes, Followers, Comments, Views, or Shares).');
      return;
    }
    const cleanBudget = roundMoney(Number(goalBudget));
    if (!Number.isFinite(cleanBudget) || cleanBudget <= 0) {
      onNotify('error', 'Campaign budget must be greater than $0.00.');
      return;
    }

    setLaunchingGoalCampaign(true);
    try {
      await createMediaCampaign({
        user: profile,
        title: goalTitle.trim(),
        platform: goalPlatform,
        objective: goalTargets.views >= goalTargets.likes ? 'Video Views' : 'Post Engagement',
        targetUrl: goalUrl.trim(),
        targetRegion: goalRegion.trim() || getCountryConfig(profile.countryCode).name,
        budget: cleanBudget,
        launchNow: true,
        engagementTargets: goalTargets,
      });
      setGoalTitle('');
      setGoalUrl('');
      await onRefresh();
      onNotify(
        'success',
        `Authorized ${goalPlatform} engagement campaign launched (${sumEngagementTargets(goalTargets).toLocaleString()} targeted actions).`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to launch engagement campaign.');
    } finally {
      setLaunchingGoalCampaign(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#8B6428] dark:text-[#C69749]" />
            <span>Social Media Booster</span>
          </h2>
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
            Connect Facebook, Instagram, TikTok, and YouTube via official authorization, schedule posts, manage ad campaigns, and analyze genuine engagement.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenCreateCampaign()}
          className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap self-start"
        >
          <Plus className="w-4 h-4" />
          <span>New Ad Campaign</span>
        </button>
      </div>

      {/* Real Performance Metrics Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4">
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Real Views & Reach</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-1">
            {boosterMetrics.totalViews.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
            Verified campaign impressions
          </p>
        </div>
        <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4">
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Likes & Engagements</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-1">
            {boosterMetrics.totalLikes.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#1B5E43] dark:text-[#5DC296] mt-0.5">
            {boosterMetrics.engagementRate.toFixed(2)}% engagement rate
          </p>
        </div>
        <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4">
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Comments & Clicks</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-1">
            {(boosterMetrics.totalComments + boosterMetrics.totalClicks).toLocaleString()}
          </p>
          <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
            {boosterMetrics.totalComments.toLocaleString()} comments · {boosterMetrics.totalClicks.toLocaleString()} clicks
          </p>
        </div>
        <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4">
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Connected Accounts</p>
          <p className="font-display text-2xl font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-1">
            {socialAccounts.filter((a) => a.status === 'connected').length}
          </p>
          <p className="text-[11px] text-[#8B6428] dark:text-[#C69749] mt-0.5">
            {scheduledPosts.filter((p) => p.status === 'scheduled').length} posts scheduled
          </p>
        </div>
      </div>

      {/* 1. Official Account Authorization Cards */}
      <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1B5E43] dark:text-[#5DC296]" />
              <span>Authorized Social Accounts</span>
            </h3>
            <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
              Connect channels securely through official OAuth or link an authorized channel handle. Zero fake bots or spam automation.
            </p>
          </div>
        </div>

        {setupHint && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
            {setupHint}
          </div>
        )}

        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {SUPPORTED_PLATFORMS.map((platform) => {
            const provider = providers.find((p) => p.platform === platform);
            const connected = socialAccounts.find(
              (a) => a.platform === platform && a.status === 'connected'
            );
            return (
              <div
                key={platform}
                className="rounded-lg border border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4] dark:bg-[#0B0F17] p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPostPlatform(platform);
                        setGoalPlatform(platform);
                      }}
                      title={`Select ${platform}`}
                      className="flex items-center gap-2.5 text-left hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <PlatformMark platform={platform} size="lg" />
                      <div>
                        <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                          {platform}
                        </p>
                        <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">
                          {provider?.configured ? 'OAuth Ready' : 'Channel / OAuth'}
                        </p>
                      </div>
                    </button>
                    {connected && <StatusText status="active" />}
                  </div>

                  {connected ? (
                    <div className="pt-2 border-t border-[#E2DDD2] dark:border-[#242E42] text-xs space-y-1">
                      <p className="font-semibold text-[#181A1F] dark:text-[#F4F1EA] truncate">
                        {connected.displayName}
                      </p>
                      <p className="font-mono text-[#3C4049] dark:text-[#D5DAE4] truncate">
                        {connected.accountHandle}
                      </p>
                      <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] tabular-nums">
                        {connected.followersCount.toLocaleString()} followers ·{' '}
                        {connected.connectionMode === 'official_oauth'
                          ? 'Official OAuth'
                          : 'Authorized Handle'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] pt-1">
                      No {platform} account connected yet.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={oauthConnecting === platform}
                    onClick={() => void handleConnectOAuth(platform)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#1E335A] dark:hover:bg-[#284475] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {oauthConnecting === platform ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {connected ? 'Reconnect OAuth' : 'Connect Official OAuth'}
                    </span>
                  </button>

                  {connected ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await disconnectSocialAccount(connected.id);
                            await onRefresh();
                            onNotify('success', `Disconnected ${platform} account.`);
                          } catch (err) {
                            onNotify(
                              'error',
                              err instanceof Error ? err.message : `Failed to disconnect ${platform} account.`
                            );
                          }
                        }}
                        className="flex-1 py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-[11px] font-medium text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#B88A44] flex items-center justify-center gap-1"
                      >
                        <Unlink className="w-3 h-3" />
                        Disconnect
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteSocialAccount(connected.id);
                            await onRefresh();
                            onNotify('success', `Removed ${platform} account.`);
                          } catch (err) {
                            onNotify(
                              'error',
                              err instanceof Error ? err.message : `Failed to remove ${platform} account.`
                            );
                          }
                        }}
                        aria-label={`Remove ${platform}`}
                        className="px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-rose-700 dark:text-rose-400 hover:border-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkingPlatform(platform);
                        setLinkHandle('');
                        setLinkDisplayName('');
                        setLinkFollowers('0');
                      }}
                      className="w-full py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-[11px] font-medium text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#1B315E] dark:hover:border-[#C69749] flex items-center justify-center gap-1"
                    >
                      <Link2 className="w-3 h-3" />
                      <span>Link Authorized Handle</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Post Scheduler + Scheduled Queue */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
          <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-2 mb-1">
            <CalendarClock className="w-4 h-4 text-[#8B6428] dark:text-[#C69749]" />
            <span>Schedule Promotional Post</span>
          </h3>
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mb-4">
            Plan content drops across Facebook, Instagram, TikTok, and YouTube.
          </p>

          <form onSubmit={handleSchedulePost} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Platform
                </label>
                <select
                  value={postPlatform}
                  onChange={(e) => setPostPlatform(e.target.value as SocialBoosterPlatform)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
                >
                  {SUPPORTED_PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Channel Handle
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={postHandle}
                  onChange={(e) => setPostHandle(e.target.value)}
                  placeholder="@brandhandle"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                Post Title
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="e.g. Behind the Scenes Studio Reel"
                className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                Caption & Hashtags
              </label>
              <textarea
                rows={3}
                required
                minLength={2}
                maxLength={1000}
                value={postCaption}
                onChange={(e) => setPostCaption(e.target.value)}
                placeholder="Write a clear hook and call-to-action for genuine engagement..."
                className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Media Link (Optional)
                </label>
                <input
                  type="url"
                  value={postMediaUrl}
                  onChange={(e) => setPostMediaUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Publish Date & Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={postScheduledFor}
                  onChange={(e) => setPostScheduledFor(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs font-mono text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingPost}
              className="w-full min-h-[44px] py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submittingPost ? 'Scheduling...' : 'Schedule Post'}</span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#EFECE4] dark:border-[#242E42] flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                Scheduled & Published Posts
              </h3>
              <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                Track post timing, views, likes, and comments.
              </p>
            </div>
            <span className="text-xs font-mono text-[#575B66] dark:text-[#A6AEBE] tabular-nums">
              {scheduledPosts.length} posts
            </span>
          </div>

          {scheduledPosts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#575B66] dark:text-[#A6AEBE] flex-1 flex flex-col items-center justify-center">
              <CalendarClock className="w-8 h-8 text-[#9E978B] mb-2" />
              <p>No scheduled posts yet. Use the scheduler form to queue your next release.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE4] dark:divide-[#242E42] overflow-y-auto max-h-[420px]">
              {scheduledPosts.map((post) => (
                <div
                  key={post.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <PlatformMark platform={post.platform} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] truncate">
                          {post.title}
                        </p>
                        <StatusText status={post.status} />
                      </div>
                      <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] line-clamp-1 mt-0.5">
                        {post.caption}
                      </p>
                      <p className="text-[11px] font-mono text-[#575B66] dark:text-[#A6AEBE] mt-1 tabular-nums">
                        {post.accountHandle} · {post.scheduledFor.replace('T', ' ')} ·{' '}
                        {post.viewsCount} views · {post.likesCount} likes · {post.commentsCount} comments
                      </p>
                    </div>
                  </div>

                  {post.status === 'scheduled' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handlePostStatusChange(post.id, 'published')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1B5E43] hover:bg-[#154A35] text-white text-[11px] font-semibold whitespace-nowrap"
                      >
                        Mark Published
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePostStatusChange(post.id, 'cancelled')}
                        className="px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-rose-700 dark:text-rose-400 text-[11px] font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Custom Engagement Target Selector */}
      <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 space-y-5">
        <div>
          <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
            Select Exact Engagement Goals
          </h3>
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
            Choose exact target counts for Likes, Followers, Comments, Views, and Shares to configure your authorized promotion campaign.
          </p>
        </div>

        <form onSubmit={handleLaunchEngagementCampaign} className="space-y-4">
          <PlatformSelectorCards
            selected={goalPlatform}
            onSelect={(p) => setGoalPlatform(p)}
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                Platform
              </label>
              <select
                value={goalPlatform}
                onChange={(e) => setGoalPlatform(e.target.value as SocialBoosterPlatform)}
                className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
              >
                {SUPPORTED_PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                Campaign Title
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.CAMPAIGN_TITLE_MAX}
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="e.g. Launch Reel Boost"
                className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                Post / Video / Profile URL
              </label>
              <input
                type="url"
                required
                maxLength={LIMITS.URL_MAX}
                value={goalUrl}
                onChange={(e) => setGoalUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Region
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.REGION_MAX}
                  value={goalRegion}
                  onChange={(e) => setGoalRegion(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Budget ($)
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  required
                  value={goalBudget}
                  onChange={(e) => setGoalBudget(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs font-mono tabular-nums text-[#181A1F] dark:text-[#F4F1EA] min-h-[40px]"
                />
              </div>
            </div>
          </div>

          <EngagementTargetSelector value={goalTargets} onChange={setGoalTargets} />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={launchingGoalCampaign}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>
                {launchingGoalCampaign ? 'Launching...' : 'Launch Engagement Campaign'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* 4. Advertising Campaigns & Analytics */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          <CampaignPerformanceChart campaigns={boosterMetrics.socialCampaigns} orders={[]} />
        </div>
        <div className="lg:col-span-4">
          <PlatformBreakdownCard campaigns={boosterMetrics.socialCampaigns} orders={[]} />
        </div>
      </div>

      {/* Active Social Ad Campaigns Table */}
      <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFECE4] dark:border-[#242E42] flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
              Advertising Campaign Management
            </h3>
            <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
              Facebook, Instagram, TikTok, and YouTube promotional campaigns.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCreateCampaign('Instagram')}
            className="text-xs font-semibold text-[#1B315E] dark:text-[#C69749] hover:underline whitespace-nowrap"
          >
            + Launch Ad Campaign
          </button>
        </div>

        {boosterMetrics.socialCampaigns.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#575B66] dark:text-[#A6AEBE]">
            No active Facebook, Instagram, TikTok, or YouTube campaigns yet. Configure your engagement targets above or click "New Ad Campaign".
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                <tr>
                  <th className="px-5 py-3 font-medium">Campaign</th>
                  <th className="px-5 py-3 font-medium">Objective & Goals</th>
                  <th className="px-5 py-3 font-medium text-right">Views</th>
                  <th className="px-5 py-3 font-medium text-right">Engagement</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                {boosterMetrics.socialCampaigns.map((camp) => (
                  <tr key={camp.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#171F2E]/60">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <PlatformMark platform={camp.platform} />
                        <div>
                          <p className="font-semibold text-[#181A1F] dark:text-[#F4F1EA]">{camp.title}</p>
                          <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">{camp.targetRegion}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-[#3C4049] dark:text-[#D5DAE4]">
                      <p>{camp.objective}</p>
                      {(camp.targetLikes || camp.targetFollowers || camp.targetComments || camp.targetViews || camp.targetShares) ? (
                        <p className="text-[11px] font-mono tabular-nums text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                          {(camp.targetLikes ?? 0).toLocaleString()}L · {(camp.targetFollowers ?? 0).toLocaleString()}F · {(camp.targetComments ?? 0).toLocaleString()}C · {(camp.targetViews ?? 0).toLocaleString()}V · {(camp.targetShares ?? 0).toLocaleString()}S
                        </p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-[#181A1F] dark:text-[#F4F1EA]">
                      {camp.impressions.toLocaleString()}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-[#181A1F] dark:text-[#F4F1EA]">
                      {camp.engagements.toLocaleString()}
                    </td>
                    <td className="px-5 py-3">
                      <StatusText status={camp.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      {(camp.status === 'active' || camp.status === 'paused' || camp.status === 'draft') && (
                        <button
                          type="button"
                          onClick={() => void onToggleCampaignPause(camp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#D8D1C4] dark:border-[#2B364C] text-[11px] font-medium text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#1B315E] dark:hover:border-[#C69749]"
                        >
                          {camp.status === 'active' ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5" />
                              Pause
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5" />
                              Resume
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. AI Genuine Engagement Recommendations */}
      <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 space-y-5">
        <div>
          <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#8B6428] dark:text-[#C69749]" />
            <span>AI Genuine Engagement Strategist</span>
          </h3>
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
            Actionable content, hook, timing, and ad-optimization recommendations to increase authentic audience growth without fake metrics.
          </p>
        </div>

        <form onSubmit={handleGenerateRecommendations} className="grid lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
              Brand Niche / Industry
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={recNiche}
              onChange={(e) => setRecNiche(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[42px]"
            />
          </div>
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
              Growth Objective
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={recGoal}
              onChange={(e) => setRecGoal(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] min-h-[42px]"
            />
          </div>
          <div className="lg:col-span-3">
            <button
              type="submit"
              disabled={loadingRecs}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {loadingRecs ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Strategy</span>
                </>
              )}
            </button>
          </div>
          <div className="lg:col-span-12 flex flex-wrap items-center gap-3 pt-1">
            <span className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Focus Channels:</span>
            {SUPPORTED_PLATFORMS.map((p) => (
              <label key={p} className="inline-flex items-center gap-1.5 text-xs text-[#3C4049] dark:text-[#D5DAE4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={recPlatforms.includes(p)}
                  onChange={() => toggleRecPlatform(p)}
                  className="rounded border-[#D8D1C4] dark:border-[#2B364C] accent-[#1B315E] dark:accent-[#C69749]"
                />
                <span>{p}</span>
              </label>
            ))}
          </div>
        </form>

        {recsResult && (
          <div className="space-y-4 pt-3 border-t border-[#EFECE4] dark:border-[#242E42]">
            <div className="rounded-lg bg-[#FAF8F4] dark:bg-[#0B0F17] border border-[#E2DDD2] dark:border-[#242E42] p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#1B5E43] dark:text-[#5DC296]" />
                <span>Strategic Overview · {recsResult.recommendedPostingCadence}</span>
              </p>
              <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] leading-relaxed">
                {recsResult.summary}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {recsResult.recommendations.map((rec, idx) => (
                <div
                  key={`${rec.platform}-${idx}`}
                  className="rounded-lg border border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4] dark:bg-[#0B0F17] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[#1B315E] dark:text-[#C69749]">
                      {rec.platform}
                    </span>
                    <span className="text-[11px] text-[#1B5E43] dark:text-[#5DC296] font-medium">
                      {rec.expectedImpact}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    {rec.title}
                  </p>
                  <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] leading-relaxed">
                    {rec.actionStep}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Link Channel Modal */}
      {linkingPlatform && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
              Link {linkingPlatform} Channel
            </h3>
            <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
              Connect your authorized {linkingPlatform} handle for post scheduling and campaign attribution.
            </p>
            <form onSubmit={handleSaveChannelLink} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Account Handle
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={linkHandle}
                  onChange={(e) => setLinkHandle(e.target.value)}
                  placeholder={`@${linkingPlatform.toLowerCase()}_brand`}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Channel Display Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={linkDisplayName}
                  onChange={(e) => setLinkDisplayName(e.target.value)}
                  placeholder="My Brand Studio"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Current Followers / Subscribers
                </label>
                <input
                  type="number"
                  min={0}
                  value={linkFollowers}
                  onChange={(e) => setLinkFollowers(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono text-[#181A1F] dark:text-[#F4F1EA]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLinkingPlatform(null)}
                  className="px-4 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLink}
                  className="px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                >
                  {savingLink ? 'Linking...' : 'Save Channel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
