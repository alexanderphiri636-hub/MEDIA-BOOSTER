import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
  deleteDoc,
  Timestamp,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { prepareFreeOrder } from './apiClient';
import {
  AdminActivityLog,
  EngagementTargets,
  MarketingService,
  MediaCampaign,
  PaymentMethod,
  PhotoOutputFormat,
  PhotoProject,
  PhotoResolutionTier,
  PlatformSettings,
  PromotionOrder,
  ReferralRecord,
  ScheduledPost,
  ServiceCategory,
  ServicePlatform,
  SocialAccount,
  SocialBoosterPlatform,
  SocialPlatform,
  SupportTicket,
  UserAccount,
  UserNotification,
  UserPrivateInfo,
  WalletTransaction,
} from '../types/mediaBooster';
import { getCountryConfig } from '../data/countries';
import {
  generateReferenceCode,
  LIMITS,
  maskAccountInput,
  roundMoney,
  sanitizeText,
} from '../utils/validation';

export const DEFAULT_SERVICES_CATALOG: Omit<MarketingService, 'id' | 'createdAt' | 'updatedAt'>[] = [
  {
    name: 'Instagram Reels & Post Ad Reach',
    platform: 'Instagram',
    category: 'Content Promotion',
    description:
      'Authorized Meta Ads placement targeting interest-matched audiences to boost verified post impressions, profile visits, and saves.',
    pricePerUnit: 4.5,
    minQuantity: 1000,
    maxQuantity: 250000,
    estimatedTurnaround: '12 – 48 hours',
    deliveryMethod: 'Meta Marketing API',
    active: true,
  },
  {
    name: 'TikTok Spark Ads Creator Boost',
    platform: 'TikTok',
    category: 'Ad Campaigns',
    description:
      'Promote native TikTok videos through authorized Spark Ads placements with regional audience targeting and view-through tracking.',
    pricePerUnit: 3.8,
    minQuantity: 1000,
    maxQuantity: 500000,
    estimatedTurnaround: '6 – 24 hours',
    deliveryMethod: 'TikTok For Business API',
    active: true,
  },
  {
    name: 'YouTube In-Feed Discovery Promotion',
    platform: 'YouTube',
    category: 'Content Promotion',
    description:
      'Google Ads video discovery campaign driving real viewers searching relevant topics directly to your YouTube videos and channel.',
    pricePerUnit: 6.2,
    minQuantity: 1000,
    maxQuantity: 200000,
    estimatedTurnaround: '24 – 72 hours',
    deliveryMethod: 'Google Ads Video API',
    active: true,
  },
  {
    name: 'Facebook Page & Lead Generation Ads',
    platform: 'Facebook',
    category: 'Ad Campaigns',
    description:
      'Targeted Meta feed and story placements optimized for page engagement, local brand awareness, and qualified customer inquiries.',
    pricePerUnit: 4.0,
    minQuantity: 1000,
    maxQuantity: 300000,
    estimatedTurnaround: '12 – 48 hours',
    deliveryMethod: 'Meta Marketing API',
    active: true,
  },
  {
    name: 'X (Twitter) Promoted Thread Amplification',
    platform: 'X',
    category: 'Content Promotion',
    description:
      'Amplify announcements, product launches, and founder threads across curated interest timelines via X Ads Manager.',
    pricePerUnit: 5.1,
    minQuantity: 1000,
    maxQuantity: 150000,
    estimatedTurnaround: '12 – 36 hours',
    deliveryMethod: 'X Ads API',
    active: true,
  },
  {
    name: 'Full-Funnel Brand Strategy & Creative Audit',
    platform: 'Multi-Platform',
    category: 'Brand Strategy',
    description:
      'Dedicated digital marketing audit covering content hooks, audience positioning, media mix, and 30-day growth calendar.',
    pricePerUnit: 45.0,
    minQuantity: 1,
    maxQuantity: 10,
    estimatedTurnaround: '3 – 5 business days',
    deliveryMethod: 'Managed Strategy Desk',
    active: true,
  },
];

export const DEFAULT_PLATFORM_SETTINGS: Omit<PlatformSettings, 'updatedAt'> = {
  platformName: 'Media Booster',
  referralRewardUsd: 5.0,
  minDepositUsd: 5.0,
  minWithdrawalUsd: 10.0,
  maintenanceMode: false,
  announcement: 'Authorized API ad delivery active across Zambia, Kenya, Nigeria, Ghana, Uganda, Tanzania, and South Africa.',
};

function makeReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
  return `MB${clean || 'GROW01'}`;
}

