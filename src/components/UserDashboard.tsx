import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Check,
  Copy,
  Download,
  FolderKanban,
  Gift,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Shield,
  ShoppingBag,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { COUNTRY_CONFIGS, formatUsd, getCountryConfig } from '../data/countries';
import {
  cancelPendingOrder,
  createMediaCampaign,
  DEFAULT_SERVICES_CATALOG,
  deleteNotification,
  deletePhotoProject,
  fetchPublicServices,
  fetchUserWorkspaceData,
  markAllNotificationsRead,
  markNotificationRead,
  placePromotionOrder,
  renamePhotoProject,
  submitSupportTicket,
  updateCampaignByUser,
  updateUserProfileAndPrivate,
} from '../services/firestoreService';
import {
  EngagementTargets,
  MarketingService,
  MediaCampaign,
  PhotoProject,
  PhotoResolutionTier,
  PromotionOrder,
  ReferralRecord,
  ScheduledPost,
  ServicePlatform,
  SocialAccount,
  SocialBoosterPlatform,
  SocialPlatform,
  SupportTicket,
  UserNotification,
} from '../types/mediaBooster';
import { isValidHttpUrl, LIMITS, roundMoney } from '../utils/validation';
import { CampaignPerformanceChart, PlatformBreakdownCard } from './AnalyticsCharts';
import {
  DEFAULT_ENGAGEMENT_TARGETS,
  EngagementTargetSelector,
  sumEngagementTargets,
} from './EngagementTargetSelector';
import { FreeOrderDashboard } from './FreeOrderDashboard';
import { PhotoBoosterPanel } from './PhotoBoosterPanel';
import { PlatformSelectorCards } from './SocialBrandLogos';
import { SocialBoosterPanel } from './SocialBoosterPanel';
import { PlatformMark, StatusText } from './StatusText';

type UserTab =
  | 'overview'
  | 'photoBooster'
  | 'socialBooster'
  | 'projects'
  | 'downloads'
  | 'campaigns'
  | 'usage'
  | 'orders'
  | 'referrals'
  | 'notifications'
  | 'support'
  | 'settings';

interface UserDashboardProps {
  onSwitchToAdmin?: () => void;
}

