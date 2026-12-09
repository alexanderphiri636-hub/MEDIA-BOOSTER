import { auth } from '../firebase';
import {
  PhotoOutputFormat,
  PhotoResolutionTier,
  SocialBoosterPlatform,
} from '../types/mediaBooster';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in again.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Server error (${res.status}). Please retry.`);
  }
  if (!res.ok) {
    const errMsg =
      typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : `Request failed with status ${res.status}.`;
    const err = new Error(errMsg) as Error & { setupRequired?: boolean };
    if (parsed.setupRequired) {
      err.setupRequired = true;
    }
    throw err;
  }
  return parsed as T;
}

export interface PhotoUrlValidationResult {
  valid: boolean;
  width: number;
  height: number;
  format: string;
  sizeBytes: number;
  mimeType: string;
  previewDataUrl: string;
}

export interface PhotoEnhancementAnalysis {
  detectedSubject: string;
  hasFaces: boolean;
  qualityScoreBefore: number;
  qualityScoreAfterEstimate: number;
  brightnessFactor: number;
  saturationFactor: number;
  gamma: number;
  sharpenSigma: number;
  denoiseStrength: number;
  claheStrength: number;
  issuesFound: string[];
  enhancementsSummary: string;
}

export interface PhotoEnhancementResult {
  originalDataUrl: string;
  enhancedDataUrl: string;
  originalMeta: {
    width: number;
    height: number;
    format: string;
    sizeBytes: number;
  };
  enhancedMeta: {
    width: number;
    height: number;
    format: PhotoOutputFormat;
    sizeBytes: number;
    resolutionTier: PhotoResolutionTier;
  };
  analysis: PhotoEnhancementAnalysis;
  processingMs: number;
}

export async function validatePhotoUrl(url: string): Promise<PhotoUrlValidationResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/photo/validate-url', {
    method: 'POST',
    headers,
    body: JSON.stringify({ url }),
  });
  return parseJsonResponse<PhotoUrlValidationResult>(res);
}

export async function enhancePhoto(payload: {
  imageUrl?: string;
  imageBase64?: string;
  mimeType?: string;
  options: {
    resolution: PhotoResolutionTier;
    aiFaceEnhance: boolean;
    removeBlurNoise: boolean;
    autoColorContrast: boolean;
    sharpen: boolean;
    outputFormat: PhotoOutputFormat;
  };
}): Promise<PhotoEnhancementResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/photo/enhance', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<PhotoEnhancementResult>(res);
}

export interface SocialProviderStatus {
  platform: SocialBoosterPlatform;
  key: 'facebook' | 'instagram' | 'tiktok' | 'youtube';
  configured: boolean;
  callbackUrl: string;
  envVars: string[];
  scopes: string;
}

export async function fetchSocialProviders(): Promise<{ providers: SocialProviderStatus[] }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/social/providers', {
    method: 'GET',
    headers,
  });
  return parseJsonResponse<{ providers: SocialProviderStatus[] }>(res);
}

export async function fetchSocialOAuthUrl(
  platformKey: 'facebook' | 'instagram' | 'tiktok' | 'youtube'
): Promise<{ url: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/social/oauth/url?platform=${encodeURIComponent(platformKey)}`, {
    method: 'GET',
    headers,
  });
  return parseJsonResponse<{ url: string }>(res);
}

export interface EngagementRecommendationItem {
  platform: string;
  title: string;
  actionStep: string;
  expectedImpact: string;
}

export interface EngagementRecommendationsResult {
  summary: string;
  recommendedPostingCadence: string;
  recommendations: EngagementRecommendationItem[];
}

export async function generateEngagementRecommendations(payload: {
  platforms: SocialBoosterPlatform[];
  niche: string;
  goal: string;
  currentMetrics: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    campaignsCount: number;
  };
}): Promise<EngagementRecommendationsResult> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/social/recommendations', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<EngagementRecommendationsResult>(res);
}

export interface PreparedFreeOrderResponse {
  validated: boolean;
  isFreeOrder: boolean;
  totalCost: number;
  dedupeKey: string;
  normalizedOrder: {
    platform: string;
    serviceId: string;
    serviceName: string;
    targetUrl: string;
    quantity: number;
    engagementTargets: {
      likes: number;
      followers: number;
      comments: number;
      views: number;
      shares: number;
    };
    notes: string;
  };
}

export async function prepareFreeOrder(payload: {
  platform: string;
  targetUrl: string;
  quantity: number;
  serviceId?: string;
  serviceName?: string;
  notes?: string;
  engagementTargets: {
    likes: number;
    followers: number;
    comments: number;
    views: number;
    shares: number;
  };
}): Promise<PreparedFreeOrderResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/orders/prepare-free', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<PreparedFreeOrderResponse>(res);
}