export async function ensureUserProvisioned(
  firebaseUser: User,
  countryCode = 'ZM',
  referralCodeInput?: string
): Promise<{ profile: UserAccount; privateInfo: UserPrivateInfo }> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'info');

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const profile = existingSnap.data() as UserAccount;
      let privateInfo: UserPrivateInfo;
      try {
        const privSnap = await getDoc(privateRef);
        if (privSnap.exists()) {
          privateInfo = privSnap.data() as UserPrivateInfo;
        } else {
          const safeEmail =
            firebaseUser.email && firebaseUser.email.trim().length >= 3
              ? firebaseUser.email.trim().slice(0, 160)
              : `${firebaseUser.uid.slice(0, 12)}@users.mediabooster.app`;
          privateInfo = {
            userId: firebaseUser.uid,
            email: safeEmail,
            kycVerified: firebaseUser.emailVerified,
            updatedAt: Timestamp.now(),
          };
          await setDoc(privateRef, {
            ...privateInfo,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        return handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}/private/info`);
      }
      return { profile, privateInfo };
    }

    const countryCfg = getCountryConfig(countryCode);
    const normalizedEmail = (firebaseUser.email || '').trim().toLowerCase();
    const isBootstrapAdmin =
      normalizedEmail === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified;
    const rawName = sanitizeText(
      firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Creator',
      LIMITS.DISPLAY_NAME_MAX
    );
    const displayName = rawName.length >= 1 ? rawName : 'Creator';
    const safeEmail =
      firebaseUser.email && firebaseUser.email.trim().length >= 3
        ? firebaseUser.email.trim().slice(0, 160)
        : `${firebaseUser.uid.slice(0, 12)}@users.mediabooster.app`;
    const myCode = makeReferralCode(firebaseUser.uid);
    const batch = writeBatch(db);

    const cleanedReferralCode = referralCodeInput
      ? sanitizeText(referralCodeInput.toUpperCase(), 24).replace(/[^A-Z0-9_-]/g, '')
      : '';
    const hasValidReferralFormat = /^[A-Z0-9_-]{4,24}$/.test(cleanedReferralCode);

    const newProfilePayload = {
      uid: firebaseUser.uid,
      displayName,
      avatarUrl: firebaseUser.photoURL ? firebaseUser.photoURL.slice(0, 512) : '/src/assets/images/avatar_user_default_1796726238642.jpg',
      countryCode: countryCfg.code,
      currency: countryCfg.currency,
      role: isBootstrapAdmin ? 'admin' : 'user',
      status: 'active',
      referralCode: myCode,
      walletBalance: 0,
      totalDeposited: 0,
      totalSpent: 0,
      referralEarnings: 0,
      referralCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...(hasValidReferralFormat ? { referredBy: cleanedReferralCode } : {}),
    };

    const newPrivatePayload = {
      userId: firebaseUser.uid,
      email: safeEmail,
      phone: '',
      maskedPayoutAccount: '',
      kycVerified: firebaseUser.emailVerified,
      updatedAt: serverTimestamp(),
    };

    batch.set(userRef, newProfilePayload);
    batch.set(privateRef, newPrivatePayload);

    batch.set(doc(db, 'referralCodes', myCode), {
      code: myCode,
      ownerId: firebaseUser.uid,
      displayName,
      createdAt: serverTimestamp(),
    });

    const welcomeNotifRef = doc(collection(db, 'notifications'));
    batch.set(welcomeNotifRef, {
      userId: firebaseUser.uid,
      title: 'Welcome to Media Booster',
      message: 'Your workspace is ready. Enhance photos with AI Photo Booster, connect social accounts, and launch authorized campaigns.',
      category: 'system',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (hasValidReferralFormat && cleanedReferralCode !== myCode) {
      try {
        const lookupSnap = await getDoc(doc(db, 'referralCodes', cleanedReferralCode));
        if (lookupSnap.exists()) {
          const referrerData = lookupSnap.data() as { ownerId: string; code: string };
          if (referrerData.ownerId && referrerData.ownerId !== firebaseUser.uid) {
            const refDoc = doc(collection(db, 'referrals'));
            batch.set(refDoc, {
              referrerId: referrerData.ownerId,
              referredUserId: firebaseUser.uid,
              referredDisplayName: displayName,
              referralCode: cleanedReferralCode,
              rewardAmount: DEFAULT_PLATFORM_SETTINGS.referralRewardUsd,
              status: 'pending',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch {
        // Ignore invalid or inaccessible referral lookup so sign-in succeeds
      }
    }

    await batch.commit();

    const createdSnap = await getDoc(userRef);
    const createdPriv = await getDoc(privateRef);
    return {
      profile: createdSnap.data() as UserAccount,
      privateInfo: createdPriv.data() as UserPrivateInfo,
    };
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }
}

export async function ensureAdminCatalogSeeded(): Promise<void> {
  try {
    const servicesSnap = await getDocs(query(collection(db, 'services'), limit(1)));
    const settingsSnap = await getDoc(doc(db, 'platformSettings', 'config'));
    if (!servicesSnap.empty && settingsSnap.exists()) return;

    const batch = writeBatch(db);
    if (servicesSnap.empty) {
      for (const svc of DEFAULT_SERVICES_CATALOG) {
        const ref = doc(collection(db, 'services'));
        batch.set(ref, {
          ...svc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (!settingsSnap.exists()) {
      batch.set(doc(db, 'platformSettings', 'config'), {
        ...DEFAULT_PLATFORM_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'services');
  }
}

export async function fetchPublicServices(): Promise<MarketingService[]> {
  try {
    const snap = await getDocs(query(collection(db, 'services'), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarketingService, 'id'>) }));
  } catch (error) {
    return handleFirestoreError(error, OperationType.LIST, 'services');
  }
}

export async function fetchPlatformSettings(): Promise<PlatformSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'config'));
    if (!snap.exists()) return null;
    return snap.data() as PlatformSettings;
  } catch (error) {
    return handleFirestoreError(error, OperationType.GET, 'platformSettings/config');
  }
}

export async function fetchUserWorkspaceData(uid: string) {
  const byCreatedDesc = <T extends { createdAt?: Timestamp }>(items: T[]): T[] =>
    [...items].sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));

  try {
    const [
      campaignsSnap,
      ordersSnap,
      txSnap,
      notifSnap,
      referralsSnap,
      ticketsSnap,
      photoProjectsSnap,
      socialAccountsSnap,
      scheduledPostsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'campaigns'), where('userId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'orders'), where('userId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'transactions'), where('userId', '==', uid), limit(60))),
      getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), limit(40))),
      getDocs(query(collection(db, 'referrals'), where('referrerId', '==', uid), limit(40))),
      getDocs(query(collection(db, 'supportTickets'), where('userId', '==', uid), limit(30))),
      getDocs(query(collection(db, 'photoProjects'), where('userId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'socialAccounts'), where('userId', '==', uid), limit(25))),
      getDocs(query(collection(db, 'scheduledPosts'), where('userId', '==', uid), limit(50))),
    ]);

    return {
      campaigns: byCreatedDesc(campaignsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaCampaign, 'id'>) }))),
      orders: byCreatedDesc(ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromotionOrder, 'id'>) }))),
      transactions: byCreatedDesc(txSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) }))),
      notifications: byCreatedDesc(notifSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserNotification, 'id'>) }))),
      referrals: byCreatedDesc(referralsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) }))),
      tickets: byCreatedDesc(ticketsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))),
      photoProjects: byCreatedDesc(photoProjectsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoProject, 'id'>) }))),
      socialAccounts: byCreatedDesc(socialAccountsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SocialAccount, 'id'>) }))),
      scheduledPosts: byCreatedDesc(scheduledPostsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduledPost, 'id'>) }))),
    };
  } catch (error) {
    return handleFirestoreError(error, OperationType.LIST, `workspace/${uid}`);
  }
}

export async function createDepositRequest(params: {
  user: UserAccount;
  amountUsd: number;
  paymentMethod: PaymentMethod;
  accountIdentifier: string;
}) {
  const { user, amountUsd, paymentMethod, accountIdentifier } = params;
  const cleanUsd = roundMoney(amountUsd);
  const cfg = getCountryConfig(user.countryCode);
  const localAmount = roundMoney(cleanUsd * cfg.exchangeRateToUsd);
  const referenceCode = generateReferenceCode('DEP');
  const maskedAccount = maskAccountInput(accountIdentifier);

  try {
    const batch = writeBatch(db);
    const txRef = doc(collection(db, 'transactions'));
    batch.set(txRef, {
      userId: user.uid,
      type: 'deposit',
      amount: cleanUsd,
      currency: 'USD',
      localAmount,
      localCurrency: cfg.currency,
      countryCode: cfg.code,
      paymentMethod,
      maskedAccount,
      referenceCode,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: user.uid,
      title: 'Deposit Request Submitted',
      message: `${paymentMethod} deposit of $${cleanUsd.toFixed(2)} (${cfg.currency} ${localAmount}) with ref ${referenceCode} is pending verification.`,
      category: 'payment',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return referenceCode;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, 'transactions');
  }
}

export async function createWithdrawalRequest(params: {
  user: UserAccount;
  amountUsd: number;
  paymentMethod: PaymentMethod;
  accountIdentifier: string;
}) {
  const { user, amountUsd, paymentMethod, accountIdentifier } = params;
  const cleanUsd = roundMoney(amountUsd);
  if (cleanUsd > user.walletBalance) {
    throw new Error('Requested withdrawal exceeds available wallet balance.');
  }
  const cfg = getCountryConfig(user.countryCode);
  const localAmount = roundMoney(cleanUsd * cfg.exchangeRateToUsd);
  const referenceCode = generateReferenceCode('WDR');
  const maskedAccount = maskAccountInput(accountIdentifier);

  try {
    const batch = writeBatch(db);
    const txRef = doc(collection(db, 'transactions'));
    batch.set(txRef, {
      userId: user.uid,
      type: 'withdrawal',
      amount: cleanUsd,
      currency: 'USD',
      localAmount,
      localCurrency: cfg.currency,
      countryCode: cfg.code,
      paymentMethod,
      maskedAccount,
      referenceCode,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: user.uid,
      title: 'Withdrawal Request Queued',
      message: `Withdrawal of $${cleanUsd.toFixed(2)} to ${paymentMethod} (${maskedAccount}) is awaiting approval.`,
      category: 'payment',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return referenceCode;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, 'transactions');
  }
}

function clampEngagementCount(value?: number): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(10_000_000, Math.floor(num));
}

export async function placePromotionOrder(params: {
  user: UserAccount;
  service?: MarketingService;
  platform?: ServicePlatform;
  targetUrl: string;
  quantity: number;
  notes?: string;
  engagementTargets?: EngagementTargets;
  existingOrders?: PromotionOrder[];
}) {
  const { user, service, platform, targetUrl, quantity, notes, engagementTargets, existingOrders } =
    params;

  const resolvedPlatform: ServicePlatform = service?.platform || platform || 'Instagram';
  const resolvedServiceId =
    service && !service.id.startsWith('catalog-') ? service.id : 'free_direct_request';
  const resolvedServiceName =
    service?.name || `${resolvedPlatform} Free Engagement Request`;

  const targetsPayload: EngagementTargets = {
    likes: clampEngagementCount(engagementTargets?.likes),
    followers: clampEngagementCount(engagementTargets?.followers),
    comments: clampEngagementCount(engagementTargets?.comments),
    views: clampEngagementCount(engagementTargets?.views),
    shares: clampEngagementCount(engagementTargets?.shares),
  };

  const targetsSum =
    targetsPayload.likes +
    targetsPayload.followers +
    targetsPayload.comments +
    targetsPayload.views +
    targetsPayload.shares;
  const effectiveQty = Math.max(clampEngagementCount(quantity), targetsSum);
  const normalizedInputUrl = targetUrl.trim().replace(/\/+$/, '').toLowerCase();

  // Check persistent active orders before reserving server-side dedupe key
  const activeStatuses = new Set(['pending', 'approved', 'processing']);
  const preCheckDuplicate = (existingOrders || []).some(
    (ord) =>
      activeStatuses.has(ord.status) &&
      ord.platform === resolvedPlatform &&
      ord.targetUrl.trim().replace(/\/+$/, '').toLowerCase() === normalizedInputUrl &&
      ord.quantity === effectiveQty &&
      (ord.targetLikes ?? 0) === targetsPayload.likes &&
      (ord.targetFollowers ?? 0) === targetsPayload.followers &&
      (ord.targetComments ?? 0) === targetsPayload.comments &&
      (ord.targetViews ?? 0) === targetsPayload.views &&
      (ord.targetShares ?? 0) === targetsPayload.shares
  );

  if (preCheckDuplicate) {
    throw new Error(
      'Duplicate order detected: an active or pending free request with these exact targets already exists for this URL.'
    );
  }

  // Server-side validation, sanitization, canonical $0.00 pricing & duplicate check
  const prepared = await prepareFreeOrder({
    platform: resolvedPlatform,
    targetUrl,
    quantity,
    serviceId: resolvedServiceId,
    serviceName: resolvedServiceName,
    notes,
    engagementTargets: targetsPayload,
  });

  // Persistent Firestore duplicate prevention across active/pending/approved/processing orders
  const duplicateInDb = (existingOrders || []).some(
    (ord) =>
      activeStatuses.has(ord.status) &&
      (ord.dedupeKey === prepared.dedupeKey ||
        (ord.platform === prepared.normalizedOrder.platform &&
          ord.targetUrl.trim().replace(/\/+$/, '').toLowerCase() ===
            prepared.normalizedOrder.targetUrl.trim().replace(/\/+$/, '').toLowerCase() &&
          ord.quantity === prepared.normalizedOrder.quantity &&
          (ord.targetLikes ?? 0) === prepared.normalizedOrder.engagementTargets.likes &&
          (ord.targetFollowers ?? 0) === prepared.normalizedOrder.engagementTargets.followers &&
          (ord.targetComments ?? 0) === prepared.normalizedOrder.engagementTargets.comments &&
          (ord.targetViews ?? 0) === prepared.normalizedOrder.engagementTargets.views &&
          (ord.targetShares ?? 0) === prepared.normalizedOrder.engagementTargets.shares))
  );

  if (duplicateInDb) {
    throw new Error(
      'Duplicate order detected: an active or pending free request with these exact targets already exists for this URL.'
    );
  }

  try {
    const batch = writeBatch(db);
    const orderRef = doc(collection(db, 'orders'));
    batch.set(orderRef, {
      userId: user.uid,
      serviceId: prepared.normalizedOrder.serviceId,
      serviceName: sanitizeText(prepared.normalizedOrder.serviceName, LIMITS.SERVICE_NAME_MAX),
      platform: prepared.normalizedOrder.platform,
      targetUrl: sanitizeText(prepared.normalizedOrder.targetUrl, LIMITS.URL_MAX),
      quantity: prepared.normalizedOrder.quantity,
      totalCost: 0,
      isFreeOrder: true,
      deliveredCount: 0,
      targetLikes: prepared.normalizedOrder.engagementTargets.likes,
      targetFollowers: prepared.normalizedOrder.engagementTargets.followers,
      targetComments: prepared.normalizedOrder.engagementTargets.comments,
      targetViews: prepared.normalizedOrder.engagementTargets.views,
      targetShares: prepared.normalizedOrder.engagementTargets.shares,
      status: 'pending',
      dedupeKey: prepared.dedupeKey,
      ...(prepared.normalizedOrder.notes
        ? { notes: sanitizeText(prepared.normalizedOrder.notes, LIMITS.NOTES_MAX) }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: user.uid,
      title: 'Free Order Submitted',
      message: `${prepared.normalizedOrder.serviceName} (${prepared.normalizedOrder.quantity.toLocaleString()} targeted actions) is pending admin review.`,
      category: 'order',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return orderRef.id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

export async function cancelPendingOrder(orderId: string) {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function createMediaCampaign(params: {
  user: UserAccount;
  title: string;
  platform: SocialPlatform;
  objective: MediaCampaign['objective'];
  targetUrl: string;
  targetRegion: string;
  budget: number;
  launchNow: boolean;
  engagementTargets?: EngagementTargets;
}) {
  const {
    user,
    title,
    platform,
    objective,
    targetUrl,
    targetRegion,
    budget,
    launchNow,
    engagementTargets,
  } = params;
  const cleanBudget = roundMoney(budget);

  try {
    const batch = writeBatch(db);
    const campRef = doc(collection(db, 'campaigns'));
    batch.set(campRef, {
      userId: user.uid,
      title: sanitizeText(title, LIMITS.CAMPAIGN_TITLE_MAX),
      platform,
      objective,
      targetUrl: sanitizeText(targetUrl, LIMITS.URL_MAX),
      targetRegion: sanitizeText(targetRegion, LIMITS.REGION_MAX),
      budget: cleanBudget,
      spent: 0,
      impressions: 0,
      engagements: 0,
      clicks: 0,
      followersGained: 0,
      ...(engagementTargets
        ? {
            targetLikes: clampEngagementCount(engagementTargets.likes),
            targetFollowers: clampEngagementCount(engagementTargets.followers),
            targetComments: clampEngagementCount(engagementTargets.comments),
            targetViews: clampEngagementCount(engagementTargets.views),
            targetShares: clampEngagementCount(engagementTargets.shares),
          }
        : {}),
      status: launchNow ? 'active' : 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: user.uid,
      title: launchNow ? 'Campaign Launched' : 'Campaign Saved as Draft',
      message: `${sanitizeText(title, LIMITS.CAMPAIGN_TITLE_MAX)} on ${platform} (${objective}) is ${launchNow ? 'now active' : 'saved in drafts'}.`,
      category: 'campaign',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return campRef.id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, 'campaigns');
  }
}

export async function updateCampaignByUser(
  campaignId: string,
  updates: {
    title: string;
    targetUrl: string;
    targetRegion: string;
    status: 'draft' | 'active' | 'paused';
    engagementTargets?: EngagementTargets;
  }
) {
  try {
    await updateDoc(doc(db, 'campaigns', campaignId), {
      title: sanitizeText(updates.title, LIMITS.CAMPAIGN_TITLE_MAX),
      targetUrl: sanitizeText(updates.targetUrl, LIMITS.URL_MAX),
      targetRegion: sanitizeText(updates.targetRegion, LIMITS.REGION_MAX),
      ...(updates.engagementTargets
        ? {
            targetLikes: clampEngagementCount(updates.engagementTargets.likes),
            targetFollowers: clampEngagementCount(updates.engagementTargets.followers),
            targetComments: clampEngagementCount(updates.engagementTargets.comments),
            targetViews: clampEngagementCount(updates.engagementTargets.views),
            targetShares: clampEngagementCount(updates.engagementTargets.shares),
          }
        : {}),
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `campaigns/${campaignId}`);
  }
}

export async function markNotificationRead(notifId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(notifications: UserNotification[]) {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of unread.slice(0, 40)) {
      batch.update(doc(db, 'notifications', item.id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotification(notifId: string) {
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notifId}`);
  }
}

