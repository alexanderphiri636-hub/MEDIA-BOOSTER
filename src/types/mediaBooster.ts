import { Timestamp } from 'firebase/firestore';

export type SocialPlatform = 'Instagram' | 'Facebook' | 'TikTok' | 'YouTube' | 'X';
export type ServicePlatform = SocialPlatform | 'Multi-Platform';
export type ServiceCategory =
  | 'Ad Campaigns'
  | 'Content Promotion'
  | 'Brand Strategy'
  | 'Audience Insights'
  | 'Creative Marketing';

export type PaymentMethod =
  | 'MTN Mobile Money'
  | 'Airtel Money'
  | 'Mobile Money'
  | 'Bank Transfer'
  | 'Card Payment'
  | 'Wallet Balance'
  | 'Referral Program';

export interface UserAccount {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  countryCode: string;
  currency: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  referralCode: string;
  referredBy?: string;
  walletBalance: number;
  totalDeposited: number;
  totalSpent: number;
  referralEarnings: number;
  referralCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserPrivateInfo {
  userId: string;
  email: string;
  phone?: string;
  maskedPayoutAccount?: string;
  kycVerified: boolean;
  updatedAt: Timestamp;
}

export interface MarketingService {
  id: string;
  name: string;
  platform: ServicePlatform;
  category: ServiceCategory;
  description: string;
  pricePerUnit: number; // USD per 1,000 units or unit package
  minQuantity: number;
  maxQuantity: number;
  estimatedTurnaround: string;
  deliveryMethod: string;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface EngagementTargets {
  likes: number;
  followers: number;
  comments: number;
  views: number;
  shares: number;
}

export interface MediaCampaign {
  id: string;
  userId: string;
  title: string;
  platform: SocialPlatform;
  objective: 'Brand Awareness' | 'Video Views' | 'Link Clicks' | 'Lead Generation' | 'Post Engagement';
  targetUrl: string;
  targetRegion: string;
  budget: number;
  spent: number;
  impressions: number;
  engagements: number;
  clicks: number;
  followersGained: number;
  targetLikes?: number;
  targetFollowers?: number;
  targetComments?: number;
  targetViews?: number;
  targetShares?: number;
  status: 'draft' | 'active' | 'paused' | 'completed' | 'rejected';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PromotionOrder {
  id: string;
  userId: string;
  serviceId: string;
  serviceName: string;
  platform: ServicePlatform;
  targetUrl: string;
  quantity: number;
  totalCost: number;
  isFreeOrder?: boolean;
  deliveredCount: number;
  targetLikes?: number;
  targetFollowers?: number;
  targetComments?: number;
  targetViews?: number;
  targetShares?: number;
  status: 'pending' | 'approved' | 'processing' | 'completed' | 'rejected' | 'cancelled';
  assignedProvider?: string;
  adminNote?: string;
  dedupeKey?: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: 'deposit' | 'withdrawal' | 'order_debit' | 'referral_bonus' | 'refund';
  amount: number;
  currency: string;
  localAmount: number;
  localCurrency: string;
  countryCode: string;
  paymentMethod: PaymentMethod;
  maskedAccount?: string;
  referenceCode: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  adminNote?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'order' | 'payment' | 'campaign' | 'system' | 'referral';
  read: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ReferralRecord {
  id: string;
  referrerId: string;
  referredUserId: string;
  referredDisplayName?: string;
  referralCode: string;
  rewardAmount: number;
  status: 'pending' | 'credited';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SupportTicket {
  id: string;
  userId: string;
  subject: string;
  category: 'Billing & Payments' | 'Campaign Review' | 'API Integration' | 'Account & Security';
  priority: 'low' | 'medium' | 'high';
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PlatformSettings {
  platformName: string;
  referralRewardUsd: number;
  minDepositUsd: number;
  minWithdrawalUsd: number;
  maintenanceMode: boolean;
  announcement?: string;
  updatedAt: Timestamp;
}

export interface AdminActivityLog {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: Timestamp;
}

export type PhotoResolutionTier = 'HD' | '2K' | '4K';
export type PhotoOutputFormat = 'jpeg' | 'png' | 'webp';

export interface PhotoProject {
  id: string;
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
  downloadCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type SocialBoosterPlatform = 'Facebook' | 'Instagram' | 'TikTok' | 'YouTube';

export interface SocialAccount {
  id: string;
  userId: string;
  platform: SocialBoosterPlatform;
  accountHandle: string;
  displayName: string;
  connectionMode: 'official_oauth' | 'channel_link';
  followersCount: number;
  status: 'connected' | 'disconnected';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ScheduledPost {
  id: string;
  userId: string;
  platform: SocialBoosterPlatform;
  accountHandle: string;
  title: string;
  caption: string;
  mediaUrl?: string;
  scheduledFor: string;
  status: 'scheduled' | 'published' | 'cancelled';
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

