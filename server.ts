import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import sharp, { type Metadata } from 'sharp';
import { createServer as createViteServer } from 'vite';

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const STATE_SECRET = process.env.OAUTH_STATE_SECRET || crypto.randomBytes(32).toString('hex');

// In-memory sealed social OAuth token vault keyed by `${uid}:${platform}`
const socialTokenVault = new Map<
  string,
  { accessToken: string; expiresAt: number; accountId: string }
>();

interface AuthedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Empty authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.uid = decoded.uid;
    req.userEmail = decoded.email || '';
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function isBlockedIp(ip: string): boolean {
  const normalized = ip.replace(/^::ffff:/, '').toLowerCase();
  if (normalized === '::1' || normalized === '0.0.0.0') return true;
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized.startsWith('fe80') || normalized.startsWith('fc') || normalized.startsWith('fd')) {
      return true;
    }
  }
  return false;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Paste a complete https:// image link.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// image URLs are supported.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Blocked internal or private network host.');
  }
  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error('Blocked private or loopback IP address.');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve image host.');
  }
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error('Image host resolves to a restricted network address.');
    }
  }
  return parsed;
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(['jpeg', 'jpg', 'png', 'webp', 'avif', 'tiff', 'gif']);

async function fetchAndValidateRemoteImage(rawUrl: string): Promise<{
  buffer: Buffer;
  meta: Metadata;
  mimeType: string;
}> {
  let currentUrl = await validateExternalUrl(rawUrl);
  let response: globalThis.Response | null = null;

  for (let hop = 0; hop < 3; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'MediaBooster-ImageFetcher/1.0',
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) throw new Error('Image URL redirected without destination.');
        currentUrl = await validateExternalUrl(new URL(location, currentUrl).toString());
        continue;
      }
      if (!res.ok) {
        throw new Error(`Remote server returned HTTP ${res.status} when fetching image.`);
      }
      response = res;
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (!response) {
    throw new Error('Too many redirects while fetching image URL.');
  }

  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 15 MB maximum file size.');
  }

  const arrayBuf = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  if (buffer.byteLength === 0) {
    throw new Error('Fetched file is empty.');
  }
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 15 MB maximum file size.');
  }

  let meta: Metadata;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    throw new Error('URL does not point to a supported image file (JPEG, PNG, WebP, AVIF).');
  }

  if (!meta.format || !ALLOWED_FORMATS.has(meta.format) || !meta.width || !meta.height) {
    throw new Error(`Unsupported image format (${meta.format || 'unknown'}). Use JPEG, PNG, or WebP.`);
  }

  const fmtStr = String(meta.format);
  const mimeType = `image/${fmtStr === 'jpg' ? 'jpeg' : fmtStr}`;
  return { buffer, meta, mimeType };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeInlineJson(val: unknown): string {
  return JSON.stringify(val).replace(/</g, '\\u003c');
}

function parseGeminiJson<T>(rawText: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error('AI response was not valid JSON.');
  }
}

function getAppBaseUrl(req?: Request): string {
  const raw = process.env.APP_URL;
  if (raw && raw !== 'MY_APP_URL') {
    return raw.replace(/\/+$/, '');
  }
  if (req) {
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const host = forwardedHost || req.get('host') || '';
    if (host) {
      const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
      const proto = forwardedProto || req.protocol || (host.startsWith('localhost') ? 'http' : 'https');
      return `${proto}://${host}`.replace(/\/+$/, '');
    }
  }
  return 'http://localhost:3000';
}