export async function submitSupportTicket(params: {
  userId: string;
  subject: string;
  category: SupportTicket['category'];
  priority: SupportTicket['priority'];
  message: string;
}) {
  try {
    const ref = doc(collection(db, 'supportTickets'));
    await setDoc(ref, {
      userId: params.userId,
      subject: sanitizeText(params.subject, LIMITS.SUBJECT_MAX),
      category: params.category,
      priority: params.priority,
      message: sanitizeText(params.message, LIMITS.TICKET_MSG_MAX),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, 'supportTickets');
  }
}

export async function updateUserProfileAndPrivate(params: {
  uid: string;
  displayName: string;
  countryCode: string;
  phone: string;
  maskedPayoutAccount: string;
}) {
  const cfg = getCountryConfig(params.countryCode);
  const cleanDisplayName = sanitizeText(params.displayName, LIMITS.DISPLAY_NAME_MAX);
  if (!cleanDisplayName) {
    throw new Error('Display name cannot be empty.');
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.uid), {
      displayName: cleanDisplayName,
      countryCode: cfg.code,
      currency: cfg.currency,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', params.uid, 'private', 'info'), {
      phone: sanitizeText(params.phone, 32),
      maskedPayoutAccount: params.maskedPayoutAccount
        ? maskAccountInput(params.maskedPayoutAccount)
        : '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}`);
  }
}

// --- Admin Operations ---

export async function fetchAdminConsoleData() {
  try {
    const [
      usersSnap,
      ordersSnap,
      txSnap,
      campaignsSnap,
      ticketsSnap,
      referralsSnap,
      logsSnap,
      socialAccountsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'campaigns'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc'), limit(60))),
      getDocs(query(collection(db, 'referrals'), orderBy('createdAt', 'desc'), limit(60))),
      getDocs(query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(60))),
      getDocs(query(collection(db, 'socialAccounts'), orderBy('createdAt', 'desc'), limit(80))),
    ]);

    return {
      users: usersSnap.docs.map((d) => d.data() as UserAccount),
      orders: ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromotionOrder, 'id'>) })),
      transactions: txSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) })),
      campaigns: campaignsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaCampaign, 'id'>) })),
      tickets: ticketsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) })),
      referrals: referralsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) })),
      logs: logsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminActivityLog, 'id'>) })),
      socialAccounts: socialAccountsSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SocialAccount, 'id'>),
      })),
    };
  } catch (error) {
    return handleFirestoreError(error, OperationType.LIST, 'adminConsole');
  }
}