export function UserDashboard({ onSwitchToAdmin }: UserDashboardProps) {
  const { profile, privateInfo, isAdmin, settings, logout, refreshProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<UserTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [services, setServices] = useState<MarketingService[]>([]);
  const [campaigns, setCampaigns] = useState<MediaCampaign[]>([]);
  const [orders, setOrders] = useState<PromotionOrder[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [photoProjects, setPhotoProjects] = useState<PhotoProject[]>([]);
  const [socialAccounts, setSocialAccounts] = useState<SocialAccount[]>([]);
  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPost[]>([]);

  // Photo Booster & Projects Helpers
  const [initialPhotoUrl, setInitialPhotoUrl] = useState<string | null>(null);
  const [projectFilterTier, setProjectFilterTier] = useState<'All' | PhotoResolutionTier>('All');
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingProjectTitle, setEditingProjectTitle] = useState('');

  // Modals / Drawers
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<MediaCampaign | null>(null);
  const [orderModalService, setOrderModalService] = useState<MarketingService | null>(null);

  // Campaign Form State
  const [campTitle, setCampTitle] = useState('');
  const [campPlatform, setCampPlatform] = useState<SocialPlatform>('Instagram');
  const [campObjective, setCampObjective] = useState<MediaCampaign['objective']>('Brand Awareness');
  const [campUrl, setCampUrl] = useState('');
  const [campRegion, setCampRegion] = useState('Sub-Saharan Africa');
  const [campBudget, setCampBudget] = useState('25');
  const [campLaunchNow, setCampLaunchNow] = useState(true);
  const [campEngagementTargets, setCampEngagementTargets] = useState<EngagementTargets>({
    ...DEFAULT_ENGAGEMENT_TARGETS,
  });
  const [submittingCampaign, setSubmittingCampaign] = useState(false);

  // Order Form State
  const [orderUrl, setOrderUrl] = useState('');
  const [orderQty, setOrderQty] = useState(1000);
  const [orderNotes, setOrderNotes] = useState('');
  const [orderEngagementTargets, setOrderEngagementTargets] = useState<EngagementTargets>({
    ...DEFAULT_ENGAGEMENT_TARGETS,
  });
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [servicePlatformFilter, setServicePlatformFilter] = useState<ServicePlatform | 'All'>('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    'all' | 'pending' | 'approved' | 'processing' | 'completed' | 'rejected'
  >('all');

  // Support Form State
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState<SupportTicket['category']>('Campaign Review');
  const [ticketPriority, setTicketPriority] = useState<SupportTicket['priority']>('medium');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Settings Form State
  const [setDisplayName, setSetDisplayName] = useState(profile?.displayName || '');
  const [setCountry, setSetCountry] = useState(profile?.countryCode || 'ZM');
  const [setPhone, setSetPhone] = useState(privateInfo?.phone || '');
  const [savingSettings, setSavingSettings] = useState(false);

  // Misc
  const [copiedCode, setCopiedCode] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    if (profile) {
      setSetDisplayName(profile.displayName);
      setSetCountry(profile.countryCode);
    }
    if (privateInfo) {
      setSetPhone(privateInfo.phone || '');
    }
  }, [profile, privateInfo]);

  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const notifyUser = (type: 'success' | 'error', text: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback({ type, text });
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 5000);
  };

  const loadWorkspace = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [ws, svcs] = await Promise.all([
        fetchUserWorkspaceData(profile.uid),
        fetchPublicServices(),
      ]);
      setCampaigns(ws.campaigns);
      setOrders(ws.orders);
      setNotifications(ws.notifications);
      setReferrals(ws.referrals);
      setTickets(ws.tickets);
      setPhotoProjects(ws.photoProjects);
      setSocialAccounts(ws.socialAccounts);
      setScheduledPosts(ws.scheduledPosts);
      if (svcs.length > 0) {
        setServices(svcs.filter((s) => s.active));
      } else {
        setServices(
          DEFAULT_SERVICES_CATALOG.map((s, idx) => ({
            ...s,
            id: `catalog-${idx}`,
            createdAt: profile.createdAt,
            updatedAt: profile.updatedAt,
          }))
        );
      }
    } catch (err) {
      notifyUser('error', err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const activeCampaignsCount = useMemo(
    () => campaigns.filter((c) => c.status === 'active').length,
    [campaigns]
  );

  const completedOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'completed').length,
    [orders]
  );

  const handleOpenCreateCampaign = (presetPlatform?: SocialPlatform | SocialBoosterPlatform) => {
    setEditingCampaign(null);
    setCampTitle('');
    setCampPlatform(presetPlatform || 'Instagram');
    setCampObjective('Brand Awareness');
    setCampUrl('');
    setCampRegion(getCountryConfig(profile?.countryCode || 'ZM').name);
    setCampBudget('25');
    setCampLaunchNow(true);
    setCampEngagementTargets({ ...DEFAULT_ENGAGEMENT_TARGETS });
    setShowCampaignModal(true);
  };

  const handleOpenEditCampaign = (camp: MediaCampaign) => {
    setEditingCampaign(camp);
    setCampTitle(camp.title);
    setCampPlatform(camp.platform);
    setCampObjective(camp.objective);
    setCampUrl(camp.targetUrl);
    setCampRegion(camp.targetRegion);
    setCampBudget(String(camp.budget));
    setCampEngagementTargets({
      likes: camp.targetLikes ?? 0,
      followers: camp.targetFollowers ?? 0,
      comments: camp.targetComments ?? 0,
      views: camp.targetViews ?? 0,
      shares: camp.targetShares ?? 0,
    });
    setShowCampaignModal(true);
  };

  const handleSubmitCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (campTitle.trim().length < 2 || campRegion.trim().length < 2 || !isValidHttpUrl(campUrl)) {
      notifyUser('error', 'Enter a campaign title, region (min 2 characters), and valid https:// target URL.');
      return;
    }

    setSubmittingCampaign(true);
    try {
      if (editingCampaign) {
        const nextStatus =
          editingCampaign.status === 'active' || editingCampaign.status === 'paused' || editingCampaign.status === 'draft'
            ? editingCampaign.status
            : 'paused';
        await updateCampaignByUser(editingCampaign.id, {
          title: campTitle,
          targetUrl: campUrl,
          targetRegion: campRegion,
          status: nextStatus,
          engagementTargets: campEngagementTargets,
        });
        notifyUser('success', 'Campaign updated.');
      } else {
        const budgetNum = roundMoney(Number(campBudget));
        if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
          notifyUser('error', 'Budget must be greater than $0.00.');
          setSubmittingCampaign(false);
          return;
        }
        await createMediaCampaign({
          user: profile,
          title: campTitle,
          platform: campPlatform,
          objective: campObjective,
          targetUrl: campUrl,
          targetRegion: campRegion,
          budget: budgetNum,
          launchNow: campLaunchNow,
          engagementTargets: campEngagementTargets,
        });
        await refreshProfile();
        notifyUser('success', campLaunchNow ? 'Campaign launched.' : 'Campaign saved as draft.');
      }
      setShowCampaignModal(false);
      await loadWorkspace();
    } catch (err) {
      notifyUser('error', err instanceof Error ? err.message : 'Unable to save campaign.');
    } finally {
      setSubmittingCampaign(false);
    }
  };

  const handleToggleCampaignPause = async (camp: MediaCampaign) => {
    if (camp.status !== 'active' && camp.status !== 'paused' && camp.status !== 'draft') return;
    const nextStatus = camp.status === 'active' ? 'paused' : 'active';
    try {
      await updateCampaignByUser(camp.id, {
        title: camp.title,
        targetUrl: camp.targetUrl,
        targetRegion: camp.targetRegion,
        status: nextStatus,
      });
      notifyUser('success', `Campaign ${nextStatus}.`);
      await loadWorkspace();
    } catch (err) {
      notifyUser('error', err instanceof Error ? err.message : 'Could not update campaign.');
    }
  };

  const handleOpenOrderModal = (svc: MarketingService) => {
    setOrderModalService(svc);
    setOrderUrl('');
    setOrderQty(Math.max(svc.minQuantity, sumEngagementTargets(DEFAULT_ENGAGEMENT_TARGETS)));
    setOrderNotes('');
    setOrderEngagementTargets({ ...DEFAULT_ENGAGEMENT_TARGETS });
  };

  const handleOrderTargetsChange = (next: EngagementTargets) => {
    setOrderEngagementTargets(next);
    if (orderModalService) {
      const total = sumEngagementTargets(next);
      if (total > 0) {
        setOrderQty(Math.max(1, Math.min(orderModalService.maxQuantity, total)));
      }
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !orderModalService) return;
    if (!isValidHttpUrl(orderUrl)) {
      notifyUser('error', 'Please enter a valid https:// post, video, or profile URL.');
      return;
    }
    const cleanQty = Math.floor(orderQty);
    if (!Number.isFinite(cleanQty) || cleanQty < 1 || cleanQty > 10_000_000) {
      notifyUser('error', 'Quantity must be between 1 and 10,000,000.');
      return;
    }

    setSubmittingOrder(true);
    try {
      await placePromotionOrder({
        user: profile,
        service: orderModalService,
        targetUrl: orderUrl,
        quantity: cleanQty,
        notes: orderNotes,
        engagementTargets: orderEngagementTargets,
        existingOrders: orders,
      });
      setOrderModalService(null);
      await Promise.all([refreshProfile(), loadWorkspace()]);
      notifyUser('success', 'Free order submitted ($0.00) and queued for admin review.');
    } catch (err) {
      notifyUser('error', err instanceof Error ? err.message : 'Failed to submit free order.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      await cancelPendingOrder(orderId);
      notifyUser('success', 'Pending order cancelled.');
      await loadWorkspace();
    } catch (err) {
      notifyUser('error', err instanceof Error ? err.message : 'Unable to cancel order.');
    }
  };

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (ticketSubject.trim().length < 3 || ticketMessage.trim().length < 5) {
      notifyUser('error', 'Provide a clear subject and message.');
      return;
    }
    setSubmittingTicket(true);
    try {
      await submitSupportTicket({
        userId: profile.uid,
        subject: ticketSubject,
        category: ticketCategory,
        priority: ticketPriority,
        message: ticketMessage,
      });
      setTicketSubject('');
      setTicketMessage('');
      await loadWorkspace();
      notifyUser('success', 'Support ticket submitted. Our team will respond shortly.');
    } catch (err) {
      notifyUser('error', err instanceof Error ? err.message : 'Unable to submit ticket.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (setDisplayName.trim().length < 2) {
      notifyUser('error', 'Display name must be at least 2 characters.');
      return;
    }
    setSavingSettings(true);
    try {
      await updateUserProfileAndPrivate({
        uid: profile.uid,
        displayName: setDisplayName,
        countryCode: setCountry,
        phone: setPhone,
        maskedPayoutAccount: privateInfo?.maskedPayoutAccount || '',
      });
      await refreshProfile();
      notifyUser('success', 'Account preferences updated.');
    } catch (err) {
      notifyUser('error', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCopyReferral = async () => {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.referralCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      notifyUser('error', 'Clipboard access unavailable.');
    }
  };

  if (!profile) return null;

  const navItems: { id: UserTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'photoBooster', label: 'Photo Booster', icon: Sparkles },
    { id: 'socialBooster', label: 'Social Media Booster', icon: Share2 },
    { id: 'projects', label: 'My Projects', icon: FolderKanban, badge: photoProjects.length },
    { id: 'downloads', label: 'Download History', icon: Download },
    { id: 'campaigns', label: 'Campaign Manager', icon: Megaphone },
    { id: 'usage', label: 'Usage Statistics', icon: BarChart3 },
    { id: 'orders', label: 'Free Orders & Services', icon: ShoppingBag, badge: orders.filter((o) => o.status === 'pending').length },
    { id: 'referrals', label: 'Referrals', icon: Gift },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'support', label: 'Support', icon: HelpCircle },
    { id: 'settings', label: 'Account Settings', icon: Settings },
  ];

  const filteredServices =
    servicePlatformFilter === 'All'
      ? services
      : services.filter((s) => s.platform === servicePlatformFilter);

  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
    const q = orderSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      o.serviceName.toLowerCase().includes(q) ||
      o.platform.toLowerCase().includes(q) ||
      o.targetUrl.toLowerCase().includes(q) ||
      (o.assignedProvider || '').toLowerCase().includes(q) ||
      o.status.toLowerCase().includes(q)
    );
  });

  const visibleNotifications =
    notifFilter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181A1F] dark:bg-[#0B0F17] dark:text-[#F4F1EA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E2DDD2] dark:border-[#242E42] bg-white dark:bg-[#101622]">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2DDD2] dark:border-[#242E42]">
          <span className="font-display text-lg font-bold tracking-tight text-[#181A1F] dark:text-[#F4F1EA] whitespace-nowrap">
            Media Booster
          </span>
          <span className="text-[11px] font-mono text-[#8B6428] dark:text-[#C69749]">
            {profile.countryCode} · {profile.currency}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#1B315E] text-white dark:bg-[#C69749] dark:text-[#0B0F17] font-semibold'
                    : 'text-[#575B66] dark:text-[#A6AEBE] hover:bg-[#EFECE4]/70 dark:hover:bg-[#171F2E] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                      isActive
                        ? 'bg-white/20 text-white dark:bg-[#0B0F17]/20 dark:text-[#0B0F17]'
                        : 'bg-[#EFECE4] dark:bg-[#171F2E] text-[#8B6428] dark:text-[#C69749]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2DDD2] dark:border-[#242E42] space-y-2.5">
          {isAdmin && onSwitchToAdmin && (
            <button
              type="button"
              onClick={onSwitchToAdmin}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#1B315E] dark:border-[#C69749] text-[#1B315E] dark:text-[#C69749] hover:bg-[#1B315E] hover:text-white dark:hover:bg-[#C69749] dark:hover:text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5" />
              Switch to Admin Console
            </button>
          )}
          <div className="flex items-center gap-3 pt-1">
            <img
              src={profile.avatarUrl || '/src/assets/images/avatar_user_default_1796726238642.jpg'}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = '/src/assets/images/avatar_user_default_1796726238642.jpg';
              }}
              className="w-9 h-9 rounded-lg object-cover border border-[#D8D1C4] dark:border-[#2B364C] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#181A1F] dark:text-[#F4F1EA] truncate">
                {profile.displayName}
              </p>
              <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] truncate">
                {privateInfo?.email || profile.role}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 rounded-lg text-[#575B66] hover:text-rose-700 dark:hover:text-rose-400 hover:bg-[#EFECE4] dark:hover:bg-[#171F2E] transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-72 max-w-full bg-white dark:bg-[#101622] h-full flex flex-col border-r border-[#E2DDD2] dark:border-[#242E42] z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E2DDD2] dark:border-[#242E42]">
              <span className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                Media Booster
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-lg text-[#575B66] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium ${
                      activeTab === item.id
                        ? 'bg-[#1B315E] text-white dark:bg-[#C69749] dark:text-[#0B0F17] font-semibold'
                        : 'text-[#3C4049] dark:text-[#D5DAE4]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="text-xs font-mono">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E2DDD2] dark:border-[#242E42] space-y-2">
              {isAdmin && onSwitchToAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onSwitchToAdmin();
                  }}
                  className="w-full py-2 rounded-lg border border-[#1B315E] dark:border-[#C69749] text-[#1B315E] dark:text-[#C69749] text-xs font-semibold"
                >
                  Admin Console
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                className="w-full py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs font-medium text-rose-700 dark:text-rose-400"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4]/95 dark:bg-[#0B0F17]/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-[#3C4049] dark:text-[#D5DAE4]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#575B66] dark:text-[#A6AEBE] truncate">
              <span className="font-display">Media Booster</span>
              <span aria-hidden="true"> / </span>
              <span className="font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                {navItems.find((i) => i.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              aria-label="Refresh workspace"
              className="p-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-white dark:bg-[#121824] text-[#575B66] dark:text-[#A6AEBE] hover:border-[#1B315E] dark:hover:border-[#C69749] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-white dark:bg-[#121824] text-[#575B66] dark:text-[#A6AEBE] hover:border-[#1B315E] dark:hover:border-[#C69749] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[#D4A853]" /> : <Moon className="w-4 h-4 text-[#1B315E]" />}
            </button>
          </div>
        </header>

        {/* Global Announcement / Feedback Banner */}
        <div className="px-4 sm:px-6 pt-4 space-y-3">
          {settings?.announcement && (
            <div className="bg-[#EFECE4] dark:bg-[#171F2E] border border-[#D8D1C4] dark:border-[#2B364C] rounded-lg px-4 py-2.5 text-xs text-[#3C4049] dark:text-[#D5DAE4]">
              {settings.announcement}
            </div>
          )}
          {feedback && (
            <div
              role="status"
              className={`rounded-lg px-4 py-2.5 text-xs font-medium border flex items-center justify-between gap-3 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)} className="shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <>
              {/* 4 KPI Cards */}
              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs font-medium text-[#575B66] dark:text-[#A6AEBE]">
                    Photos Enhanced
                  </p>
                  <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1.5 tabular-nums">
                    {photoProjects.length}
                  </p>
                  <p className="text-xs text-[#8B6428] dark:text-[#C69749] mt-1 tabular-nums">
                    {photoProjects.reduce((acc, p) => acc + p.downloadCount, 0)} HD/2K/4K downloads
                  </p>
                </div>

                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs font-medium text-[#575B66] dark:text-[#A6AEBE]">
                    Active Campaigns
                  </p>
                  <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1.5 tabular-nums">
                    {activeCampaignsCount}
                  </p>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-1 tabular-nums">
                    {campaigns.length} total campaigns created
                  </p>
                </div>

                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs font-medium text-[#575B66] dark:text-[#A6AEBE]">
                    Total Orders
                  </p>
                  <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1.5 tabular-nums">
                    {orders.length}
                  </p>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-1 tabular-nums">
                    Authorized promotion queue
                  </p>
                </div>

                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs font-medium text-[#575B66] dark:text-[#A6AEBE]">
                    Completed Orders
                  </p>
                  <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1.5 tabular-nums">
                    {completedOrdersCount}
                  </p>
                  <p className="text-xs text-[#1B5E43] dark:text-[#5DC296] mt-1 tabular-nums">
                    {socialAccounts.filter((a) => a.status === 'connected').length} connected channels
                  </p>
                </div>
              </div>

              {/* Quick Actions Bar */}
              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="font-display text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                  Quick Actions
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('photoBooster')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#1E335A] dark:hover:bg-[#284475] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Photo Booster
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('socialBooster')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#171F2E] hover:border-[#1B315E] dark:hover:border-[#C69749] text-[#181A1F] dark:text-[#F4F1EA] text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Social Booster
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenCreateCampaign()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#171F2E] hover:border-[#1B315E] dark:hover:border-[#C69749] text-[#181A1F] dark:text-[#F4F1EA] text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Campaign
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8B6428] hover:bg-[#755320] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Submit Free Order
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('referrals')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] hover:border-[#B88A44] text-[#3C4049] dark:text-[#D5DAE4] text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    Invite & Earn
                  </button>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8">
                  <CampaignPerformanceChart campaigns={campaigns} orders={orders} />
                </div>
                <div className="lg:col-span-4">
                  <PlatformBreakdownCard campaigns={campaigns} orders={orders} />
                </div>
              </div>

              {/* Recent Promotion Orders */}
              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-[#EFECE4] dark:border-[#242E42] flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    Recent Promotion Orders
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-semibold text-[#1B315E] dark:text-[#C69749] hover:underline whitespace-nowrap"
                  >
                    Open Free Order Dashboard
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm text-[#575B66] dark:text-[#A6AEBE]">
                      No promotion orders submitted yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="mt-3 px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                    >
                      SUBMIT FREE ORDER
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                        <tr>
                          <th className="px-5 py-3 font-medium">Service</th>
                          <th className="px-5 py-3 font-medium">Platform</th>
                          <th className="px-5 py-3 font-medium text-right">Quantity</th>
                          <th className="px-5 py-3 font-medium text-right">Submission Fee</th>
                          <th className="px-5 py-3 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                        {orders.slice(0, 6).map((ord) => (
                          <tr key={ord.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#171F2E]/60">
                            <td className="px-5 py-3 font-medium text-[#181A1F] dark:text-[#F4F1EA]">
                              {ord.serviceName}
                            </td>
                            <td className="px-5 py-3">
                              <div className="inline-flex items-center gap-2 text-[#3C4049] dark:text-[#D5DAE4]">
                                <PlatformMark platform={ord.platform} size="sm" />
                                <span>{ord.platform}</span>
                              </div>
                            </td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums text-[#3C4049] dark:text-[#D5DAE4]">
                              {ord.quantity.toLocaleString()}
                            </td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-[#1B5E43] dark:text-[#5DC296]">
                              {ord.totalCost === 0 ? '$0.00 FREE' : formatUsd(ord.totalCost)}
                            </td>
                            <td className="px-5 py-3">
                              <StatusText status={ord.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'photoBooster' && (
            <PhotoBoosterPanel
              profile={profile}
              onProjectSaved={loadWorkspace}
              onNotify={notifyUser}
              initialUrlToLoad={initialPhotoUrl}
              onClearInitialUrl={() => setInitialPhotoUrl(null)}
            />
          )}

          {activeTab === 'socialBooster' && (
            <SocialBoosterPanel
              profile={profile}
              socialAccounts={socialAccounts}
              scheduledPosts={scheduledPosts}
              campaigns={campaigns}
              onRefresh={loadWorkspace}
              onOpenCreateCampaign={(p) => handleOpenCreateCampaign(p)}
              onToggleCampaignPause={handleToggleCampaignPause}
              onNotify={notifyUser}
            />
          )}

          {activeTab === 'projects' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    My Projects
                  </h2>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                    Saved AI Photo Booster enhancements, resolution metadata, and clarity scores.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(['All', 'HD', '2K', '4K'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setProjectFilterTier(tier)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        projectFilterTier === tier
                          ? 'bg-[#1B315E] border-[#1B315E] text-white dark:bg-[#C69749] dark:border-[#C69749] dark:text-[#0B0F17]'
                          : 'border-[#D8D1C4] dark:border-[#2B364C] text-[#3C4049] dark:text-[#D5DAE4]'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setActiveTab('photoBooster')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#8B6428] hover:bg-[#755320] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Enhance New Photo
                  </button>
                </div>
              </div>

              {photoProjects.filter((p) => projectFilterTier === 'All' || p.resolutionTier === projectFilterTier).length === 0 ? (
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-10 text-center space-y-3">
                  <FolderKanban className="w-8 h-8 mx-auto text-[#9E978B]" />
                  <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    No photo projects found
                  </p>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] max-w-md mx-auto">
                    Enhance any photo in Photo Booster and it will automatically be cataloged here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('photoBooster')}
                    className="px-4 py-2 rounded-lg bg-[#1B315E] dark:bg-[#C69749] text-white dark:text-[#0B0F17] text-xs font-semibold"
                  >
                    Open Photo Booster
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {photoProjects
                    .filter((p) => projectFilterTier === 'All' || p.resolutionTier === projectFilterTier)
                    .map((proj) => (
                      <div
                        key={proj.id}
                        className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            {editingProjectId === proj.id ? (
                              <form
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  if (editingProjectTitle.trim().length < 2) {
                                    notifyUser('error', 'Project title must be at least 2 characters.');
                                    return;
                                  }
                                  try {
                                    await renamePhotoProject(proj.id, editingProjectTitle);
                                    setEditingProjectId(null);
                                    await loadWorkspace();
                                    notifyUser('success', 'Project renamed.');
                                  } catch (err) {
                                    notifyUser(
                                      'error',
                                      err instanceof Error ? err.message : 'Unable to rename project.'
                                    );
                                  }
                                }}
                                className="flex items-center gap-1.5 flex-1"
                              >
                                <input
                                  type="text"
                                  required
                                  minLength={2}
                                  value={editingProjectTitle}
                                  onChange={(e) => setEditingProjectTitle(e.target.value)}
                                  maxLength={120}
                                  className="flex-1 px-2 py-1 rounded border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA]"
                                />
                                <button
                                  type="submit"
                                  className="px-2 py-1 rounded bg-[#1B315E] dark:bg-[#C69749] text-white dark:text-[#0B0F17] text-[11px] font-semibold"
                                >
                                  Save
                                </button>
                              </form>
                            ) : (
                              <h3 className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] truncate">
                                {proj.title}
                              </h3>
                            )}
                            <span className="text-[11px] font-mono text-[#8B6428] dark:text-[#C69749] shrink-0">
                              {proj.resolutionTier} · {proj.outputFormat.toUpperCase()}
                            </span>
                          </div>

                          <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] truncate">
                            {proj.sourceType === 'url' ? 'URL' : 'Upload'}: {proj.sourceLabel}
                          </p>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#EFECE4] dark:border-[#242E42] text-xs tabular-nums">
                            <div>
                              <p className="text-[10px] text-[#575B66] dark:text-[#A6AEBE]">Source</p>
                              <p className="font-mono text-[#181A1F] dark:text-[#F4F1EA]">{proj.originalDimensions}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#575B66] dark:text-[#A6AEBE]">Enhanced</p>
                              <p className="font-mono text-[#1B5E43] dark:text-[#5DC296]">{proj.enhancedDimensions}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#575B66] dark:text-[#A6AEBE]">Clarity</p>
                              <p className="font-mono text-[#181A1F] dark:text-[#F4F1EA]">
                                {proj.qualityScoreBefore}→{proj.qualityScoreAfter}
                              </p>
                            </div>
                          </div>

                          <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] line-clamp-2">
                            {proj.enhancementsSummary}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#EFECE4] dark:border-[#242E42] flex items-center justify-between gap-2 text-xs">
                          <span className="text-[11px] font-mono text-[#575B66] dark:text-[#A6AEBE] tabular-nums">
                            {proj.downloadCount} downloads
                          </span>
                          <div className="flex items-center gap-1.5">
                            {proj.sourceType === 'url' && isValidHttpUrl(proj.sourceLabel) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setInitialPhotoUrl(proj.sourceLabel);
                                  setActiveTab('photoBooster');
                                }}
                                className="px-2.5 py-1 rounded border border-[#D8D1C4] dark:border-[#2B364C] text-[11px] font-medium text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#1B315E] dark:hover:border-[#C69749]"
                              >
                                Re-enhance
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label="Rename project"
                              onClick={() => {
                                setEditingProjectId(proj.id);
                                setEditingProjectTitle(proj.title);
                              }}
                              className="p-1.5 rounded border border-[#D8D1C4] dark:border-[#2B364C] text-[#575B66] dark:text-[#A6AEBE] hover:border-[#1B315E] dark:hover:border-[#C69749]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Delete project"
                              onClick={async () => {
                                try {
                                  await deletePhotoProject(proj.id);
                                  await loadWorkspace();
                                  notifyUser('success', 'Photo project deleted.');
                                } catch (err) {
                                  notifyUser(
                                    'error',
                                    err instanceof Error ? err.message : 'Unable to delete photo project.'
                                  );
                                }
                              }}
                              className="p-1.5 rounded border border-[#D8D1C4] dark:border-[#2B364C] text-rose-700 dark:text-rose-400 hover:border-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'downloads' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    Download History
                  </h2>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                    Audit log of all enhanced HD, 2K, and 4K exports downloaded to your devices.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('photoBooster')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold self-start"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Open Photo Booster</span>
                </button>
              </div>

              {photoProjects.filter((p) => p.downloadCount > 0).length === 0 ? (
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-10 text-center space-y-2">
                  <Download className="w-8 h-8 mx-auto text-[#9E978B]" />
                  <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    No downloads recorded yet
                  </p>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    When you download an enhanced photo in Photo Booster, its format, dimensions, and download count appear here.
                  </p>
                </div>
              ) : (
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                        <tr>
                          <th className="px-5 py-3 font-medium">Project</th>
                          <th className="px-5 py-3 font-medium">Tier & Format</th>
                          <th className="px-5 py-3 font-medium">Dimensions</th>
                          <th className="px-5 py-3 font-medium text-right">Downloads</th>
                          <th className="px-5 py-3 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                        {photoProjects
                          .filter((p) => p.downloadCount > 0)
                          .map((p) => (
                            <tr key={p.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#171F2E]/60">
                              <td className="px-5 py-3">
                                <p className="font-semibold text-[#181A1F] dark:text-[#F4F1EA]">{p.title}</p>
                                <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] truncate max-w-xs">
                                  {p.detectedSubject}
                                </p>
                              </td>
                              <td className="px-5 py-3 font-mono text-[#3C4049] dark:text-[#D5DAE4]">
                                {p.resolutionTier} · {p.outputFormat.toUpperCase()}
                              </td>
                              <td className="px-5 py-3 font-mono tabular-nums text-[#3C4049] dark:text-[#D5DAE4]">
                                {p.originalDimensions} → {p.enhancedDimensions}
                              </td>
                              <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-[#1B5E43] dark:text-[#5DC296]">
                                {p.downloadCount}
                              </td>
                              <td className="px-5 py-3 text-right">
                                {p.sourceType === 'url' && isValidHttpUrl(p.sourceLabel) ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInitialPhotoUrl(p.sourceLabel);
                                      setActiveTab('photoBooster');
                                    }}
                                    className="text-xs font-medium text-[#1B315E] dark:text-[#C69749] hover:underline"
                                  >
                                    Re-open
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-[#7E828E]">Device Upload</span>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'usage' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                  Usage Statistics
                </h2>
                <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                  Combined activity across AI Photo Booster, Social Media Booster, promotion orders, and campaign delivery.
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Photos Enhanced</p>
                  <p className="font-display text-2xl font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-1">
                    {photoProjects.length}
                  </p>
                  <p className="text-[11px] text-[#8B6428] dark:text-[#C69749] mt-1 tabular-nums">
                    {photoProjects.filter((p) => p.resolutionTier === '4K').length} at 4K ·{' '}
                    {photoProjects.filter((p) => p.resolutionTier === '2K').length} at 2K
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Photo Downloads</p>
                  <p className="font-display text-2xl font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-1">
                    {photoProjects.reduce((sum, p) => sum + (p.downloadCount || 0), 0)}
                  </p>
                  <p className="text-[11px] text-[#1B5E43] dark:text-[#5DC296] mt-1">
                    Exported assets
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Connected Channels</p>
                  <p className="font-display text-2xl font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-1">
                    {socialAccounts.filter((a) => a.status === 'connected').length}
                  </p>
                  <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-1">
                    {scheduledPosts.length} scheduled posts
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Total Campaign Spend</p>
                  <p className="font-display text-2xl font-bold tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-1">
                    {formatUsd(profile.totalSpent)}
                  </p>
                  <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-1">
                    {campaigns.length} campaigns · {orders.length} orders
                  </p>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8">
                  <CampaignPerformanceChart campaigns={campaigns} orders={orders} />
                </div>
                <div className="lg:col-span-4">
                  <PlatformBreakdownCard campaigns={campaigns} orders={orders} />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'campaigns' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    Campaign Manager
                  </h2>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                    Create, pause, and monitor authorized advertising campaigns across Instagram, Facebook, TikTok, YouTube, and X.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenCreateCampaign()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap self-start"
                >
                  <Plus className="w-4 h-4" />
                  Create Campaign
                </button>
              </div>

              {campaigns.length === 0 ? (
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-10 text-center">
                  <p className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    No media campaigns created yet
                  </p>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-1 max-w-md mx-auto">
                    Launch your first targeted social campaign or save a draft for later review.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleOpenCreateCampaign()}
                    className="mt-4 px-4 py-2 rounded-lg bg-[#1B315E] dark:bg-[#C69749] text-white dark:text-[#0B0F17] text-xs font-semibold"
                  >
                    Create First Campaign
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-4">
                  {campaigns.map((camp) => (
                    <div
                      key={camp.id}
                      className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlatformMark platform={camp.platform} />
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] truncate">
                                {camp.title}
                              </h3>
                              <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                                {camp.objective} · {camp.targetRegion}
                              </p>
                            </div>
                          </div>
                          <StatusText status={camp.status} />
                        </div>

                        <div className="grid grid-cols-4 gap-2 mt-4 pt-4 border-t border-[#EFECE4] dark:border-[#242E42] text-center tabular-nums">
                          <div>
                            <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">Views</p>
                            <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] mt-0.5">
                              {camp.impressions.toLocaleString()}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">Engaged</p>
                            <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] mt-0.5">
                              {camp.engagements.toLocaleString()}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">Clicks</p>
                            <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] mt-0.5">
                              {camp.clicks.toLocaleString()}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">Followers</p>
                            <p className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] mt-0.5">
                              +{camp.followersGained.toLocaleString()}
                            </p>
                          </div>
                        </div>

                        {(camp.targetLikes ||
                          camp.targetFollowers ||
                          camp.targetComments ||
                          camp.targetViews ||
                          camp.targetShares) ? (
                          <div className="mt-3 pt-2.5 border-t border-[#EFECE4] dark:border-[#242E42] text-[11px] font-mono tabular-nums text-[#575B66] dark:text-[#A6AEBE]">
                            Goals: {(camp.targetLikes ?? 0).toLocaleString()} likes ·{' '}
                            {(camp.targetFollowers ?? 0).toLocaleString()} followers ·{' '}
                            {(camp.targetComments ?? 0).toLocaleString()} comments ·{' '}
                            {(camp.targetViews ?? 0).toLocaleString()} views ·{' '}
                            {(camp.targetShares ?? 0).toLocaleString()} shares
                          </div>
                        ) : null}
                      </div>

                      <div className="mt-4 pt-3 border-t border-[#EFECE4] dark:border-[#242E42] flex items-center justify-between gap-3 text-xs">
                        <span className="font-mono tabular-nums text-[#3C4049] dark:text-[#D5DAE4]">
                          Spent {formatUsd(camp.spent)} / {formatUsd(camp.budget)}
                        </span>
                        {(camp.status === 'active' || camp.status === 'paused' || camp.status === 'draft') && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditCampaign(camp)}
                              className="px-2.5 py-1 rounded border border-[#D8D1C4] dark:border-[#2B364C] text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#1B315E] dark:hover:border-[#C69749]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleCampaignPause(camp)}
                              className="px-2.5 py-1 rounded bg-[#1B315E] dark:bg-[#C69749] text-white dark:text-[#0B0F17] font-medium"
                            >
                              {camp.status === 'active' ? 'Pause' : 'Activate'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-6">
              {/* Primary Free Order Dashboard */}
              <FreeOrderDashboard
                profile={profile}
                services={services}
                existingOrders={orders}
                onOrderSubmitted={async () => {
                  await Promise.all([refreshProfile(), loadWorkspace()]);
                }}
                onNotify={notifyUser}
              />

              {/* Order Tracking & Status History */}
              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-[#EFECE4] dark:border-[#242E42] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                      Order Tracking & Status Updates ({filteredOrders.length})
                    </h3>
                    <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                      Track pending, approved, processing, completed, and rejected requests in real time.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#171F2E] rounded-lg border border-[#E2DDD2] dark:border-[#242E42]">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'pending', label: 'Pending' },
                          { id: 'approved', label: 'Approved' },
                          { id: 'processing', label: 'Processing' },
                          { id: 'completed', label: 'Completed' },
                          { id: 'rejected', label: 'Rejected' },
                        ] as const
                      ).map((tab) => {
                        const count =
                          tab.id === 'all'
                            ? orders.length
                            : orders.filter((o) => o.status === tab.id).length;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setOrderStatusFilter(tab.id)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                              orderStatusFilter === tab.id
                                ? 'bg-[#1B315E] text-white dark:bg-[#C69749] dark:text-[#0B0F17]'
                                : 'text-[#575B66] dark:text-[#A6AEBE] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
                            }`}
                          >
                            {tab.label} ({count})
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#7E828E] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search URL or platform..."
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        className="pl-8 pr-3 py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] focus:outline-none focus:ring-2 focus:ring-[#1B315E] dark:focus:ring-[#C69749]"
                      />
                    </div>
                  </div>
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    No matching orders in this view. Use the Free Order Dashboard above to submit a free boosting request.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                        <tr>
                          <th className="px-5 py-3 font-medium">Platform & Request</th>
                          <th className="px-5 py-3 font-medium">Post / Profile URL</th>
                          <th className="px-5 py-3 font-medium text-right">Fulfillment Progress</th>
                          <th className="px-5 py-3 font-medium text-right">Fee</th>
                          <th className="px-5 py-3 font-medium">Status & Provider</th>
                          <th className="px-5 py-3 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                        {filteredOrders.map((ord) => {
                          const pct =
                            ord.quantity > 0
                              ? Math.min(100, Math.round((ord.deliveredCount / ord.quantity) * 100))
                              : 0;
                          return (
                            <tr key={ord.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#171F2E]/60">
                              <td className="px-5 py-3.5">
                                <div className="flex items-start gap-2.5">
                                  <PlatformMark platform={ord.platform} size="md" />
                                  <div>
                                    <p className="font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                                      {ord.serviceName}
                                    </p>
                                    <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">
                                      {ord.platform}
                                    </p>
                                    {(ord.targetLikes ||
                                      ord.targetFollowers ||
                                      ord.targetComments ||
                                      ord.targetViews ||
                                      ord.targetShares) ? (
                                      <p className="text-[11px] font-mono tabular-nums text-[#8B6428] dark:text-[#C69749] mt-0.5">
                                        {(ord.targetLikes ?? 0).toLocaleString()} likes ·{' '}
                                        {(ord.targetFollowers ?? 0).toLocaleString()} followers ·{' '}
                                        {(ord.targetComments ?? 0).toLocaleString()} comments ·{' '}
                                        {(ord.targetViews ?? 0).toLocaleString()} views ·{' '}
                                        {(ord.targetShares ?? 0).toLocaleString()} shares
                                      </p>
                                    ) : null}
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-3.5 max-w-[200px]">
                                <p className="truncate text-[#3C4049] dark:text-[#D5DAE4] font-mono">
                                  {ord.targetUrl}
                                </p>
                                {ord.notes && (
                                  <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] truncate mt-0.5">
                                    Note: {ord.notes}
                                  </p>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <p className="font-mono tabular-nums text-[#181A1F] dark:text-[#F4F1EA] font-medium">
                                  {ord.deliveredCount.toLocaleString()} / {ord.quantity.toLocaleString()}
                                </p>
                                <div className="w-28 ml-auto h-1.5 bg-[#EFECE4] dark:bg-[#171F2E] rounded-full overflow-hidden mt-1">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#1B315E] to-[#C69749] rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </td>
                              <td className="px-5 py-3.5 text-right font-mono tabular-nums font-bold text-[#1B5E43] dark:text-[#5DC296]">
                                {ord.totalCost === 0 ? '$0.00 FREE' : formatUsd(ord.totalCost)}
                              </td>
                              <td className="px-5 py-3.5">
                                <StatusText status={ord.status} />
                                {ord.assignedProvider && (
                                  <p className="text-[11px] text-[#8B6428] dark:text-[#C69749] mt-0.5">
                                    {ord.assignedProvider}
                                  </p>
                                )}
                                {ord.adminNote && (
                                  <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-0.5 max-w-[180px] truncate">
                                    {ord.adminNote}
                                  </p>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                {ord.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleCancelOrder(ord.id)}
                                    className="text-xs text-rose-700 dark:text-rose-400 hover:underline font-medium"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Authorized Service Catalog */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    Authorized Promotion Services Catalog
                  </h2>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                    Pick any specialized service package below to submit a free boosting request with zero checkout fee.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#171F2E] rounded-lg border border-[#E2DDD2] dark:border-[#242E42]">
                  {(['All', 'Instagram', 'TikTok', 'YouTube', 'Facebook', 'X', 'Multi-Platform'] as const).map(
                    (p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setServicePlatformFilter(p)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          servicePlatformFilter === p
                            ? 'bg-white dark:bg-[#C69749] text-[#181A1F] dark:text-[#0B0F17] font-semibold'
                            : 'text-[#575B66] dark:text-[#A6AEBE]'
                        }`}
                      >
                        {p !== 'All' && <PlatformMark platform={p} size="sm" />}
                        <span>{p}</span>
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredServices.map((svc) => (
                  <div
                    key={svc.id}
                    className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 flex flex-col justify-between hover:border-[#B88A44] dark:hover:border-[#C69749] transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2.5 mb-2.5">
                        <PlatformMark platform={svc.platform} size="md" />
                        <span className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                          {svc.platform} · {svc.deliveryMethod}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                        {svc.name}
                      </h3>
                      <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] mt-1.5 leading-relaxed">
                        {svc.description}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-[#EFECE4] dark:border-[#242E42] flex items-center justify-between">
                      <div className="tabular-nums">
                        <span className="text-sm font-bold text-[#1B5E43] dark:text-[#5DC296] font-mono">
                          $0.00 FREE
                        </span>
                        <span className="block text-[10px] text-[#575B66] dark:text-[#A6AEBE]">
                          Est. {svc.estimatedTurnaround}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenOrderModal(svc)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        Free Request
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'referrals' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-6 grid md:grid-cols-12 gap-6 items-center">
                <div className="md:col-span-7">
                  <h2 className="font-display text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    Invite Creators & Businesses
                  </h2>
                  <p className="text-sm text-[#3C4049] dark:text-[#D5DAE4] mt-1.5">
                    Share your Media Booster referral code. You earn{' '}
                    <span className="font-semibold text-[#8B6428] dark:text-[#C69749] tabular-nums">
                      {formatUsd(settings?.referralRewardUsd ?? 5)}
                    </span>{' '}
                    in referral rewards once each invited partner is verified.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <div className="px-4 py-2.5 rounded-lg bg-[#FAF8F4] dark:bg-[#0B0F17] border border-[#D8D1C4] dark:border-[#2B364C] font-mono text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                      {profile.referralCode}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyReferral()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors"
                    >
                      {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedCode ? 'Copied Code' : 'Copy Referral Code'}</span>
                    </button>
                  </div>
                </div>
                <div className="md:col-span-5 grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-[#FAF8F4] dark:bg-[#0B0F17] border border-[#E2DDD2] dark:border-[#242E42]">
                    <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Invited Partners</p>
                    <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1 tabular-nums">
                      {referrals.length}
                    </p>
                  </div>
                  <div className="p-4 rounded-lg bg-[#FAF8F4] dark:bg-[#0B0F17] border border-[#E2DDD2] dark:border-[#242E42]">
                    <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Earned Credits</p>
                    <p className="font-display text-2xl font-bold text-[#1B5E43] dark:text-[#5DC296] mt-1 tabular-nums">
                      {formatUsd(profile.referralEarnings)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-[#EFECE4] dark:border-[#242E42]">
                  <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    Referral Attribution History
                  </h3>
                </div>
                {referrals.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    No referrals recorded yet. Share your code {profile.referralCode} with fellow creators.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                        <tr>
                          <th className="px-5 py-3 font-medium">Invited Creator</th>
                          <th className="px-5 py-3 font-medium">Code</th>
                          <th className="px-5 py-3 font-medium text-right">Reward</th>
                          <th className="px-5 py-3 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                        {referrals.map((r) => (
                          <tr key={r.id}>
                            <td className="px-5 py-3 font-medium text-[#181A1F] dark:text-[#F4F1EA]">
                              {r.referredDisplayName || r.referredUserId}
                            </td>
                            <td className="px-5 py-3 font-mono">{r.referralCode}</td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums">
                              {formatUsd(r.rewardAmount)}
                            </td>
                            <td className="px-5 py-3">
                              <StatusText status={r.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#EFECE4] dark:border-[#242E42] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    Notifications ({unreadCount} unread)
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#171F2E] rounded-lg border border-[#E2DDD2] dark:border-[#242E42]">
                    {(['all', 'unread'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setNotifFilter(f)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize ${
                          notifFilter === f
                            ? 'bg-white dark:bg-[#C69749] text-[#181A1F] dark:text-[#0B0F17] font-semibold'
                            : 'text-[#575B66] dark:text-[#A6AEBE]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await markAllNotificationsRead(notifications);
                          await loadWorkspace();
                        } catch (err) {
                          notifyUser(
                            'error',
                            err instanceof Error ? err.message : 'Unable to update notifications.'
                          );
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4]"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                {visibleNotifications.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    No notifications to display.
                  </div>
                ) : (
                  visibleNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={`px-5 py-4 flex items-start justify-between gap-4 ${
                        n.read ? 'opacity-75' : 'bg-[#F5EFE2]/60 dark:bg-[#171F2E]/70'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-medium text-[#8B6428] dark:text-[#C69749] capitalize">
                          {n.category}
                        </p>
                        <h4 className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] mt-0.5">
                          {n.title}
                        </h4>
                        <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] mt-1">
                          {n.message}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!n.read && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await markNotificationRead(n.id);
                                await loadWorkspace();
                              } catch (err) {
                                notifyUser(
                                  'error',
                                  err instanceof Error ? err.message : 'Unable to mark notification as read.'
                                );
                              }
                            }}
                            className="text-xs text-[#1B315E] dark:text-[#C69749] hover:underline"
                          >
                            Mark read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deleteNotification(n.id);
                              await loadWorkspace();
                            } catch (err) {
                              notifyUser(
                                'error',
                                err instanceof Error ? err.message : 'Unable to delete notification.'
                              );
                            }
                          }}
                          aria-label="Delete notification"
                          className="p-1.5 text-[#7E828E] hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'support' && (
            <div className="grid lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-6">
                <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA] mb-4">
                  Submit Support Request
                </h2>
                <form onSubmit={handleTicketSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                      Subject
                    </label>
                    <input
                      type="text"
                      maxLength={LIMITS.SUBJECT_MAX}
                      required
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      placeholder="e.g. Campaign approval or channel connection"
                      className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                        Category
                      </label>
                      <select
                        value={ticketCategory}
                        onChange={(e) => setTicketCategory(e.target.value as SupportTicket['category'])}
                        className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA]"
                      >
                        <option value="Campaign Review">Campaign Review</option>
                        <option value="API Integration">API Integration</option>
                        <option value="Account & Security">Account & Security</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                        Priority
                      </label>
                      <select
                        value={ticketPriority}
                        onChange={(e) => setTicketPriority(e.target.value as SupportTicket['priority'])}
                        className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA]"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                      Details
                    </label>
                    <textarea
                      rows={4}
                      required
                      maxLength={LIMITS.TICKET_MSG_MAX}
                      value={ticketMessage}
                      onChange={(e) => setTicketMessage(e.target.value)}
                      placeholder="Include campaign IDs, order details, or account questions..."
                      className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingTicket}
                    className="w-full py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-sm font-semibold transition-colors"
                  >
                    {submittingTicket ? 'Submitting...' : 'Send Ticket'}
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-6">
                <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA] mb-4">
                  Your Support Tickets ({tickets.length})
                </h3>
                {tickets.length === 0 ? (
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    No support tickets opened yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {tickets.map((t) => (
                      <div
                        key={t.id}
                        className="p-4 rounded-lg border border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4] dark:bg-[#0B0F17]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                              {t.subject}
                            </h4>
                            <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                              {t.category} · Priority: {t.priority}
                            </p>
                          </div>
                          <StatusText status={t.status} />
                        </div>
                        <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] mt-2.5">
                          {t.message}
                        </p>
                        {t.adminReply && (
                          <div className="mt-3 pt-3 border-t border-[#E2DDD2] dark:border-[#242E42] text-xs">
                            <p className="font-semibold text-[#8B6428] dark:text-[#C69749]">
                              Support Response:
                            </p>
                            <p className="text-[#181A1F] dark:text-[#F4F1EA] mt-1">{t.adminReply}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-2xl bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-6">
              <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA] mb-1">
                Account & Security Settings
              </h2>
              <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mb-5">
                Personal contact info is stored in an isolated private vault accessible only to you.
              </p>

              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={LIMITS.DISPLAY_NAME_MAX}
                    value={setDisplayName}
                    onChange={(e) => setSetDisplayName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                      Country & Region
                    </label>
                    <select
                      value={setCountry}
                      onChange={(e) => setSetCountry(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                    >
                      {COUNTRY_CONFIGS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.currency})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                      Verified Phone (Private)
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={setPhone}
                      onChange={(e) => setSetPhone(e.target.value)}
                      placeholder="+260 97 XXX XXXX"
                      className="w-full px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-[#E2DDD2] dark:border-[#242E42]">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex items-center gap-2 text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] hover:text-[#1B315E] dark:hover:text-[#C69749]"
                  >
                    {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme</span>
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-5 py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-sm font-semibold transition-colors"
                  >
                    {savingSettings ? 'Saving...' : 'Save Preferences'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Create / Edit Campaign Modal */}
      {showCampaignModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                {editingCampaign ? 'Edit Media Campaign' : 'Create Media Campaign'}
              </h3>
              <button type="button" onClick={() => setShowCampaignModal(false)}>
                <X className="w-5 h-5 text-[#7E828E]" />
              </button>
            </div>

            <form onSubmit={handleSubmitCampaign} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                  Campaign Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.CAMPAIGN_TITLE_MAX}
                  value={campTitle}
                  onChange={(e) => setCampTitle(e.target.value)}
                  placeholder="e.g. Q4 Product Launch Reels Push"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                />
              </div>

              {!editingCampaign && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                      Select Platform
                    </label>
                    <PlatformSelectorCards
                      selected={campPlatform}
                      onSelect={(plat) => setCampPlatform(plat)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                        Platform
                      </label>
                      <select
                        value={campPlatform}
                        onChange={(e) => setCampPlatform(e.target.value as SocialPlatform)}
                        className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                      >
                        <option value="Instagram">Instagram</option>
                        <option value="TikTok">TikTok</option>
                        <option value="YouTube">YouTube</option>
                        <option value="Facebook">Facebook</option>
                        <option value="X">X</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                        Objective
                      </label>
                      <select
                        value={campObjective}
                        onChange={(e) => setCampObjective(e.target.value as MediaCampaign['objective'])}
                        className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                      >
                        <option value="Brand Awareness">Brand Awareness</option>
                        <option value="Video Views">Video Views</option>
                        <option value="Link Clicks">Link Clicks</option>
                        <option value="Lead Generation">Lead Generation</option>
                        <option value="Post Engagement">Post Engagement</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                  Target Post / Video / Profile URL
                </label>
                <input
                  type="url"
                  required
                  maxLength={LIMITS.URL_MAX}
                  value={campUrl}
                  onChange={(e) => setCampUrl(e.target.value)}
                  placeholder="https://instagram.com/p/..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                    Target Region
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.REGION_MAX}
                    value={campRegion}
                    onChange={(e) => setCampRegion(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                  />
                </div>
                {!editingCampaign && (
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                      Budget (USD)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={campBudget}
                      onChange={(e) => setCampBudget(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono text-[#181A1F] dark:text-[#F4F1EA]"
                    />
                  </div>
                )}
              </div>

              <EngagementTargetSelector
                value={campEngagementTargets}
                onChange={setCampEngagementTargets}
                compact
              />

              {!editingCampaign && (
                <label className="flex items-center gap-2 text-xs text-[#3C4049] dark:text-[#D5DAE4]">
                  <input
                    type="checkbox"
                    checked={campLaunchNow}
                    onChange={(e) => setCampLaunchNow(e.target.checked)}
                    className="rounded border-[#D8D1C4] accent-[#1B315E] dark:accent-[#C69749]"
                  />
                  <span>Launch campaign immediately (uncheck to save as draft)</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCampaignModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCampaign}
                  className="px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                >
                  {submittingCampaign ? 'Saving...' : editingCampaign ? 'Save Changes' : campLaunchNow ? 'Launch Campaign' : 'Save Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Place Free Promotion Order Modal */}
      {orderModalService && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#2B364C] rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <PlatformMark platform={orderModalService.platform} size="lg" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    {orderModalService.name}
                  </h3>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    {orderModalService.platform} · {orderModalService.deliveryMethod}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setOrderModalService(null)}>
                <X className="w-5 h-5 text-[#7E828E]" />
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                  Content or Profile URL
                </label>
                <input
                  type="url"
                  required
                  maxLength={LIMITS.URL_MAX}
                  value={orderUrl}
                  onChange={(e) => setOrderUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                />
              </div>

              <EngagementTargetSelector
                value={orderEngagementTargets}
                onChange={handleOrderTargetsChange}
                compact
              />

              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                  Total Order Quantity (1 – {orderModalService.maxQuantity.toLocaleString()})
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  step={1}
                  value={orderQty}
                  onChange={(e) => {
                    const num = Math.floor(Number(e.target.value));
                    setOrderQty(Number.isFinite(num) ? Math.max(0, Math.min(10_000_000, num)) : 0);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono tabular-nums text-[#181A1F] dark:text-[#F4F1EA]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                  Targeting / Brief Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={LIMITS.NOTES_MAX}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Target audience age, city, or creative callout..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                />
              </div>

              <div className="p-3.5 rounded-lg bg-[#FAF8F4] dark:bg-[#171F2E] border border-[#E2DDD2] dark:border-[#2B364C] flex items-center justify-between text-xs tabular-nums">
                <div>
                  <p className="text-[#575B66] dark:text-[#A6AEBE]">Free Submission Fee</p>
                  <p className="text-base font-bold font-mono text-[#1B5E43] dark:text-[#5DC296]">
                    $0.00 FREE (No Checkout / Deposit)
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[#575B66] dark:text-[#A6AEBE]">Delivery Channel</p>
                  <p className="font-semibold text-[#8B6428] dark:text-[#C69749]">
                    {orderModalService.deliveryMethod}
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setOrderModalService(null)}
                  className="px-4 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="px-5 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-bold disabled:opacity-50"
                >
                  {submittingOrder ? 'SUBMITTING...' : 'SUBMIT FREE ORDER'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
