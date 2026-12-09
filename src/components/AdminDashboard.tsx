import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Check,
  CheckCircle2,
  Gift,
  HelpCircle,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Share2,
  ShoppingBag,
  Sun,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { formatUsd } from '../data/countries';
import { fetchSocialProviders, SocialProviderStatus } from '../services/apiClient';
import {
  adminCreditReferral,
  adminReplySupportTicket,
  adminSaveService,
  adminToggleSocialAccountStatus,
  adminUpdateCampaign,
  adminUpdateOrder,
  adminUpdatePlatformSettings,
  adminUpdateUserRoleOrStatus,
  DEFAULT_PLATFORM_SETTINGS,
  fetchAdminConsoleData,
  fetchPublicServices,
} from '../services/firestoreService';
import {
  AdminActivityLog,
  MarketingService,
  MediaCampaign,
  PromotionOrder,
  ReferralRecord,
  ServiceCategory,
  ServicePlatform,
  SocialAccount,
  SupportTicket,
  UserAccount,
} from '../types/mediaBooster';
import { CampaignPerformanceChart, PlatformBreakdownCard } from './AnalyticsCharts';
import { PlatformMark, StatusText } from './StatusText';

type AdminTab =
  | 'stats'
  | 'orders'
  | 'campaigns'
  | 'services'
  | 'integrations'
  | 'users'
  | 'referrals'
  | 'support'
  | 'settings';

const FULFILLMENT_PROVIDERS = [
  'Meta Marketing API',
  'TikTok For Business API',
  'Google Ads Video API',
  'X Ads API',
  'Authorized Partner Desk',
] as const;

function defaultProviderForPlatform(platform: ServicePlatform): string {
  switch (platform) {
    case 'Instagram':
    case 'Facebook':
      return 'Meta Marketing API';
    case 'TikTok':
      return 'TikTok For Business API';
    case 'YouTube':
      return 'Google Ads Video API';
    case 'X':
      return 'X Ads API';
    default:
      return 'Authorized Partner Desk';
  }
}

interface AdminDashboardProps {
  onSwitchToUser: () => void;
}