async function appendAdminLog(
  batch: ReturnType<typeof writeBatch>,
  admin: { uid: string; email: string },
  action: string,
  targetType: string,
  targetId: string,
  details: string
) {
  const logRef = doc(collection(db, 'adminLogs'));
  batch.set(logRef, {
    adminId: admin.uid,
    adminEmail: admin.email,
    action: sanitizeText(action, 120),
    targetType: sanitizeText(targetType, 60),
    targetId: sanitizeText(targetId, 128),
    details: sanitizeText(details, 500),
    createdAt: serverTimestamp(),
  });
}

export async function adminProcessTransaction(params: {
  admin: { uid: string; email: string };
  tx: WalletTransaction;
  decision: 'approved' | 'rejected';
  adminNote: string;
}) {
  const { admin, tx, decision, adminNote } = params;
  try {
    const userRef = doc(db, 'users', tx.userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) throw new Error('User record not found.');
    const targetUser = userSnap.data() as UserAccount;

    const batch = writeBatch(db);
    batch.update(doc(db, 'transactions', tx.id), {
      status: decision,
      adminNote: sanitizeText(adminNote || (decision === 'approved' ? 'Verified by treasury' : 'Rejected by admin'), 300),
      updatedAt: serverTimestamp(),
    });

    if (decision === 'approved') {
      if (tx.type === 'deposit') {
        batch.update(userRef, {
          walletBalance: roundMoney(targetUser.walletBalance + tx.amount),
          totalDeposited: roundMoney(targetUser.totalDeposited + tx.amount),
          updatedAt: serverTimestamp(),
        });
      } else if (tx.type === 'withdrawal') {
        if (targetUser.walletBalance < tx.amount) {
          throw new Error('User wallet balance is lower than withdrawal amount.');
        }
        batch.update(userRef, {
          walletBalance: roundMoney(targetUser.walletBalance - tx.amount),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: tx.userId,
      title: `${tx.type === 'deposit' ? 'Deposit' : 'Withdrawal'} ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
      message: `Your ${tx.paymentMethod} ${tx.type} ($${tx.amount.toFixed(2)}, ref ${tx.referenceCode}) was ${decision}.${adminNote ? ` Note: ${sanitizeText(adminNote, 150)}` : ''}`,
      category: 'payment',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    appendAdminLog(
      batch,
      admin,
      `${decision.toUpperCase()} ${tx.type}`,
      'transaction',
      tx.id,
      `User ${tx.userId} · $${tx.amount.toFixed(2)} via ${tx.paymentMethod}`
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function adminUpdateOrder(params: {
  admin: { uid: string; email: string };
  order: PromotionOrder;
  status: PromotionOrder['status'];
  deliveredCount: number;
  assignedProvider?: string;
  adminNote?: string;
}) {
  const { admin, order, status, deliveredCount, assignedProvider, adminNote } = params;
  try {
    const cleanProvider = sanitizeText(assignedProvider || '', 120);
    const cleanNote = sanitizeText(adminNote || '', LIMITS.NOTES_MAX);
    const safeDelivered = Number.isFinite(deliveredCount) ? deliveredCount : 0;
    const clampedDelivered = Math.max(0, Math.min(order.quantity, Math.floor(safeDelivered)));

    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      status,
      deliveredCount: clampedDelivered,
      ...(cleanProvider ? { assignedProvider: cleanProvider } : {}),
      ...(cleanNote ? { adminNote: cleanNote } : {}),
      updatedAt: serverTimestamp(),
    });

    const notifMessage = `${order.serviceName} (${order.platform}) is now ${status} · ${clampedDelivered.toLocaleString()} / ${order.quantity.toLocaleString()} delivered.${cleanProvider ? ` Assigned: ${cleanProvider}.` : ''}${cleanNote ? ` Note: ${cleanNote}` : ''}`.slice(0, 480);

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: order.userId,
      title: `Order ${status.toUpperCase()}`.slice(0, 120),
      message: notifMessage,
      category: 'order',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    appendAdminLog(
      batch,
      admin,
      `Order ${status}`,
      'order',
      order.id,
      `${order.serviceName} · ${clampedDelivered}/${order.quantity}${cleanProvider ? ` · ${cleanProvider}` : ''}`
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function adminUpdateCampaign(params: {
  admin: { uid: string; email: string };
  campaign: MediaCampaign;
  status: MediaCampaign['status'];
  impressions: number;
  engagements: number;
  clicks: number;
  followersGained: number;
  spent: number;
}) {
  const { admin, campaign, status, impressions, engagements, clicks, followersGained, spent } = params;
  const safeInt = (val: number) => (Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0);
  const safeSpent = Number.isFinite(spent) ? roundMoney(Math.max(0, Math.min(campaign.budget, spent))) : 0;
  const cleanImpressions = safeInt(impressions);
  const cleanEngagements = safeInt(engagements);
  const cleanClicks = safeInt(clicks);
  const cleanFollowers = safeInt(followersGained);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'campaigns', campaign.id), {
      status,
      impressions: cleanImpressions,
      engagements: cleanEngagements,
      clicks: cleanClicks,
      followersGained: cleanFollowers,
      spent: safeSpent,
      updatedAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: campaign.userId,
      title: `Campaign ${status}`,
      message: `Campaign "${campaign.title}" status is now ${status} with ${cleanImpressions.toLocaleString()} impressions.`,
      category: 'campaign',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    appendAdminLog(
      batch,
      admin,
      `Campaign ${status}`,
      'campaign',
      campaign.id,
      `${campaign.title} · impressions=${cleanImpressions}, clicks=${cleanClicks}`
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `campaigns/${campaign.id}`);
  }
}

export async function adminSaveService(params: {
  admin: { uid: string; email: string };
  serviceId?: string;
  data: {
    name: string;
    platform: ServicePlatform;
    category: ServiceCategory;
    description: string;
    pricePerUnit: number;
    minQuantity: number;
    maxQuantity: number;
    estimatedTurnaround: string;
    deliveryMethod: string;
    active: boolean;
  };
}) {
  const { admin, serviceId, data } = params;
  const cleanName = sanitizeText(data.name, LIMITS.SERVICE_NAME_MAX);
  const cleanDesc = sanitizeText(data.description, LIMITS.SERVICE_DESC_MAX);
  const cleanTurnaround = sanitizeText(data.estimatedTurnaround, 64);
  const cleanMethod = sanitizeText(data.deliveryMethod, 80);
  if (cleanName.length < 2) throw new Error('Service name must be at least 2 characters.');
  if (cleanDesc.length < 10) throw new Error('Service description must be at least 10 characters.');
  if (cleanTurnaround.length < 2 || cleanMethod.length < 2) {
    throw new Error('Turnaround and delivery method must each be at least 2 characters.');
  }

  const safePrice = Number.isFinite(data.pricePerUnit) ? roundMoney(Math.max(0.1, data.pricePerUnit)) : 1.0;
  const safeMin = Number.isFinite(data.minQuantity) ? Math.max(1, Math.floor(data.minQuantity)) : 1;
  const rawMax = Number.isFinite(data.maxQuantity) ? Math.floor(data.maxQuantity) : safeMin;
  const safeMax = Math.max(safeMin, rawMax);

  try {
    const batch = writeBatch(db);
    const ref = serviceId ? doc(db, 'services', serviceId) : doc(collection(db, 'services'));
    const payload = {
      name: cleanName,
      platform: data.platform,
      category: data.category,
      description: cleanDesc,
      pricePerUnit: safePrice,
      minQuantity: safeMin,
      maxQuantity: safeMax,
      estimatedTurnaround: cleanTurnaround,
      deliveryMethod: cleanMethod,
      active: data.active,
      updatedAt: serverTimestamp(),
      ...(serviceId ? {} : { createdAt: serverTimestamp() }),
    };

    if (serviceId) {
      batch.update(ref, payload);
    } else {
      batch.set(ref, payload);
    }

    appendAdminLog(
      batch,
      admin,
      serviceId ? 'Updated Service' : 'Created Service',
      'service',
      ref.id,
      `${payload.name} ($${payload.pricePerUnit})`
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'services');
  }
}

export async function adminUpdateUserRoleOrStatus(params: {
  admin: { uid: string; email: string };
  targetUser: UserAccount;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
}) {
  const { admin, targetUser, role, status } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      role,
      status,
      updatedAt: serverTimestamp(),
    });

    if (role === 'admin') {
      const markerLabel =
        targetUser.displayName && targetUser.displayName.trim().length >= 3
          ? targetUser.displayName.trim().slice(0, 160)
          : `${targetUser.uid.slice(0, 8)}@admin.mediabooster`;
      batch.set(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: markerLabel,
        grantedBy: admin.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'admins', targetUser.uid));
    }

    appendAdminLog(
      batch,
      admin,
      'Updated User Account',
      'user',
      targetUser.uid,
      `${targetUser.displayName} -> role=${role}, status=${status}`
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function adminCreditReferral(params: {
  admin: { uid: string; email: string };
  referral: ReferralRecord;
}) {
  const { admin, referral } = params;
  if (referral.status === 'credited') return;
  try {
    const referrerRef = doc(db, 'users', referral.referrerId);
    const referrerSnap = await getDoc(referrerRef);
    if (!referrerSnap.exists()) throw new Error('Referrer user not found.');
    const referrer = referrerSnap.data() as UserAccount;
    const cfg = getCountryConfig(referrer.countryCode);
    const reward = roundMoney(referral.rewardAmount);

    const batch = writeBatch(db);
    batch.update(doc(db, 'referrals', referral.id), {
      status: 'credited',
      updatedAt: serverTimestamp(),
    });

    batch.update(referrerRef, {
      walletBalance: roundMoney(referrer.walletBalance + reward),
      referralEarnings: roundMoney(referrer.referralEarnings + reward),
      referralCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    const txRef = doc(collection(db, 'transactions'));
    batch.set(txRef, {
      userId: referrer.uid,
      type: 'referral_bonus',
      amount: reward,
      currency: 'USD',
      localAmount: roundMoney(reward * cfg.exchangeRateToUsd),
      localCurrency: cfg.currency,
      countryCode: cfg.code,
      paymentMethod: 'Referral Program',
      referenceCode: generateReferenceCode('REF'),
      status: 'completed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: referrer.uid,
      title: 'Referral Reward Credited',
      message: `You earned $${reward.toFixed(2)} for inviting ${referral.referredDisplayName || 'a creator'}!`,
      category: 'referral',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    appendAdminLog(
      batch,
      admin,
      'Credited Referral',
      'referral',
      referral.id,
      `Credited $${reward.toFixed(2)} to ${referrer.uid}`
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `referrals/${referral.id}`);
  }
}

export async function adminReplySupportTicket(params: {
  admin: { uid: string; email: string };
  ticket: SupportTicket;
  status: SupportTicket['status'];
  adminReply: string;
}) {
  const { admin, ticket, status, adminReply } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'supportTickets', ticket.id), {
      status,
      adminReply: sanitizeText(adminReply, LIMITS.TICKET_MSG_MAX),
      updatedAt: serverTimestamp(),
    });

    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: ticket.userId,
      title: `Support Update: ${ticket.subject}`,
      message: `Your support ticket is now ${status.replace('_', ' ')}. Check Support Desk for our response.`,
      category: 'system',
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    appendAdminLog(
      batch,
      admin,
      `Support Ticket ${status}`,
      'supportTicket',
      ticket.id,
      `Replied to "${ticket.subject}"`
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticket.id}`);
  }
}

export async function adminUpdatePlatformSettings(params: {
  admin: { uid: string; email: string };
  settings: Omit<PlatformSettings, 'updatedAt'>;
}) {
  const { admin, settings } = params;
  const cleanName = sanitizeText(settings.platformName, 64);
  if (cleanName.length < 2) {
    throw new Error('Platform name must be at least 2 characters.');
  }
  const safeRefReward = Number.isFinite(settings.referralRewardUsd)
    ? roundMoney(Math.max(0, settings.referralRewardUsd))
    : 0;
  const safeMinDep = Number.isFinite(settings.minDepositUsd)
    ? roundMoney(Math.max(1, settings.minDepositUsd))
    : 5;
  const safeMinWdr = Number.isFinite(settings.minWithdrawalUsd)
    ? roundMoney(Math.max(1, settings.minWithdrawalUsd))
    : 10;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'platformSettings', 'config'), {
      platformName: cleanName,
      referralRewardUsd: safeRefReward,
      minDepositUsd: safeMinDep,
      minWithdrawalUsd: safeMinWdr,
      maintenanceMode: settings.maintenanceMode,
      announcement: sanitizeText(settings.announcement || '', LIMITS.ANNOUNCEMENT_MAX),
      updatedAt: serverTimestamp(),
    });

    appendAdminLog(
      batch,
      admin,
      'Updated Platform Settings',
      'platformSettings',
      'config',
      `Referral=$${safeRefReward}, MinDep=$${safeMinDep}, Maintenance=${settings.maintenanceMode}`
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/config');
  }
}

// --- Module 1: AI Photo Booster Persistence ---

export async function createPhotoProject(params: {
  userId: string;
  title: string;
  sourceType: 'url' | 'upload';
  sourceLabel: string;
  resolutionTier: PhotoResolutionTier;
  outputFormat: PhotoOutputFormat;
  originalDimensions: string;
  enhancedDimensions: string;
  qualityScoreBefore: number;
  qualityScoreAfter: number;
  detectedSubject: string;
  enhancementsSummary: string;
}): Promise<string> {
  const rawTitle = sanitizeText(params.title || 'Enhanced Photo', 120).slice(0, 120);
  const safeTitle = rawTitle.length >= 2 ? rawTitle : 'Enhanced Photo';
  const rawSubject = sanitizeText(params.detectedSubject || 'Digital Photograph', 100);
  const safeSubject = rawSubject.length >= 1 ? rawSubject : 'Digital Photograph';
  const rawSummary = sanitizeText(params.enhancementsSummary || 'AI enhancement completed', 320);
  const safeSummary = rawSummary.length >= 1 ? rawSummary : 'AI enhancement completed';
  const safeScoreBefore = Number.isFinite(params.qualityScoreBefore)
    ? Math.min(100, Math.max(1, Math.round(params.qualityScoreBefore)))
    : 60;
  const safeScoreAfter = Number.isFinite(params.qualityScoreAfter)
    ? Math.min(100, Math.max(1, Math.round(params.qualityScoreAfter)))
    : 90;

  try {
    const ref = doc(collection(db, 'photoProjects'));
    await setDoc(ref, {
      userId: params.userId,
      title: safeTitle,
      sourceType: params.sourceType,
      sourceLabel: sanitizeText(params.sourceLabel || 'Uploaded Photo', 240).slice(0, 240) || 'Uploaded Photo',
      resolutionTier: params.resolutionTier,
      outputFormat: params.outputFormat,
      originalDimensions: sanitizeText(params.originalDimensions, 32) || '0x0',
      enhancedDimensions: sanitizeText(params.enhancedDimensions, 32) || '0x0',
      qualityScoreBefore: safeScoreBefore,
      qualityScoreAfter: safeScoreAfter,
      detectedSubject: safeSubject,
      enhancementsSummary: safeSummary,
      downloadCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, 'photoProjects');
  }
}

export async function renamePhotoProject(projectId: string, title: string): Promise<void> {
  const cleanTitle = sanitizeText(title, 120);
  if (cleanTitle.length < 2) {
    throw new Error('Project title must be at least 2 characters.');
  }
  try {
    await updateDoc(doc(db, 'photoProjects', projectId), {
      title: cleanTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `photoProjects/${projectId}`);
  }
}

export async function incrementPhotoDownload(projectId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'photoProjects', projectId), {
      downloadCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `photoProjects/${projectId}`);
  }
}

export async function deletePhotoProject(projectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'photoProjects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `photoProjects/${projectId}`);
  }
}