function signOAuthState(payload: { uid: string; platform: string; exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', STATE_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyOAuthState(stateStr: string): { uid: string; platform: string; exp: number } | null {
  const parts = stateStr.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', STATE_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      uid: string;
      platform: string;
      exp: number;
    };
    if (!parsed.uid || !parsed.platform || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface EnhancementPlan {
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

async function analyzeImageWithGemini(previewBuffer: Buffer, mimeType: string): Promise<EnhancementPlan> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: previewBuffer.toString('base64'),
          },
        },
        {
          text:
            'Inspect this image as a professional photo retoucher and computer vision engineer. ' +
            'Identify visual defects (blur, low resolution, noise, underexposure, flat contrast, muted colors, soft facial details) ' +
            'and output exact safe enhancement calibration parameters. Keep adjustments natural and realistic.',
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedSubject: { type: Type.STRING },
          hasFaces: { type: Type.BOOLEAN },
          qualityScoreBefore: { type: Type.INTEGER },
          qualityScoreAfterEstimate: { type: Type.INTEGER },
          brightnessFactor: { type: Type.NUMBER },
          saturationFactor: { type: Type.NUMBER },
          gamma: { type: Type.NUMBER },
          sharpenSigma: { type: Type.NUMBER },
          denoiseStrength: { type: Type.INTEGER },
          claheStrength: { type: Type.INTEGER },
          issuesFound: { type: Type.ARRAY, items: { type: Type.STRING } },
          enhancementsSummary: { type: Type.STRING },
        },
      },
    },
  });

  const rawText = (response.text || '{}').trim();
  const parsed = parseGeminiJson<Partial<EnhancementPlan>>(rawText);
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
    return Math.min(max, Math.max(min, n));
  };

  return {
    detectedSubject: String(parsed.detectedSubject || 'Digital Photograph').slice(0, 80),
    hasFaces: Boolean(parsed.hasFaces),
    qualityScoreBefore: Math.round(clamp(parsed.qualityScoreBefore, 20, 95, 62)),
    qualityScoreAfterEstimate: Math.round(clamp(parsed.qualityScoreAfterEstimate, 65, 99, 91)),
    brightnessFactor: clamp(parsed.brightnessFactor, 0.9, 1.24, 1.06),
    saturationFactor: clamp(parsed.saturationFactor, 0.95, 1.28, 1.12),
    gamma: clamp(parsed.gamma, 1.0, 1.25, 1.06),
    sharpenSigma: clamp(parsed.sharpenSigma, 0.8, 2.2, 1.25),
    denoiseStrength: Math.round(clamp(parsed.denoiseStrength, 0, 5, 3)),
    claheStrength: Math.round(clamp(parsed.claheStrength, 1, 6, 3)),
    issuesFound: Array.isArray(parsed.issuesFound)
      ? parsed.issuesFound.slice(0, 5).map((s) => String(s).slice(0, 100))
      : ['Mild compression softness'],
    enhancementsSummary: String(
      parsed.enhancementsSummary ||
        'Applied Lanczos3 high-resolution upscaling, tonal contrast balancing, noise reduction, and edge sharpening.'
    ).slice(0, 320),
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '22mb' }));
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  // 1. Validate Remote Photo URL (SSRF-safe)
  app.post('/api/photo/validate-url', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { url } = (req.body || {}) as { url?: string };
      if (!url || typeof url !== 'string') {
        res.status(400).json({ error: 'Please provide an image URL.' });
        return;
      }
      const { buffer, meta, mimeType } = await fetchAndValidateRemoteImage(url);
      const previewBuf = await sharp(buffer)
        .rotate()
        .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 88 })
        .toBuffer();

      res.json({
        valid: true,
        width: meta.width,
        height: meta.height,
        format: meta.format,
        sizeBytes: buffer.byteLength,
        mimeType,
        previewDataUrl: `data:image/jpeg;base64,${previewBuf.toString('base64')}`,
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to fetch and validate image URL.',
      });
    }
  });

  // 2. Real AI Photo Enhancement & HD/2K/4K Upscaling
  app.post('/api/photo/enhance', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const started = Date.now();
    try {
      const body = (req.body || {}) as {
        imageUrl?: string;
        imageBase64?: string;
        mimeType?: string;
        options?: {
          resolution?: 'HD' | '2K' | '4K';
          aiFaceEnhance?: boolean;
          removeBlurNoise?: boolean;
          autoColorContrast?: boolean;
          sharpen?: boolean;
          outputFormat?: 'png' | 'jpeg' | 'webp';
        };
      };

      let sourceBuffer: Buffer;
      let sourceMeta: Metadata;

      if (body.imageUrl) {
        const fetched = await fetchAndValidateRemoteImage(body.imageUrl);
        sourceBuffer = fetched.buffer;
        sourceMeta = fetched.meta;
      } else if (body.imageBase64) {
        const cleaned = body.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
        sourceBuffer = Buffer.from(cleaned, 'base64');
        if (sourceBuffer.byteLength === 0 || sourceBuffer.byteLength > MAX_IMAGE_BYTES) {
          res.status(400).json({ error: 'Uploaded image must be under 15 MB.' });
          return;
        }
        sourceMeta = await sharp(sourceBuffer).metadata();
        if (!sourceMeta.format || !ALLOWED_FORMATS.has(sourceMeta.format) || !sourceMeta.width || !sourceMeta.height) {
          res.status(400).json({ error: 'Unsupported uploaded image format.' });
          return;
        }
      } else {
        res.status(400).json({ error: 'Provide either an imageUrl or uploaded image data.' });
        return;
      }

      const opts = body.options || {};
      const targetRes = opts.resolution || '2K';
      const targetLongEdge = targetRes === '4K' ? 3840 : targetRes === '2K' ? 2560 : 1920;
      const outFmt = opts.outputFormat || 'jpeg';

      // Create compact analysis frame for Gemini Vision inspection
      const inspectionBuf = await sharp(sourceBuffer)
        .rotate()
        .resize({ width: 768, height: 768, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();

      const analysis = await analyzeImageWithGemini(inspectionBuf, 'image/jpeg');

      // Real libvips / sharp multi-stage enhancement pipeline guided by Gemini analysis
      const orientedMeta = await sharp(sourceBuffer).rotate().metadata();
      const origW = orientedMeta.width || sourceMeta.width || 1000;
      const origH = orientedMeta.height || sourceMeta.height || 1000;
      const isLandscape = origW >= origH;
      const resizeOpts = isLandscape
        ? { width: targetLongEdge, kernel: sharp.kernel.lanczos3 }
        : { height: targetLongEdge, kernel: sharp.kernel.lanczos3 };

      let pipeline = sharp(sourceBuffer).rotate().resize(resizeOpts);

      if (opts.removeBlurNoise !== false && analysis.denoiseStrength > 0) {
        const medianSize = analysis.denoiseStrength >= 4 ? 3 : 2;
        pipeline = pipeline.median(medianSize);
      }

      if (opts.autoColorContrast !== false) {
        pipeline = pipeline
          .normalise({ lower: 1, upper: 99 })
          .modulate({
            brightness: analysis.brightnessFactor,
            saturation: analysis.saturationFactor,
          })
          .gamma(analysis.gamma);
      }

      if (opts.aiFaceEnhance !== false && analysis.hasFaces) {
        pipeline = pipeline.clahe({
          width: 48,
          height: 48,
          maxSlope: Math.min(4, Math.max(2, analysis.claheStrength)),
        });
      }

      if (opts.sharpen !== false) {
        pipeline = pipeline.sharpen({
          sigma: analysis.sharpenSigma,
          m1: opts.aiFaceEnhance !== false && analysis.hasFaces ? 0.6 : 0.85,
          m2: 2.3,
        });
      }

      let enhancedBuffer: Buffer;
      let outMime = 'image/jpeg';
      if (outFmt === 'png') {
        enhancedBuffer = await pipeline.png({ compressionLevel: 7 }).toBuffer();
        outMime = 'image/png';
      } else if (outFmt === 'webp') {
        enhancedBuffer = await pipeline.webp({ quality: 93 }).toBuffer();
        outMime = 'image/webp';
      } else {
        enhancedBuffer = await pipeline.jpeg({ quality: 94, mozjpeg: true }).toBuffer();
        outMime = 'image/jpeg';
      }

      const enhancedMeta = await sharp(enhancedBuffer).metadata();

      // Also return normalized original preview so before/after comparison aligns pixel-for-pixel
      const beforePreviewBuf = await sharp(sourceBuffer)
        .rotate()
        .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 88 })
        .toBuffer();

      res.json({
        originalDataUrl: `data:image/jpeg;base64,${beforePreviewBuf.toString('base64')}`,
        enhancedDataUrl: `data:${outMime};base64,${enhancedBuffer.toString('base64')}`,
        originalMeta: {
          width: origW,
          height: origH,
          format: sourceMeta.format,
          sizeBytes: sourceBuffer.byteLength,
        },
        enhancedMeta: {
          width: enhancedMeta.width,
          height: enhancedMeta.height,
          format: outFmt,
          sizeBytes: enhancedBuffer.byteLength,
          resolutionTier: targetRes,
        },
        analysis,
        processingMs: Date.now() - started,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Image enhancement pipeline failed.',
      });
    }
  });

  // 3. Official Social Media OAuth Configuration Status
  app.get('/api/social/providers', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    const base = getAppBaseUrl(req);
    res.json({
      providers: [
        {
          platform: 'Facebook',
          key: 'facebook',
          configured: Boolean(process.env.META_CLIENT_ID && process.env.META_CLIENT_SECRET),
          callbackUrl: `${base}/auth/callback/facebook`,
          envVars: ['META_CLIENT_ID', 'META_CLIENT_SECRET'],
          scopes: 'pages_show_list,pages_read_engagement,ads_read,business_management',
        },
        {
          platform: 'Instagram',
          key: 'instagram',
          configured: Boolean(process.env.META_CLIENT_ID && process.env.META_CLIENT_SECRET),
          callbackUrl: `${base}/auth/callback/instagram`,
          envVars: ['META_CLIENT_ID', 'META_CLIENT_SECRET'],
          scopes: 'instagram_basic,instagram_manage_insights,instagram_content_publish',
        },
        {
          platform: 'TikTok',
          key: 'tiktok',
          configured: Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET),
          callbackUrl: `${base}/auth/callback/tiktok`,
          envVars: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'],
          scopes: 'user.info.basic,user.info.stats,video.list',
        },
        {
          platform: 'YouTube',
          key: 'youtube',
          configured: Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET),
          callbackUrl: `${base}/auth/callback/youtube`,
          envVars: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'],
          scopes: 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',
        },
      ],
    });
  });

  // 4. Construct Official OAuth Popup URL
  app.get('/api/social/oauth/url', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    const platform = String(req.query.platform || '').toLowerCase();
    const base = getAppBaseUrl(req);
    const state = signOAuthState({
      uid: req.uid || '',
      platform,
      exp: Date.now() + 10 * 60 * 1000,
    });

    if (platform === 'facebook' || platform === 'instagram') {
      const clientId = process.env.META_CLIENT_ID;
      if (!clientId || !process.env.META_CLIENT_SECRET) {
        res.status(400).json({
          setupRequired: true,
          error: `Meta OAuth credentials (META_CLIENT_ID / META_CLIENT_SECRET) are not configured in Settings > Secrets. Add callback URL ${base}/auth/callback/${platform} in Meta for Developers.`,
        });
        return;
      }
      const redirectUri = `${base}/auth/callback/${platform}`;
      const scope =
        platform === 'instagram'
          ? 'instagram_basic,instagram_manage_insights,pages_show_list'
          : 'pages_show_list,pages_read_engagement,ads_read';
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        state,
        scope,
        response_type: 'code',
      });
      res.json({ url: `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}` });
      return;
    }

    if (platform === 'tiktok') {
      const clientKey = process.env.TIKTOK_CLIENT_KEY;
      if (!clientKey || !process.env.TIKTOK_CLIENT_SECRET) {
        res.status(400).json({
          setupRequired: true,
          error: `TikTok Login Kit credentials (TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET) are not configured in Settings > Secrets. Add callback URL ${base}/auth/callback/tiktok in TikTok Developer Portal.`,
        });
        return;
      }
      const redirectUri = `${base}/auth/callback/tiktok`;
      const params = new URLSearchParams({
        client_key: clientKey,
        redirect_uri: redirectUri,
        state,
        scope: 'user.info.basic,user.info.stats,video.list',
        response_type: 'code',
      });
      res.json({ url: `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}` });
      return;
    }

    if (platform === 'youtube') {
      const clientId = process.env.YOUTUBE_CLIENT_ID;
      if (!clientId || !process.env.YOUTUBE_CLIENT_SECRET) {
        res.status(400).json({
          setupRequired: true,
          error: `YouTube OAuth credentials (YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET) are not configured in Settings > Secrets. Add callback URL ${base}/auth/callback/youtube in Google Cloud Console.`,
        });
        return;
      }
      const redirectUri = `${base}/auth/callback/youtube`;
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        state,
        scope:
          'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',
        response_type: 'code',
        access_type: 'offline',
        prompt: 'consent',
      });
      res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
      return;
    }

    res.status(400).json({ error: 'Unsupported social platform.' });
  });

  // 5. OAuth Callback Handler (with trailing slash tolerance)
  app.get(
    ['/auth/callback/:platform', '/auth/callback/:platform/'],
    async (req: Request, res: Response) => {
      const platform = String(req.params.platform || '').toLowerCase();
      const oauthError = String(req.query.error_description || req.query.error || '').trim();
      if (oauthError) {
        const safeErr = escapeHtml(oauthError);
        res.status(400).send(
          `<html><body><script>window.opener?.postMessage({type:'OAUTH_AUTH_ERROR',error:${safeInlineJson(oauthError)}},'*');window.close();</script><p>Authorization declined: ${safeErr}</p></body></html>`
        );
        return;
      }

      const code = String(req.query.code || '');
      const stateStr = String(req.query.state || '');
      const state = verifyOAuthState(stateStr);

      if (!code || !state || state.platform !== platform) {
        res.status(400).send(
          `<html><body><script>window.opener?.postMessage({type:'OAUTH_AUTH_ERROR',error:'Invalid or expired OAuth callback state.'},'*');window.close();</script><p>Invalid OAuth state. You may close this window.</p></body></html>`
        );
        return;
      }

      const base = getAppBaseUrl(req);
      const redirectUri = `${base}/auth/callback/${platform}`;
      let accountHandle = `@${platform}_creator`;
      let displayName = `${platform.toUpperCase()} Channel`;
      let followersCount = 0;
      let accessToken = '';
      let accountId = `${platform}_${state.uid.slice(0, 8)}`;

      try {
        if (platform === 'youtube') {
          const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              code,
              client_id: process.env.YOUTUBE_CLIENT_ID || '',
              client_secret: process.env.YOUTUBE_CLIENT_SECRET || '',
              redirect_uri: redirectUri,
              grant_type: 'authorization_code',
            }),
          });
          const tokenJson = (await tokenRes.json()) as { access_token?: string };
          if (!tokenJson.access_token) throw new Error('Failed to exchange YouTube OAuth code.');
          accessToken = tokenJson.access_token;

          const chRes = await fetch(
            'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          const chJson = (await chRes.json()) as {
            items?: {
              id: string;
              snippet?: { title?: string; customUrl?: string };
              statistics?: { subscriberCount?: string };
            }[];
          };
          const ch = chJson.items?.[0];
          if (ch) {
            accountId = ch.id;
            displayName = ch.snippet?.title || displayName;
            accountHandle = ch.snippet?.customUrl || `@${displayName.replace(/\s+/g, '')}`;
            followersCount = Number(ch.statistics?.subscriberCount || 0);
          }
        } else if (platform === 'facebook' || platform === 'instagram') {
          const tokenParams = new URLSearchParams({
            client_id: process.env.META_CLIENT_ID || '',
            client_secret: process.env.META_CLIENT_SECRET || '',
            redirect_uri: redirectUri,
            code,
          });
          const tokenRes = await fetch(
            `https://graph.facebook.com/v20.0/oauth/access_token?${tokenParams.toString()}`
          );
          const tokenJson = (await tokenRes.json()) as { access_token?: string };
          if (!tokenJson.access_token) throw new Error('Failed to exchange Meta OAuth code.');
          accessToken = tokenJson.access_token;

          const meRes = await fetch(
            `https://graph.facebook.com/v20.0/me?fields=id,name&access_token=${encodeURIComponent(accessToken)}`
          );
          const meJson = (await meRes.json()) as { id?: string; name?: string };
          if (meJson.id) {
            accountId = meJson.id;
            displayName = meJson.name || displayName;
            accountHandle = `@${displayName.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          }
        } else if (platform === 'tiktok') {
          const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_key: process.env.TIKTOK_CLIENT_KEY || '',
              client_secret: process.env.TIKTOK_CLIENT_SECRET || '',
              code,
              grant_type: 'authorization_code',
              redirect_uri: redirectUri,
            }),
          });
          const tokenJson = (await tokenRes.json()) as { access_token?: string; open_id?: string };
          if (!tokenJson.access_token) throw new Error('Failed to exchange TikTok OAuth code.');
          accessToken = tokenJson.access_token;
          if (tokenJson.open_id) accountId = tokenJson.open_id;

          const infoRes = await fetch(
            'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,follower_count',
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          const infoJson = (await infoRes.json()) as {
            data?: { user?: { display_name?: string; follower_count?: number } };
          };
          if (infoJson.data?.user) {
            displayName = infoJson.data.user.display_name || displayName;
            accountHandle = `@${displayName.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
            followersCount = Number(infoJson.data.user.follower_count || 0);
          }
        }

        if (accessToken) {
          socialTokenVault.set(`${state.uid}:${platform}`, {
            accessToken,
            expiresAt: Date.now() + 55 * 60 * 1000,
            accountId,
          });
        }

        const payload = {
          type: 'OAUTH_AUTH_SUCCESS',
          platform,
          accountId,
          displayName,
          accountHandle,
          followersCount,
        };

        res.send(`
          <html>
            <body>
              <script>
                if (window.opener) {
                  window.opener.postMessage(${safeInlineJson(payload)}, '*');
                  window.close();
                } else {
                  window.location.href = '/';
                }
              </script>
              <p>Authorization successful. Returning to Media Booster...</p>
            </body>
          </html>
        `);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'OAuth token exchange failed.';
        const safeMsg = escapeHtml(msg);
        res.status(500).send(
          `<html><body><script>window.opener?.postMessage({type:'OAUTH_AUTH_ERROR',error:${safeInlineJson(msg)}},'*');window.close();</script><p>${safeMsg}</p></body></html>`
        );
      }
    }
  );

  // 6. Real Gemini AI Genuine Engagement Recommendations
  app.post('/api/social/recommendations', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { platforms, niche, goal, currentMetrics } = (req.body || {}) as {
        platforms?: string[];
        niche?: string;
        goal?: string;
        currentMetrics?: {
          views?: number;
          likes?: number;
          comments?: number;
          shares?: number;
          campaignsCount?: number;
        };
      };

      const ai = getGeminiClient();
      const prompt = [
        `You are a senior social media growth strategist for Media Booster.`,
        `Platforms: ${(platforms && platforms.length ? platforms : ['Instagram', 'TikTok', 'YouTube', 'Facebook']).join(', ')}`,
        `Brand Niche: ${String(niche || 'Digital brand & creator media').slice(0, 120)}`,
        `Primary Goal: ${String(goal || 'Increase genuine audience engagement and watch-time').slice(0, 140)}`,
        `Current Account Telemetry: Views=${currentMetrics?.views ?? 0}, Likes=${currentMetrics?.likes ?? 0}, Comments=${currentMetrics?.comments ?? 0}, Shares=${currentMetrics?.shares ?? 0}, Active Campaigns=${currentMetrics?.campaignsCount ?? 0}.`,
        `Provide 4 concrete, platform-compliant recommendations to grow genuine engagement, retention, and organic/paid conversion. Never suggest fake followers, engagement pods, or spam.`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              recommendedPostingCadence: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    platform: { type: Type.STRING },
                    title: { type: Type.STRING },
                    actionStep: { type: Type.STRING },
                    expectedImpact: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const data = parseGeminiJson<Record<string, unknown>>(response.text || '{}');
      res.json(data);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to generate recommendations.',
      });
    }
  });

  // 7. Secure Server-Side Free Order Validation & Duplicate Prevention
  const recentOrderSubmissions = new Map<string, number>();
  const ALLOWED_ORDER_PLATFORMS = new Set([
    'Instagram',
    'Facebook',
    'TikTok',
    'YouTube',
    'X',
    'Multi-Platform',
  ]);

  app.post('/api/orders/prepare-free', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    try {
      const uid = req.uid || '';
      if (!uid) {
        res.status(401).json({ error: 'Authentication required to submit a free order.' });
        return;
      }

      const body = (req.body || {}) as {
        platform?: string;
        targetUrl?: string;
        quantity?: number;
        serviceId?: string;
        serviceName?: string;
        notes?: string;
        engagementTargets?: {
          likes?: number;
          followers?: number;
          comments?: number;
          views?: number;
          shares?: number;
        };
      };

      const platform = String(body.platform || '').trim();
      if (!ALLOWED_ORDER_PLATFORMS.has(platform)) {
        res.status(400).json({ error: 'Please select a valid social media platform.' });
        return;
      }

      const rawUrl = String(body.targetUrl || '').trim();
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        res.status(400).json({ error: 'Enter a valid post, video, or profile URL starting with https://.' });
        return;
      }
      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        res.status(400).json({ error: 'URL must begin with https:// or http://.' });
        return;
      }
      const host = parsedUrl.hostname.toLowerCase();
      if (
        !host.includes('.') ||
        host === 'localhost' ||
        host.endsWith('.local') ||
        host === 'metadata.google.internal' ||
        (net.isIP(host) !== 0 && isBlockedIp(host))
      ) {
        res.status(400).json({ error: 'Enter a valid public social media URL.' });
        return;
      }
      if (rawUrl.length < 8 || rawUrl.length > 512) {
        res.status(400).json({ error: 'URL length must be between 8 and 512 characters.' });
        return;
      }

      const clampCount = (v: unknown) => {
        const n = Number(v ?? 0);
        if (!Number.isFinite(n) || n <= 0) return 0;
        return Math.min(10_000_000, Math.floor(n));
      };

      const targets = {
        likes: clampCount(body.engagementTargets?.likes),
        followers: clampCount(body.engagementTargets?.followers),
        comments: clampCount(body.engagementTargets?.comments),
        views: clampCount(body.engagementTargets?.views),
        shares: clampCount(body.engagementTargets?.shares),
      };

      const targetsTotal =
        targets.likes + targets.followers + targets.comments + targets.views + targets.shares;
      const rawQuantity = clampCount(body.quantity);
      const quantity = Math.max(rawQuantity, targetsTotal);
      if (quantity < 1 || quantity > 10_000_000) {
        res.status(400).json({
          error: 'Choose at least 1 engagement unit (Likes, Followers, Comments, Views, Shares, or Quantity).',
        });
        return;
      }

      const rawServiceId = String(body.serviceId || 'free_direct_request').trim();
      const serviceId = /^[a-zA-Z0-9_-]{1,128}$/.test(rawServiceId)
        ? rawServiceId
        : 'free_direct_request';

      const cleanText = (val: unknown, max: number) =>
        String(val ?? '')
          .replace(/[<>]/g, '')
          .trim()
          .slice(0, max);

      const serviceName =
        cleanText(body.serviceName, 120) || `${platform} Free Engagement Request`;
      if (serviceName.length < 2) {
        res.status(400).json({ error: 'Invalid service name.' });
        return;
      }
      const notes = cleanText(body.notes, 400);

      const normalizedUrl = `${parsedUrl.origin.toLowerCase()}${parsedUrl.pathname.replace(/\/+$/, '')}${parsedUrl.search}`;
      const signaturePayload = [
        uid,
        platform,
        normalizedUrl,
        targets.likes,
        targets.followers,
        targets.comments,
        targets.views,
        targets.shares,
        quantity,
      ].join('|');
      const dedupeKey = crypto
        .createHash('sha256')
        .update(signaturePayload)
        .digest('hex')
        .slice(0, 48);

      const now = Date.now();
      if (recentOrderSubmissions.size > 500) {
        for (const [key, exp] of recentOrderSubmissions.entries()) {
          if (exp <= now) recentOrderSubmissions.delete(key);
        }
      }

      const existingExpiry = recentOrderSubmissions.get(dedupeKey);
      if (existingExpiry && existingExpiry > now) {
        res.status(409).json({
          error:
            'Duplicate order blocked: an identical free boosting request for this URL and target metrics was already submitted recently.',
        });
        return;
      }

      recentOrderSubmissions.set(dedupeKey, now + 10 * 60 * 1000);

      res.json({
        validated: true,
        isFreeOrder: true,
        totalCost: 0,
        dedupeKey,
        normalizedOrder: {
          platform,
          serviceId,
          serviceName,
          targetUrl: rawUrl,
          quantity,
          engagementTargets: targets,
          notes,
        },
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unable to validate free order request.',
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Media Booster server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