export function AdminDashboard({ onSwitchToUser }: AdminDashboardProps) {
  const { profile, privateInfo, settings, logout, refreshProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<AdminTab>('stats');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [orders, setOrders] = useState<PromotionOrder[]>([]);
  const [campaigns, setCampaigns] = useState<MediaCampaign[]>([]);
  const [services, setServices] = useState<MarketingService[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);
  const [socialAccounts, setSocialAccounts] = useState<SocialAccount[]>([]);
  const [socialProviders, setSocialProviders] = useState<SocialProviderStatus[]>([]);

  // Filters & Search
  const [userSearch, setUserSearch] = useState('');
  const [adminOrderStatusFilter, setAdminOrderStatusFilter] = useState<
    'all' | 'pending' | 'approved' | 'processing' | 'completed' | 'rejected'
  >('all');
  const [adminOrderSearch, setAdminOrderSearch] = useState('');
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);

  // Inline Edit Modals
  const [editingOrder, setEditingOrder] = useState<PromotionOrder | null>(null);
  const [orderStatusDraft, setOrderStatusDraft] = useState<PromotionOrder['status']>('processing');
  const [orderDeliveredDraft, setOrderDeliveredDraft] = useState(0);
  const [orderProviderDraft, setOrderProviderDraft] = useState('');
  const [orderAdminNoteDraft, setOrderAdminNoteDraft] = useState('');

  const [editingCampaign, setEditingCampaign] = useState<MediaCampaign | null>(null);
  const [campStatusDraft, setCampStatusDraft] = useState<MediaCampaign['status']>('active');
  const [campImprDraft, setCampImprDraft] = useState(0);
  const [campEngDraft, setCampEngDraft] = useState(0);
  const [campClicksDraft, setCampClicksDraft] = useState(0);
  const [campFollowersDraft, setCampFollowersDraft] = useState(0);
  const [campSpentDraft, setCampSpentDraft] = useState(0);

  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingService, setEditingService] = useState<MarketingService | null>(null);
  const [svcName, setSvcName] = useState('');
  const [svcPlatform, setSvcPlatform] = useState<ServicePlatform>('Instagram');
  const [svcCategory, setSvcCategory] = useState<ServiceCategory>('Content Promotion');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcPrice, setSvcPrice] = useState('4.50');
  const [svcMin, setSvcMin] = useState('1000');
  const [svcMax, setSvcMax] = useState('250000');
  const [svcTurnaround, setSvcTurnaround] = useState('12 – 48 hours');
  const [svcMethod, setSvcMethod] = useState('Meta Marketing API');
  const [svcActive, setSvcActive] = useState(true);

  const [replyTicket, setReplyTicket] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<SupportTicket['status']>('resolved');

  // Platform Settings Draft
  const [cfgName, setCfgName] = useState(settings?.platformName || DEFAULT_PLATFORM_SETTINGS.platformName);
  const [cfgRefReward, setCfgRefReward] = useState(String(settings?.referralRewardUsd ?? DEFAULT_PLATFORM_SETTINGS.referralRewardUsd));
  const [cfgMaint, setCfgMaint] = useState(settings?.maintenanceMode ?? false);
  const [cfgAnnounce, setCfgAnnounce] = useState(settings?.announcement || DEFAULT_PLATFORM_SETTINGS.announcement || '');

  useEffect(() => {
    if (settings) {
      setCfgName(settings.platformName);
      setCfgRefReward(String(settings.referralRewardUsd));
      setCfgMaint(settings.maintenanceMode);
      setCfgAnnounce(settings.announcement || '');
    }
  }, [settings]);

  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const notify = (type: 'success' | 'error', text: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback({ type, text });
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 5000);
  };

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [consoleData, svcs, providerData] = await Promise.all([
        fetchAdminConsoleData(),
        fetchPublicServices(),
        fetchSocialProviders().catch(() => ({ providers: [] })),
      ]);
      setUsers(consoleData.users);
      setOrders(consoleData.orders);
      setCampaigns(consoleData.campaigns);
      setTickets(consoleData.tickets);
      setReferrals(consoleData.referrals);
      setLogs(consoleData.logs);
      setSocialAccounts(consoleData.socialAccounts || []);
      setServices(svcs);
      setSocialProviders(providerData.providers || []);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const adminActor = useMemo(
    () => ({
      uid: profile?.uid || '',
      email: privateInfo?.email || 'admin@mediabooster.app',
    }),
    [profile?.uid, privateInfo?.email]
  );

  const openTicketsCount = useMemo(
    () => tickets.filter((t) => t.status !== 'resolved').length,
    [tickets]
  );

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const completedOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'completed').length,
    [orders]
  );

  const handleOpenOrderEdit = (ord: PromotionOrder) => {
    setEditingOrder(ord);
    setOrderStatusDraft(ord.status);
    setOrderDeliveredDraft(ord.deliveredCount);
    setOrderProviderDraft(ord.assignedProvider || defaultProviderForPlatform(ord.platform));
    setOrderAdminNoteDraft(ord.adminNote || '');
  };

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    if (!Number.isFinite(orderDeliveredDraft) || orderDeliveredDraft < 0) {
      notify('error', 'Delivered count must be 0 or greater.');
      return;
    }
    try {
      await adminUpdateOrder({
        admin: adminActor,
        order: editingOrder,
        status: orderStatusDraft,
        deliveredCount: Math.min(editingOrder.quantity, Math.floor(orderDeliveredDraft)),
        assignedProvider: orderProviderDraft,
        adminNote: orderAdminNoteDraft,
      });
      setEditingOrder(null);
      notify('success', 'Order status, provider assignment, and audit log updated.');
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update order.');
    }
  };

  const handleQuickOrderDecision = async (
    ord: PromotionOrder,
    decision: 'approved' | 'rejected'
  ) => {
    setProcessingOrderId(ord.id);
    try {
      const provider =
        decision === 'approved'
          ? ord.assignedProvider || defaultProviderForPlatform(ord.platform)
          : ord.assignedProvider;
      const note =
        decision === 'approved'
          ? ord.adminNote || 'Approved for authorized fulfillment'
          : 'Rejected during admin review';
      await adminUpdateOrder({
        admin: adminActor,
        order: ord,
        status: decision,
        deliveredCount: ord.deliveredCount,
        assignedProvider: provider,
        adminNote: note,
      });
      notify(
        'success',
        decision === 'approved'
          ? `Order approved and assigned to ${provider}.`
          : 'Order marked as rejected.'
      );
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update order.');
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleToggleSocialAccount = async (account: SocialAccount) => {
    const nextStatus = account.status === 'connected' ? 'disconnected' : 'connected';
    try {
      await adminToggleSocialAccountStatus({
        admin: adminActor,
        account,
        nextStatus,
      });
      notify('success', `${account.platform} (${account.accountHandle}) set to ${nextStatus}.`);
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update social account.');
    }
  };

  const handleOpenCampEdit = (camp: MediaCampaign) => {
    setEditingCampaign(camp);
    setCampStatusDraft(camp.status);
    setCampImprDraft(camp.impressions);
    setCampEngDraft(camp.engagements);
    setCampClicksDraft(camp.clicks);
    setCampFollowersDraft(camp.followersGained);
    setCampSpentDraft(camp.spent);
  };

  const handleSaveCampEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCampaign) return;
    const nums = [campImprDraft, campEngDraft, campClicksDraft, campFollowersDraft, campSpentDraft];
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      notify('error', 'Campaign metrics and spent amount must be valid non-negative numbers.');
      return;
    }
    try {
      await adminUpdateCampaign({
        admin: adminActor,
        campaign: editingCampaign,
        status: campStatusDraft,
        impressions: Math.floor(campImprDraft),
        engagements: Math.floor(campEngDraft),
        clicks: Math.floor(campClicksDraft),
        followersGained: Math.floor(campFollowersDraft),
        spent: campSpentDraft,
      });
      setEditingCampaign(null);
      notify('success', 'Campaign status & metrics updated.');
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update campaign.');
    }
  };

  const handleOpenServiceModal = (svc?: MarketingService) => {
    if (svc) {
      setEditingService(svc);
      setSvcName(svc.name);
      setSvcPlatform(svc.platform);
      setSvcCategory(svc.category);
      setSvcDesc(svc.description);
      setSvcPrice(String(svc.pricePerUnit));
      setSvcMin(String(svc.minQuantity));
      setSvcMax(String(svc.maxQuantity));
      setSvcTurnaround(svc.estimatedTurnaround);
      setSvcMethod(svc.deliveryMethod);
      setSvcActive(svc.active);
    } else {
      setEditingService(null);
      setSvcName('');
      setSvcPlatform('Instagram');
      setSvcCategory('Content Promotion');
      setSvcDesc('');
      setSvcPrice('4.50');
      setSvcMin('1000');
      setSvcMax('250000');
      setSvcTurnaround('12 – 48 hours');
      setSvcMethod('Meta Marketing API');
      setSvcActive(true);
    }
    setShowServiceModal(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(svcPrice);
    const minQty = Math.floor(Number(svcMin));
    const maxQty = Math.floor(Number(svcMax));
    if (svcName.trim().length < 2) {
      notify('error', 'Service name must be at least 2 characters.');
      return;
    }
    if (svcDesc.trim().length < 10) {
      notify('error', 'Service description must be at least 10 characters.');
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      notify('error', 'Price must be greater than $0.00.');
      return;
    }
    if (!Number.isFinite(minQty) || minQty < 1 || !Number.isFinite(maxQty) || maxQty < minQty) {
      notify('error', 'Max quantity must be greater than or equal to Min quantity (at least 1).');
      return;
    }
    if (svcTurnaround.trim().length < 2 || svcMethod.trim().length < 2) {
      notify('error', 'Turnaround and delivery method must be at least 2 characters.');
      return;
    }
    try {
      await adminSaveService({
        admin: adminActor,
        serviceId: editingService?.id,
        data: {
          name: svcName,
          platform: svcPlatform,
          category: svcCategory,
          description: svcDesc,
          pricePerUnit: price,
          minQuantity: minQty,
          maxQuantity: maxQty,
          estimatedTurnaround: svcTurnaround,
          deliveryMethod: svcMethod,
          active: svcActive,
        },
      });
      setShowServiceModal(false);
      notify('success', editingService ? 'Service updated.' : 'New service published.');
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save service.');
    }
  };

  const handleToggleUserStatus = async (u: UserAccount) => {
    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
    try {
      await adminUpdateUserRoleOrStatus({
        admin: adminActor,
        targetUser: u,
        role: u.role,
        status: nextStatus,
      });
      notify('success', `${u.displayName} is now ${nextStatus}.`);
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const handleToggleUserRole = async (u: UserAccount) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    try {
      await adminUpdateUserRoleOrStatus({
        admin: adminActor,
        targetUser: u,
        role: nextRole,
        status: u.status,
      });
      notify('success', `${u.displayName} role changed to ${nextRole}.`);
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleCreditReferral = async (r: ReferralRecord) => {
    try {
      await adminCreditReferral({ admin: adminActor, referral: r });
      notify('success', `Referral reward of ${formatUsd(r.rewardAmount)} credited.`);
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to credit referral.');
    }
  };

  const handleSaveTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTicket) return;
    if (replyText.trim().length < 2) {
      notify('error', 'Support reply must be at least 2 characters.');
      return;
    }
    try {
      await adminReplySupportTicket({
        admin: adminActor,
        ticket: replyTicket,
        status: replyStatus,
        adminReply: replyText,
      });
      setReplyTicket(null);
      notify('success', 'Support reply sent.');
      await loadAdminData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to send reply.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const reward = Number(cfgRefReward);
    if (cfgName.trim().length < 2) {
      notify('error', 'Platform name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(reward) || reward < 0) {
      notify('error', 'Referral reward must be $0.00 or greater.');
      return;
    }
    try {
      await adminUpdatePlatformSettings({
        admin: adminActor,
        settings: {
          platformName: cfgName,
          referralRewardUsd: reward,
          minDepositUsd: settings?.minDepositUsd ?? DEFAULT_PLATFORM_SETTINGS.minDepositUsd,
          minWithdrawalUsd: settings?.minWithdrawalUsd ?? DEFAULT_PLATFORM_SETTINGS.minWithdrawalUsd,
          maintenanceMode: cfgMaint,
          announcement: cfgAnnounce,
        },
      });
      await Promise.all([refreshProfile(), loadAdminData()]);
      notify('success', 'Platform settings updated and audited.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update platform settings.');
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'stats', label: 'Platform Stats', icon: LayoutDashboard },
    { id: 'orders', label: 'Free & Promo Orders', icon: ShoppingBag, badge: pendingOrdersCount },
    { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
    { id: 'services', label: 'Services & Pricing', icon: Layers },
    { id: 'integrations', label: 'Social Integrations', icon: Share2, badge: socialAccounts.filter((a) => a.status === 'connected').length },
    { id: 'users', label: 'Users & Roles', icon: Users },
    { id: 'referrals', label: 'Referrals', icon: Gift },
    { id: 'support', label: 'Support Desk', icon: HelpCircle, badge: openTicketsCount },
    { id: 'settings', label: 'Settings & Logs', icon: Settings },
  ];

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q) ||
      u.countryCode.toLowerCase().includes(q)
    );
  });

  const filteredAdminOrders = orders.filter((ord) => {
    if (adminOrderStatusFilter !== 'all' && ord.status !== adminOrderStatusFilter) return false;
    const q = adminOrderSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      ord.serviceName.toLowerCase().includes(q) ||
      ord.platform.toLowerCase().includes(q) ||
      ord.targetUrl.toLowerCase().includes(q) ||
      ord.userId.toLowerCase().includes(q) ||
      (ord.assignedProvider || '').toLowerCase().includes(q)
    );
  });

  if (!profile) return null;

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181A1F] dark:bg-[#0B0F17] dark:text-[#F4F1EA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E2DDD2] dark:border-[#242E42] bg-white dark:bg-[#101622]">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2DDD2] dark:border-[#242E42]">
          <span className="font-display text-lg font-bold tracking-tight text-[#181A1F] dark:text-[#F4F1EA] whitespace-nowrap">
            Media Booster
          </span>
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#8B6428] dark:text-[#C69749] font-semibold">
            Admin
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
                    : 'text-[#575B66] dark:text-[#A6AEBE] hover:bg-[#FAF8F4] dark:hover:bg-[#171F2E] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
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
                        : 'bg-[#F5EFE2] dark:bg-[#1E2738] text-[#8B6428] dark:text-[#C69749]'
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
          <button
            type="button"
            onClick={onSwitchToUser}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] hover:bg-[#EFECE4] dark:bg-[#171F2E] dark:hover:bg-[#1E283B] text-[#1B315E] dark:text-[#C69749] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            User Workspace
          </button>
          <div className="flex items-center gap-3 pt-1">
            <img
              src="/src/assets/images/avatar_admin_lead_1796726239954.jpg"
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-[#E2DDD2] dark:border-[#242E42] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#181A1F] dark:text-[#F4F1EA] truncate">
                {profile.displayName}
              </p>
              <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] truncate">
                Administrator
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="p-1.5 rounded-lg text-[#575B66] dark:text-[#A6AEBE] hover:text-rose-600 dark:hover:text-rose-400"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-72 bg-white dark:bg-[#101622] h-full flex flex-col border-r border-[#E2DDD2] dark:border-[#242E42] z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E2DDD2] dark:border-[#242E42]">
              <span className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                Admin Console
              </span>
              <button type="button" onClick={() => setMobileNavOpen(false)}>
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
                        : 'text-[#575B66] dark:text-[#A6AEBE]'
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
            <div className="p-4 border-t border-[#E2DDD2] dark:border-[#242E42]">
              <button
                type="button"
                onClick={onSwitchToUser}
                className="w-full py-2 rounded-lg bg-[#1B315E] dark:bg-[#C69749] text-white dark:text-[#0B0F17] text-xs font-semibold"
              >
                User Workspace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-[#E2DDD2] dark:border-[#242E42] bg-[#FAF8F4]/90 dark:bg-[#0B0F17]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-white dark:bg-[#121824]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#575B66] dark:text-[#A6AEBE] truncate">
              <span>Admin Console</span>
              <span aria-hidden="true"> / </span>
              <span className="font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                {navItems.find((i) => i.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              aria-label="Refresh admin data"
              className="p-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-white dark:bg-[#121824] text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#8B6428] dark:hover:border-[#C69749] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-white dark:bg-[#121824] text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#8B6428] dark:hover:border-[#C69749] transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#C69749]" />
              ) : (
                <Moon className="w-4 h-4 text-[#1B315E]" />
              )}
            </button>
          </div>
        </header>

        {feedback && (
          <div className="px-4 sm:px-6 pt-4">
            <div
              className={`rounded-lg px-4 py-2.5 text-xs font-medium border flex items-center justify-between ${
                feedback.type === 'success'
                  ? 'bg-[#EEF6F2] dark:bg-[#0E241C] border-[#B8DEC9] dark:border-[#1E4D3B] text-[#1B5E43] dark:text-[#7CD7AC]'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-7xl w-full mx-auto">
          {activeTab === 'stats' && (
            <>
              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Support Desk</p>
                  <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1 tabular-nums">
                    {openTicketsCount}
                  </p>
                  <p className="text-xs text-[#8B6428] dark:text-[#C69749] mt-1 tabular-nums">
                    open of {tickets.length} tickets
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Registered Users</p>
                  <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1 tabular-nums">
                    {users.length}
                  </p>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-1">
                    Across {new Set(users.map((u) => u.countryCode)).size} countries
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Free & Promo Orders</p>
                  <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1 tabular-nums">
                    {orders.length}
                  </p>
                  <p className="text-xs text-[#1B315E] dark:text-[#C69749] mt-1 tabular-nums">
                    {pendingOrdersCount} pending · {completedOrdersCount} completed
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Media Campaigns</p>
                  <p className="font-display text-2xl font-bold text-[#181A1F] dark:text-[#F4F1EA] mt-1 tabular-nums">
                    {campaigns.length}
                  </p>
                  <p className="text-xs text-[#1B5E43] dark:text-[#5DC296] mt-1 tabular-nums">
                    {campaigns.filter((c) => c.status === 'active').length} live ·{' '}
                    {socialAccounts.filter((a) => a.status === 'connected').length} social links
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
            </>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Pending Review</p>
                  <p className="font-display text-2xl font-bold text-[#8B6428] dark:text-[#C69749] mt-1 tabular-nums">
                    {pendingOrdersCount}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Approved / Processing</p>
                  <p className="font-display text-2xl font-bold text-[#1B315E] dark:text-[#8FB0E8] mt-1 tabular-nums">
                    {orders.filter((o) => o.status === 'approved' || o.status === 'processing').length}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Completed</p>
                  <p className="font-display text-2xl font-bold text-[#1B5E43] dark:text-[#5DC296] mt-1 tabular-nums">
                    {completedOrdersCount}
                  </p>
                </div>
                <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-4">
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">Rejected / Cancelled</p>
                  <p className="font-display text-2xl font-bold text-rose-700 dark:text-rose-400 mt-1 tabular-nums">
                    {orders.filter((o) => o.status === 'rejected' || o.status === 'cancelled').length}
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2DDD2] dark:border-[#242E42] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                      Free & Promotion Orders Queue ({filteredAdminOrders.length})
                    </h2>
                    <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                      Approve or reject incoming free requests, assign authorized fulfillment providers, and update delivery counts.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1 p-1 bg-[#FAF8F4] dark:bg-[#171F2E] rounded-lg border border-[#E2DDD2] dark:border-[#242E42]">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'pending', label: 'Pending' },
                          { id: 'approved', label: 'Approved' },
                          { id: 'processing', label: 'Processing' },
                          { id: 'completed', label: 'Completed' },
                          { id: 'rejected', label: 'Rejected' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setAdminOrderStatusFilter(tab.id)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            adminOrderStatusFilter === tab.id
                              ? 'bg-[#1B315E] text-white dark:bg-[#C69749] dark:text-[#0B0F17] font-semibold'
                              : 'text-[#575B66] dark:text-[#A6AEBE] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#575B66] dark:text-[#A6AEBE] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search URL, user, provider..."
                        value={adminOrderSearch}
                        onChange={(e) => setAdminOrderSearch(e.target.value)}
                        className="pl-8 pr-3 py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] focus:outline-none focus:border-[#1B315E] dark:focus:border-[#C69749]"
                      />
                    </div>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                      <tr>
                        <th className="px-5 py-3 font-medium">Platform & Request</th>
                        <th className="px-5 py-3 font-medium">Target URL</th>
                        <th className="px-5 py-3 font-medium text-right">Delivered</th>
                        <th className="px-5 py-3 font-medium text-right">Fee</th>
                        <th className="px-5 py-3 font-medium">Status & Provider</th>
                        <th className="px-5 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                      {filteredAdminOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#171F2E]/50">
                          <td className="px-5 py-3">
                            <div className="flex items-start gap-2.5">
                              <PlatformMark platform={ord.platform} size="md" />
                              <div>
                                <p className="font-medium text-[#181A1F] dark:text-[#F4F1EA]">
                                  {ord.serviceName}
                                </p>
                                <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] font-mono">
                                  {ord.platform} · {ord.userId.slice(0, 8)}
                                </p>
                                {((ord.targetLikes ?? 0) > 0 ||
                                  (ord.targetFollowers ?? 0) > 0 ||
                                  (ord.targetComments ?? 0) > 0 ||
                                  (ord.targetViews ?? 0) > 0 ||
                                  (ord.targetShares ?? 0) > 0) && (
                                  <p className="text-[10px] font-mono text-[#1B315E] dark:text-[#C69749] mt-0.5 tabular-nums">
                                    {(ord.targetLikes ?? 0).toLocaleString()}L ·{' '}
                                    {(ord.targetFollowers ?? 0).toLocaleString()}F ·{' '}
                                    {(ord.targetComments ?? 0).toLocaleString()}C ·{' '}
                                    {(ord.targetViews ?? 0).toLocaleString()}V ·{' '}
                                    {(ord.targetShares ?? 0).toLocaleString()}S
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3 max-w-[180px]">
                            <p className="truncate font-mono text-[#3C4049] dark:text-[#D5DAE4]">
                              {ord.targetUrl}
                            </p>
                            {ord.notes && (
                              <p className="text-[10px] text-[#575B66] dark:text-[#A6AEBE] truncate mt-0.5">
                                {ord.notes}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums">
                            {ord.deliveredCount.toLocaleString()} / {ord.quantity.toLocaleString()}
                          </td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-[#1B5E43] dark:text-[#5DC296]">
                            {ord.totalCost === 0 ? '$0.00 FREE' : formatUsd(ord.totalCost)}
                          </td>
                          <td className="px-5 py-3">
                            <StatusText status={ord.status} />
                            {ord.assignedProvider && (
                              <p className="text-[11px] text-[#1B315E] dark:text-[#C69749] mt-0.5">
                                {ord.assignedProvider}
                              </p>
                            )}
                            {ord.adminNote && (
                              <p className="text-[10px] text-[#575B66] dark:text-[#A6AEBE] truncate max-w-[150px] mt-0.5">
                                {ord.adminNote}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {ord.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={processingOrderId === ord.id}
                                    onClick={() => void handleQuickOrderDecision(ord, 'approved')}
                                    title="Approve & assign provider"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1B5E43] hover:bg-[#154A35] text-white font-medium disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={processingOrderId === ord.id}
                                    onClick={() => void handleQuickOrderDecision(ord, 'rejected')}
                                    title="Reject request"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-700 hover:bg-rose-800 text-white font-medium disabled:opacity-50"
                                  >
                                    <XCircle className="w-3 h-3" />
                                    Reject
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenOrderEdit(ord)}
                                className="px-2.5 py-1 rounded border border-[#D8D1C4] dark:border-[#2B364C] hover:border-[#1B315E] dark:hover:border-[#C69749] text-[#3C4049] dark:text-[#D5DAE4] font-medium transition-colors"
                              >
                                Manage
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredAdminOrders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-5 py-8 text-center text-[#575B66] dark:text-[#A6AEBE]">
                            No matching orders in this filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'campaigns' && (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2DDD2] dark:border-[#242E42]">
                <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                  Promotional Campaigns ({campaigns.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Campaign</th>
                      <th className="px-5 py-3 font-medium">Platform</th>
                      <th className="px-5 py-3 font-medium text-right">Budget / Spent</th>
                      <th className="px-5 py-3 font-medium text-right">Impressions</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                    {campaigns.map((camp) => (
                      <tr key={camp.id} className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#171F2E]/50">
                        <td className="px-5 py-3">
                          <p className="font-medium text-[#181A1F] dark:text-[#F4F1EA]">
                            {camp.title}
                          </p>
                          <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">
                            {camp.objective} · {camp.targetRegion}
                          </p>
                          {((camp.targetLikes ?? 0) > 0 ||
                            (camp.targetFollowers ?? 0) > 0 ||
                            (camp.targetComments ?? 0) > 0 ||
                            (camp.targetViews ?? 0) > 0 ||
                            (camp.targetShares ?? 0) > 0) && (
                            <p className="text-[10px] font-mono text-[#1B315E] dark:text-[#C69749] mt-0.5 tabular-nums">
                              Goals: {(camp.targetLikes ?? 0).toLocaleString()}L ·{' '}
                              {(camp.targetFollowers ?? 0).toLocaleString()}F ·{' '}
                              {(camp.targetComments ?? 0).toLocaleString()}C ·{' '}
                              {(camp.targetViews ?? 0).toLocaleString()}V ·{' '}
                              {(camp.targetShares ?? 0).toLocaleString()}S
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3">{camp.platform}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {formatUsd(camp.spent)} / {formatUsd(camp.budget)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {camp.impressions.toLocaleString()}
                        </td>
                        <td className="px-5 py-3">
                          <StatusText status={camp.status} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenCampEdit(camp)}
                            className="px-2.5 py-1 rounded border border-[#D8D1C4] dark:border-[#2B364C] hover:border-[#1B315E] dark:hover:border-[#C69749] font-medium transition-colors"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                    {campaigns.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-[#575B66] dark:text-[#A6AEBE]">
                          No user campaigns yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'services' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    Marketing Services & Pricing
                  </h2>
                  <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    Configure authorized promotion packages, API delivery methods, and unit rates.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenServiceModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add Service
                </button>
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <PlatformMark platform={svc.platform} />
                          <span className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                            {svc.platform}
                          </span>
                        </div>
                        <StatusText status={svc.active ? 'active' : 'paused'} />
                      </div>
                      <h3 className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                        {svc.name}
                      </h3>
                      <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] mt-1.5 leading-relaxed">
                        {svc.description}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-[#EFECE4] dark:border-[#242E42] flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-[#181A1F] dark:text-[#F4F1EA] tabular-nums">
                        {formatUsd(svc.pricePerUnit)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenServiceModal(svc)}
                        className="px-3 py-1 rounded border border-[#D8D1C4] dark:border-[#2B364C] hover:border-[#1B315E] dark:hover:border-[#C69749] font-medium transition-colors"
                      >
                        Edit Pricing
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'integrations' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                  Social Media OAuth Integrations
                </h2>
                <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                  Monitor official API credentials, callback URLs, and connected creator channels across Facebook, Instagram, TikTok, and YouTube.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {socialProviders.map((prov) => (
                  <div
                    key={prov.key}
                    className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <PlatformMark platform={prov.platform} size="lg" />
                        <span className="font-display text-sm font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                          {prov.platform}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-semibold ${
                          prov.configured
                            ? 'text-[#1B5E43] dark:text-[#5DC296]'
                            : 'text-[#8B6428] dark:text-[#C69749]'
                        }`}
                      >
                        {prov.configured ? 'OAuth Active' : 'Needs Keys'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] space-y-1">
                      <p className="truncate font-mono" title={prov.callbackUrl}>
                        Callback: {prov.callbackUrl}
                      </p>
                      <p className="truncate" title={prov.scopes}>
                        Scopes: {prov.scopes}
                      </p>
                      <p className="truncate font-mono text-[10px]">
                        Env: {prov.envVars.join(', ')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2DDD2] dark:border-[#242E42] flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    Connected Creator Channels ({socialAccounts.length})
                  </h3>
                  <span className="text-xs font-mono text-[#1B5E43] dark:text-[#5DC296]">
                    {socialAccounts.filter((a) => a.status === 'connected').length} active
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                      <tr>
                        <th className="px-5 py-3 font-medium">Platform & Handle</th>
                        <th className="px-5 py-3 font-medium">Connection Mode</th>
                        <th className="px-5 py-3 font-medium text-right">Followers</th>
                        <th className="px-5 py-3 font-medium">User UID</th>
                        <th className="px-5 py-3 font-medium">Status</th>
                        <th className="px-5 py-3 font-medium text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                      {socialAccounts.map((acc) => (
                        <tr key={acc.id} className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#171F2E]/50">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <PlatformMark platform={acc.platform} size="md" />
                              <div>
                                <p className="font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                                  {acc.displayName}
                                </p>
                                <p className="text-[11px] font-mono text-[#575B66] dark:text-[#A6AEBE]">
                                  {acc.platform} · {acc.accountHandle}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            {acc.connectionMode === 'official_oauth' ? 'Official OAuth' : 'Channel Link'}
                          </td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums">
                            {acc.followersCount.toLocaleString()}
                          </td>
                          <td className="px-5 py-3 font-mono text-[#575B66] dark:text-[#A6AEBE]">
                            {acc.userId.slice(0, 10)}
                          </td>
                          <td className="px-5 py-3">
                            <StatusText status={acc.status} />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleToggleSocialAccount(acc)}
                              className={`px-2.5 py-1 rounded text-white font-medium transition-colors ${
                                acc.status === 'connected'
                                  ? 'bg-rose-700 hover:bg-rose-800'
                                  : 'bg-[#1B5E43] hover:bg-[#154A35]'
                              }`}
                            >
                              {acc.status === 'connected' ? 'Disconnect' : 'Restore'}
                            </button>
                          </td>
                        </tr>
                      ))}
                      {socialAccounts.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-5 py-8 text-center text-[#575B66] dark:text-[#A6AEBE]">
                            No user social media channels connected yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2DDD2] dark:border-[#242E42] flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                  User Accounts & Permissions ({filteredUsers.length})
                </h2>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#575B66] dark:text-[#A6AEBE] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search user or country..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA] focus:outline-none focus:border-[#1B315E] dark:focus:border-[#C69749]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                    <tr>
                      <th className="px-5 py-3 font-medium">User</th>
                      <th className="px-5 py-3 font-medium">Country</th>
                      <th className="px-5 py-3 font-medium">Role</th>
                      <th className="px-5 py-3 font-medium text-right">Campaigns</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#171F2E]/50">
                        <td className="px-5 py-3">
                          <p className="font-medium text-[#181A1F] dark:text-[#F4F1EA]">
                            {u.displayName}
                          </p>
                          <p className="text-[11px] font-mono text-[#575B66] dark:text-[#A6AEBE]">
                            {u.uid.slice(0, 12)} · {u.referralCode}
                          </p>
                        </td>
                        <td className="px-5 py-3 font-mono">
                          {u.countryCode} ({u.currency})
                        </td>
                        <td className="px-5 py-3 capitalize font-medium">{u.role}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold">
                          {campaigns.filter((c) => c.userId === u.uid).length}
                        </td>
                        <td className="px-5 py-3">
                          <StatusText status={u.status} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          {u.uid !== profile.uid && (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleToggleUserRole(u)}
                                className="px-2.5 py-1 rounded border border-[#D8D1C4] dark:border-[#2B364C] hover:border-[#1B315E] dark:hover:border-[#C69749] transition-colors"
                              >
                                {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleUserStatus(u)}
                                className={`px-2.5 py-1 rounded text-white font-medium transition-colors ${
                                  u.status === 'active'
                                    ? 'bg-rose-700 hover:bg-rose-800'
                                    : 'bg-[#1B5E43] hover:bg-[#154A35]'
                                }`}
                              >
                                {u.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'referrals' && (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2DDD2] dark:border-[#242E42]">
                <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                  Referral Rewards Queue ({referrals.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F4] dark:bg-[#171F2E] text-[#575B66] dark:text-[#A6AEBE] border-b border-[#E2DDD2] dark:border-[#242E42]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Referrer UID</th>
                      <th className="px-5 py-3 font-medium">Invited Creator</th>
                      <th className="px-5 py-3 font-medium text-right">Reward</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                    {referrals.map((r) => (
                      <tr key={r.id} className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#171F2E]/50">
                        <td className="px-5 py-3 font-mono">{r.referrerId.slice(0, 12)}</td>
                        <td className="px-5 py-3">{r.referredDisplayName || r.referredUserId}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {formatUsd(r.rewardAmount)}
                        </td>
                        <td className="px-5 py-3">
                          <StatusText status={r.status} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          {r.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void handleCreditReferral(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1B5E43] hover:bg-[#154A35] text-white font-medium"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve Reward
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {referrals.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-[#575B66] dark:text-[#A6AEBE]">
                          No referral records yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'support' && (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2DDD2] dark:border-[#242E42]">
                <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                  Customer Support Tickets ({tickets.length})
                </h2>
              </div>
              <div className="divide-y divide-[#EFECE4] dark:divide-[#242E42]">
                {tickets.map((t) => (
                  <div key={t.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <h3 className="text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                          {t.subject}
                        </h3>
                        <StatusText status={t.status} />
                      </div>
                      <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
                        {t.category} · Priority: {t.priority} · User: {t.userId.slice(0, 10)}
                      </p>
                      <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] pt-1">
                        {t.message}
                      </p>
                      {t.adminReply && (
                        <p className="text-xs text-[#1B315E] dark:text-[#C69749] pt-1 font-medium">
                          Reply: {t.adminReply}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTicket(t);
                        setReplyText(t.adminReply || '');
                        setReplyStatus(t.status);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] hover:border-[#1B315E] dark:hover:border-[#C69749] text-xs font-medium shrink-0 transition-colors"
                    >
                      Reply / Resolve
                    </button>
                  </div>
                ))}
                {tickets.length === 0 && (
                  <div className="p-8 text-center text-xs text-[#575B66] dark:text-[#A6AEBE]">
                    No customer support tickets yet.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="grid lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-6">
                <h2 className="font-display text-lg font-bold text-[#181A1F] dark:text-[#F4F1EA] mb-4">
                  Platform Configuration
                </h2>
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                      Platform Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={cfgName}
                      onChange={(e) => setCfgName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                      Referral Reward ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      required
                      value={cfgRefReward}
                      onChange={(e) => setCfgRefReward(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono text-[#181A1F] dark:text-[#F4F1EA]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                      Global Announcement Banner
                    </label>
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={cfgAnnounce}
                      onChange={(e) => setCfgAnnounce(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs text-[#181A1F] dark:text-[#F4F1EA]"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#3C4049] dark:text-[#D5DAE4]">
                    <input
                      type="checkbox"
                      checked={cfgMaint}
                      onChange={(e) => setCfgMaint(e.target.checked)}
                    />
                    <span>Maintenance Mode (Pause new automated checkouts)</span>
                  </label>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-sm font-semibold transition-colors"
                  >
                    Save Platform Settings
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2DDD2] dark:border-[#242E42] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#8B6428] dark:text-[#C69749]" />
                  <h3 className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                    Immutable Admin Activity Logs
                  </h3>
                </div>
                <div className="divide-y divide-[#EFECE4] dark:divide-[#242E42] max-h-[460px] overflow-y-auto">
                  {logs.map((log) => (
                    <div key={log.id} className="px-5 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                          {log.action}
                        </span>
                        <span className="font-mono text-[11px] text-[#575B66] dark:text-[#A6AEBE]">
                          {log.targetType} · {log.targetId.slice(0, 10)}
                        </span>
                      </div>
                      <p className="text-[#3C4049] dark:text-[#D5DAE4] mt-0.5">{log.details}</p>
                      <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                        By {log.adminEmail}
                      </p>
                    </div>
                  ))}
                  {logs.length === 0 && (
                    <div className="p-8 text-center text-xs text-[#575B66] dark:text-[#A6AEBE]">
                      Admin audit entries appear here whenever administrative actions occur.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Edit Order Modal */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg max-w-md w-full p-6">
            <div className="flex items-center gap-2.5 mb-4">
              <PlatformMark platform={editingOrder.platform} size="md" />
              <div>
                <h3 className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA]">
                  Manage Order: {editingOrder.serviceName}
                </h3>
                <p className="text-[11px] font-mono text-[#575B66] dark:text-[#A6AEBE] truncate max-w-xs">
                  {editingOrder.targetUrl}
                </p>
              </div>
            </div>
            <form onSubmit={handleSaveOrderEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Order Status
                </label>
                <select
                  value={orderStatusDraft}
                  onChange={(e) => setOrderStatusDraft(e.target.value as PromotionOrder['status'])}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm"
                >
                  <option value="pending">Pending Review</option>
                  <option value="approved">Approved</option>
                  <option value="processing">Processing</option>
                  <option value="completed">Completed</option>
                  <option value="rejected">Rejected</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Assign Fulfillment Provider
                </label>
                <select
                  value={
                    FULFILLMENT_PROVIDERS.includes(
                      orderProviderDraft as (typeof FULFILLMENT_PROVIDERS)[number]
                    )
                      ? orderProviderDraft
                      : '__custom__'
                  }
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      setOrderProviderDraft(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm mb-2"
                >
                  {FULFILLMENT_PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value="__custom__">Custom Partner Desk...</option>
                </select>
                <input
                  type="text"
                  maxLength={120}
                  value={orderProviderDraft}
                  onChange={(e) => setOrderProviderDraft(e.target.value)}
                  placeholder="Enter fulfillment provider or desk"
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4]">
                    Delivered Count (Max {editingOrder.quantity.toLocaleString()})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderDeliveredDraft(editingOrder.quantity);
                      setOrderStatusDraft('completed');
                    }}
                    className="text-[11px] font-semibold text-[#1B315E] dark:text-[#C69749] hover:underline"
                  >
                    Mark 100% Complete
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  max={editingOrder.quantity}
                  value={orderDeliveredDraft}
                  onChange={(e) => setOrderDeliveredDraft(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Admin Fulfillment Note (Visible to User)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={orderAdminNoteDraft}
                  onChange={(e) => setOrderAdminNoteDraft(e.target.value)}
                  placeholder="Optional update on approval, campaign scheduling, or rejection reason..."
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="px-4 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                >
                  Save Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Campaign Modal */}
      {editingCampaign && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg max-w-md w-full p-6">
            <h3 className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA] mb-4">
              Manage Campaign: {editingCampaign.title}
            </h3>
            <form onSubmit={handleSaveCampEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Status
                </label>
                <select
                  value={campStatusDraft}
                  onChange={(e) => setCampStatusDraft(e.target.value as MediaCampaign['status'])}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Impressions
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={campImprDraft}
                    onChange={(e) => setCampImprDraft(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Engagements
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={campEngDraft}
                    onChange={(e) => setCampEngDraft(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Link Clicks
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={campClicksDraft}
                    onChange={(e) => setCampClicksDraft(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Followers Gained
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={campFollowersDraft}
                    onChange={(e) => setCampFollowersDraft(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Spent USD (Budget {formatUsd(editingCampaign.budget)})
                </label>
                <input
                  type="number"
                  min={0}
                  max={editingCampaign.budget}
                  step="0.01"
                  value={campSpentDraft}
                  onChange={(e) => setCampSpentDraft(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCampaign(null)}
                  className="px-4 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                >
                  Save Metrics
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Service Modal */}
      {showServiceModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg max-w-lg w-full p-6">
            <h3 className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA] mb-4">
              {editingService ? 'Edit Marketing Service' : 'Add Marketing Service'}
            </h3>
            <form onSubmit={handleSaveService} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Service Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={svcName}
                  onChange={(e) => setSvcName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Platform
                  </label>
                  <select
                    value={svcPlatform}
                    onChange={(e) => setSvcPlatform(e.target.value as ServicePlatform)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm"
                  >
                    <option value="Instagram">Instagram</option>
                    <option value="Facebook">Facebook</option>
                    <option value="TikTok">TikTok</option>
                    <option value="YouTube">YouTube</option>
                    <option value="X">X</option>
                    <option value="Multi-Platform">Multi-Platform</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Category
                  </label>
                  <select
                    value={svcCategory}
                    onChange={(e) => setSvcCategory(e.target.value as ServiceCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm"
                  >
                    <option value="Ad Campaigns">Ad Campaigns</option>
                    <option value="Content Promotion">Content Promotion</option>
                    <option value="Brand Strategy">Brand Strategy</option>
                    <option value="Audience Insights">Audience Insights</option>
                    <option value="Creative Marketing">Creative Marketing</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Description (min 10 chars)
                </label>
                <textarea
                  rows={2}
                  required
                  minLength={10}
                  maxLength={400}
                  value={svcDesc}
                  onChange={(e) => setSvcDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Price (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    value={svcPrice}
                    onChange={(e) => setSvcPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Min Qty
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={svcMin}
                    onChange={(e) => setSvcMin(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Max Qty
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={svcMax}
                    onChange={(e) => setSvcMax(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    Turnaround
                  </label>
                  <input
                    type="text"
                    required
                    value={svcTurnaround}
                    onChange={(e) => setSvcTurnaround(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                    API / Delivery Method
                  </label>
                  <input
                    type="text"
                    required
                    value={svcMethod}
                    onChange={(e) => setSvcMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#3C4049] dark:text-[#D5DAE4]">
                <input
                  type="checkbox"
                  checked={svcActive}
                  onChange={(e) => setSvcActive(e.target.checked)}
                />
                <span>Active in user catalog</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowServiceModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                >
                  Save Service
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Support Reply Modal */}
      {replyTicket && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg max-w-md w-full p-6">
            <h3 className="font-display text-base font-bold text-[#181A1F] dark:text-[#F4F1EA] mb-2">
              {replyTicket.subject}
            </h3>
            <p className="text-xs text-[#3C4049] dark:text-[#D5DAE4] mb-4">
              {replyTicket.message}
            </p>
            <form onSubmit={handleSaveTicketReply} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Status
                </label>
                <select
                  value={replyStatus}
                  onChange={(e) => setReplyStatus(e.target.value as SupportTicket['status'])}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm"
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1">
                  Admin Response
                </label>
                <textarea
                  rows={3}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplyTicket(null)}
                  className="px-4 py-2 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                >
                  Send Reply
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