// --- Module 2: Social Media Booster Persistence ---

export async function upsertSocialAccount(params: {
  userId: string;
  platform: SocialBoosterPlatform;
  accountHandle: string;
  displayName: string;
  connectionMode: 'official_oauth' | 'channel_link';
  followersCount: number;
  existingAccounts?: SocialAccount[];
}): Promise<string> {
  const cleanHandle = sanitizeText(
    params.accountHandle.startsWith('@') ? params.accountHandle : `@${params.accountHandle}`,
    80
  );
  const safeHandle = cleanHandle.length >= 2 ? cleanHandle : `@${params.platform.toLowerCase()}`;
  const rawName = sanitizeText(params.displayName || safeHandle, 80);
  const cleanName = rawName.length >= 1 ? rawName : safeHandle;
  const cleanFollowers = Number.isFinite(params.followersCount)
    ? Math.max(0, Math.floor(params.followersCount))
    : 0;

  try {
    const matching = params.existingAccounts?.find(
      (acc) => acc.platform === params.platform && acc.accountHandle.toLowerCase() === safeHandle.toLowerCase()
    );

    if (matching && matching.connectionMode === params.connectionMode) {
      await updateDoc(doc(db, 'socialAccounts', matching.id), {
        displayName: cleanName,
        followersCount: cleanFollowers,
        status: 'connected',
        updatedAt: serverTimestamp(),
      });
      return matching.id;
    }

    if (matching) {
      await deleteDoc(doc(db, 'socialAccounts', matching.id));
    }

    const ref = doc(collection(db, 'socialAccounts'));
    await setDoc(ref, {
      userId: params.userId,
      platform: params.platform,
      accountHandle: safeHandle,
      displayName: cleanName,
      connectionMode: params.connectionMode,
      followersCount: cleanFollowers,
      status: 'connected',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, 'socialAccounts');
  }
}

export async function disconnectSocialAccount(accountId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'socialAccounts', accountId), {
      status: 'disconnected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `socialAccounts/${accountId}`);
  }
}

export async function deleteSocialAccount(accountId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'socialAccounts', accountId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `socialAccounts/${accountId}`);
  }
}

export async function adminToggleSocialAccountStatus(params: {
  admin: { uid: string; email: string };
  account: SocialAccount;
  nextStatus: 'connected' | 'disconnected';
}): Promise<void> {
  const { admin, account, nextStatus } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'socialAccounts', account.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    appendAdminLog(
      batch,
      admin,
      `Social Account ${nextStatus}`,
      'socialAccount',
      account.id,
      `${account.platform} ${account.accountHandle} (${account.userId.slice(0, 8)}) -> ${nextStatus}`
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `socialAccounts/${account.id}`);
  }
}

export async function createScheduledPost(params: {
  userId: string;
  platform: SocialBoosterPlatform;
  accountHandle: string;
  title: string;
  caption: string;
  mediaUrl?: string;
  scheduledFor: string;
}): Promise<string> {
  const cleanHandle = sanitizeText(params.accountHandle, 80);
  const cleanTitle = sanitizeText(params.title, 120);
  const cleanCaption = sanitizeText(params.caption, 1000);
  const cleanScheduledFor = sanitizeText(params.scheduledFor, 40);
  const cleanMediaUrl = params.mediaUrl?.trim() ? sanitizeText(params.mediaUrl.trim(), 512) : '';

  if (cleanHandle.length < 2) throw new Error('Channel handle must be at least 2 characters.');
  if (cleanTitle.length < 2) throw new Error('Post title must be at least 2 characters.');
  if (cleanCaption.length < 2) throw new Error('Post caption must be at least 2 characters.');
  if (cleanScheduledFor.length < 8) throw new Error('Choose a valid publish date and time.');

  try {
    const ref = doc(collection(db, 'scheduledPosts'));
    await setDoc(ref, {
      userId: params.userId,
      platform: params.platform,
      accountHandle: cleanHandle,
      title: cleanTitle,
      caption: cleanCaption,
      ...(cleanMediaUrl ? { mediaUrl: cleanMediaUrl } : {}),
      scheduledFor: cleanScheduledFor,
      status: 'scheduled',
      viewsCount: 0,
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, 'scheduledPosts');
  }
}

export async function updateScheduledPostStatus(
  postId: string,
  status: 'scheduled' | 'published' | 'cancelled'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'scheduledPosts', postId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scheduledPosts/${postId}`);
  }
}

