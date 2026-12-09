import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ImagePlus,
  Link2,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  enhancePhoto,
  PhotoEnhancementResult,
  validatePhotoUrl,
} from '../services/apiClient';
import {
  createPhotoProject,
  incrementPhotoDownload,
} from '../services/firestoreService';
import {
  PhotoOutputFormat,
  PhotoResolutionTier,
  UserAccount,
} from '../types/mediaBooster';
import { isValidHttpUrl } from '../utils/validation';

interface PhotoBoosterPanelProps {
  profile: UserAccount;
  onProjectSaved: () => Promise<void> | void;
  onNotify: (type: 'success' | 'error', text: string) => void;
  initialUrlToLoad?: string | null;
  onClearInitialUrl?: () => void;
}

type PipelineStage = 'idle' | 'validating' | 'analyzing' | 'upscaling' | 'complete';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || '';
  const base64 = parts[1] || '';
  if (!header || !base64) {
    throw new Error('Invalid image data URL.');
  }
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

const ALLOWED_FILE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export function PhotoBoosterPanel({
  profile,
  onProjectSaved,
  onNotify,
  initialUrlToLoad,
  onClearInitialUrl,
}: PhotoBoosterPanelProps) {
  const [inputMode, setInputMode] = useState<'url' | 'upload'>('url');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [autoEnhanceOnLoad, setAutoEnhanceOnLoad] = useState(true);

  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [sourceMeta, setSourceMeta] = useState<{
    width: number;
    height: number;
    format: string;
    sizeBytes: number;
    label: string;
    fullUrl?: string;
    type: 'url' | 'upload';
    uploadedBase64?: string;
    uploadedMime?: string;
  } | null>(null);

  const [resolution, setResolution] = useState<PhotoResolutionTier>('2K');
  const [outputFormat, setOutputFormat] = useState<PhotoOutputFormat>('jpeg');
  const [aiFaceEnhance, setAiFaceEnhance] = useState(true);
  const [removeBlurNoise, setRemoveBlurNoise] = useState(true);
  const [autoColorContrast, setAutoColorContrast] = useState(true);
  const [sharpen, setSharpen] = useState(true);

  const [stage, setStage] = useState<PipelineStage>('idle');
  const [progressPct, setProgressPct] = useState(0);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [result, setResult] = useState<PhotoEnhancementResult | null>(null);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
  const [comparePosition, setComparePosition] = useState(50);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);

  const compareContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastAutoValidatedUrlRef = useRef<string>('');
  const progressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
    };
  }, []);

  const runEnhancement = useCallback(
    async (
      metaToUse: NonNullable<typeof sourceMeta>,
      overrideUrl?: string
    ) => {
      setInlineError(null);
      setStage('analyzing');
      setProgressPct(42);
      setSavedProjectId(null);

      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current);
      }

      progressTimerRef.current = window.setInterval(() => {
        setProgressPct((prev) => {
          if (prev < 68) return prev + 4;
          if (prev < 88) {
            setStage('upscaling');
            return prev + 2;
          }
          return prev;
        });
      }, 320);

      try {
        const res = await enhancePhoto({
          ...(metaToUse.type === 'url'
            ? { imageUrl: overrideUrl || metaToUse.fullUrl || metaToUse.label }
            : {
                imageBase64: metaToUse.uploadedBase64,
                mimeType: metaToUse.uploadedMime,
              }),
          options: {
            resolution,
            aiFaceEnhance,
            removeBlurNoise,
            autoColorContrast,
            sharpen,
            outputFormat,
          },
        });

        if (progressTimerRef.current !== null) {
          window.clearInterval(progressTimerRef.current);
          progressTimerRef.current = null;
        }
        setProgressPct(100);
        setStage('complete');
        setResult(res);
        setComparePosition(50);

        const defaultTitle =
          metaToUse.type === 'upload'
            ? metaToUse.label.replace(/\.[^.]+$/, '') || 'Uploaded Photo'
            : res.analysis.detectedSubject || 'Enhanced Web Photo';

        const projectId = await createPhotoProject({
          userId: profile.uid,
          title: `${defaultTitle} (${resolution})`.slice(0, 120),
          sourceType: metaToUse.type,
          sourceLabel: metaToUse.label,
          resolutionTier: resolution,
          outputFormat,
          originalDimensions: `${res.originalMeta.width}x${res.originalMeta.height}`,
          enhancedDimensions: `${res.enhancedMeta.width}x${res.enhancedMeta.height}`,
          qualityScoreBefore: res.analysis.qualityScoreBefore,
          qualityScoreAfter: res.analysis.qualityScoreAfterEstimate,
          detectedSubject: res.analysis.detectedSubject,
          enhancementsSummary: res.analysis.enhancementsSummary,
        });

        setSavedProjectId(projectId);
        await onProjectSaved();
        onNotify(
          'success',
          `Enhanced to ${resolution} (${res.enhancedMeta.width}×${res.enhancedMeta.height}) and saved to My Projects.`
        );
      } catch (err) {
        if (progressTimerRef.current !== null) {
          window.clearInterval(progressTimerRef.current);
          progressTimerRef.current = null;
        }
        setStage('idle');
        setProgressPct(0);
        const message =
          err instanceof Error ? err.message : 'Photo enhancement failed. Please verify the image source.';
        setInlineError(message);
        onNotify('error', message);
      }
    },
    [
      aiFaceEnhance,
      autoColorContrast,
      onNotify,
      onProjectSaved,
      outputFormat,
      profile.uid,
      removeBlurNoise,
      resolution,
      sharpen,
    ]
  );

  const handleFetchAndValidateUrl = useCallback(
    async (rawUrl: string, triggerAutoEnhance: boolean) => {
      const trimmed = rawUrl.trim();
      if (!trimmed) {
        setInlineError('Paste an image URL (https://...) to fetch and enhance.');
        return;
      }
      if (!isValidHttpUrl(trimmed)) {
        setInlineError('Invalid URL format. Paste a valid http:// or https:// image link.');
        return;
      }

      setInlineError(null);
      setResult(null);
      setSavedProjectId(null);
      setStage('validating');
      setProgressPct(18);

      try {
        const validated = await validatePhotoUrl(trimmed);
        const nextMeta = {
          width: validated.width,
          height: validated.height,
          format: validated.format,
          sizeBytes: validated.sizeBytes,
          label: trimmed.slice(0, 240),
          fullUrl: trimmed,
          type: 'url' as const,
        };
        setSourcePreviewUrl(validated.previewDataUrl);
        setSourceMeta(nextMeta);

        if (triggerAutoEnhance) {
          await runEnhancement(nextMeta, trimmed);
        } else {
          setStage('idle');
          setProgressPct(0);
        }
      } catch (err) {
        setStage('idle');
        setProgressPct(0);
        setSourcePreviewUrl(null);
        setSourceMeta(null);
        const message =
          err instanceof Error ? err.message : 'Could not load image from URL.';
        setInlineError(message);
      }
    },
    [runEnhancement]
  );

  // Automatic URL fetch & enhance when pasting a full external URL
  useEffect(() => {
    if (inputMode !== 'url') return;
    const trimmed = imageUrlInput.trim();
    if (!trimmed || trimmed === lastAutoValidatedUrlRef.current) return;
    if (!isValidHttpUrl(trimmed)) return;
    if (trimmed.length < 14) return;

    const timer = window.setTimeout(() => {
      lastAutoValidatedUrlRef.current = trimmed;
      void handleFetchAndValidateUrl(trimmed, autoEnhanceOnLoad);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [autoEnhanceOnLoad, handleFetchAndValidateUrl, imageUrlInput, inputMode]);

  // Support opening a URL project directly from "My Projects"
  useEffect(() => {
    if (initialUrlToLoad && isValidHttpUrl(initialUrlToLoad)) {
      setInputMode('url');
      setImageUrlInput(initialUrlToLoad);
      lastAutoValidatedUrlRef.current = initialUrlToLoad;
      void handleFetchAndValidateUrl(initialUrlToLoad, false);
      onClearInitialUrl?.();
    }
  }, [handleFetchAndValidateUrl, initialUrlToLoad, onClearInitialUrl]);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setInlineError(null);
    setResult(null);
    setSavedProjectId(null);

    if (!ALLOWED_FILE_TYPES.has(file.type.toLowerCase())) {
      setInlineError(
        `Unsupported file format (${file.type || 'unknown'}). Upload JPEG, PNG, WebP, or AVIF.`
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setInlineError('Uploaded image exceeds the 15 MB limit.');
      return;
    }

    setStage('validating');
    setProgressPct(15);

    const reader = new FileReader();
    reader.onerror = () => {
      setStage('idle');
      setProgressPct(0);
      setInlineError('Failed to read selected file from device.');
    };
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => {
        setStage('idle');
        setProgressPct(0);
        setInlineError('The selected file appears corrupted or is not a readable image.');
      };
      img.onload = () => {
        const nextMeta = {
          width: img.naturalWidth,
          height: img.naturalHeight,
          format: file.type.replace('image/', ''),
          sizeBytes: file.size,
          label: file.name.slice(0, 240),
          type: 'upload' as const,
          uploadedBase64: dataUrl,
          uploadedMime: file.type,
        };
        setSourcePreviewUrl(dataUrl);
        setSourceMeta(nextMeta);
        if (autoEnhanceOnLoad) {
          void runEnhancement(nextMeta);
        } else {
          setStage('idle');
          setProgressPct(0);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const updateSliderFromPointer = (clientX: number) => {
    const el = compareContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setComparePosition(Math.min(100, Math.max(0, pct)));
  };

  const handleDownloadEnhanced = async () => {
    if (!result) return;
    try {
      const blob = dataUrlToBlob(result.enhancedDataUrl);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const ext = result.enhancedMeta.format === 'jpeg' ? 'jpg' : result.enhancedMeta.format;
      const slug = (result.analysis.detectedSubject || 'media-booster-enhanced')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      a.href = url;
      a.download = `${slug}-${result.enhancedMeta.resolutionTier.toLowerCase()}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      if (savedProjectId) {
        await incrementPhotoDownload(savedProjectId);
        await onProjectSaved();
      }
      onNotify('success', `Downloaded ${result.enhancedMeta.resolutionTier} enhanced photo.`);
    } catch {
      onNotify('error', 'Failed to prepare file download.');
    }
  };

  const isBusy = stage === 'validating' || stage === 'analyzing' || stage === 'upscaling';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#8B6428] dark:text-[#C69749]" />
            <span>Automatic AI Photo Booster</span>
          </h2>
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
            Paste any public image URL or upload from your device for Gemini Vision inspection and HD, 2K, or 4K restoration.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[#3C4049] dark:text-[#D5DAE4] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoEnhanceOnLoad}
            onChange={(e) => setAutoEnhanceOnLoad(e.target.checked)}
            className="rounded border-[#D8D1C4] dark:border-[#2B364C] accent-[#1B315E] dark:accent-[#C69749]"
          />
          <span>Auto-enhance on load</span>
        </label>
      </div>

      {/* Main Split Workspace */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Left Controls Column */}
        <div className="xl:col-span-5 space-y-5">
          {/* Source Selector Card */}
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#EFECE4] dark:bg-[#171F2E] border border-[#E2DDD2] dark:border-[#242E42]">
              <button
                type="button"
                onClick={() => {
                  setInputMode('url');
                  setInlineError(null);
                }}
                className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  inputMode === 'url'
                    ? 'bg-[#1B315E] text-white dark:bg-[#C69749] dark:text-[#0B0F17]'
                    : 'text-[#575B66] dark:text-[#A6AEBE] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Paste Image URL</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('upload');
                  setInlineError(null);
                }}
                className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  inputMode === 'upload'
                    ? 'bg-[#1B315E] text-white dark:bg-[#C69749] dark:text-[#0B0F17]'
                    : 'text-[#575B66] dark:text-[#A6AEBE] hover:text-[#181A1F] dark:hover:text-[#F4F1EA]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload from Device</span>
              </button>
            </div>

            {inputMode === 'url' ? (
              <div className="space-y-3">
                <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4]">
                  Image Link (Auto-fetches & validates)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="https://example.com/photo.jpg"
                    className="flex-1 px-3 py-2.5 rounded-lg border border-[#D8D1C4] dark:border-[#2B364C] bg-[#FAF8F4] dark:bg-[#0B0F17] text-sm text-[#181A1F] dark:text-[#F4F1EA] min-h-[44px]"
                  />
                  <button
                    type="button"
                    disabled={isBusy || !imageUrlInput.trim()}
                    onClick={() => {
                      lastAutoValidatedUrlRef.current = imageUrlInput.trim();
                      void handleFetchAndValidateUrl(imageUrlInput, autoEnhanceOnLoad);
                    }}
                    className="px-4 py-2.5 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#1E335A] dark:hover:bg-[#284475] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50 min-h-[44px]"
                  >
                    {stage === 'validating' ? 'Fetching...' : 'Fetch URL'}
                  </button>
                </div>
                <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">
                  Supports direct JPEG, PNG, WebP, and AVIF links up to 15 MB.
                </p>
              </div>
            ) : (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                }}
                className="border-2 border-dashed border-[#D8D1C4] dark:border-[#2B364C] hover:border-[#1B315E] dark:hover:border-[#C69749] rounded-lg p-6 text-center cursor-pointer transition-colors bg-[#FAF8F4] dark:bg-[#0B0F17]"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.currentTarget.value = '';
                    void handleFileSelected(file);
                  }}
                />
                <ImagePlus className="w-8 h-8 mx-auto text-[#8B6428] dark:text-[#C69749] mb-2" />
                <p className="text-xs font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                  Tap to choose photo or drag & drop
                </p>
                <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-1">
                  Works on Android gallery, desktop files · Max 15 MB
                </p>
              </div>
            )}

            {inlineError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{inlineError}</span>
              </div>
            )}
          </div>

          {/* Enhancement Settings Card */}
          <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#8B6428] dark:text-[#C69749]" />
                <span>Enhancement Pipeline</span>
              </h3>
              <span className="text-[11px] font-mono text-[#575B66] dark:text-[#A6AEBE]">
                Lanczos3 + AI Vision
              </span>
            </div>

            {/* Resolution Tier */}
            <div>
              <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                AI Upscaling Target
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['HD', '2K', '4K'] as PhotoResolutionTier[]).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setResolution(tier)}
                    className={`min-h-[44px] sm:min-h-0 py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      resolution === tier
                        ? 'border-[#1B315E] bg-[#1B315E] text-white dark:border-[#C69749] dark:bg-[#C69749] dark:text-[#0B0F17]'
                        : 'border-[#D8D1C4] dark:border-[#2B364C] text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#B88A44]'
                    }`}
                  >
                    <div>{tier}</div>
                    <div
                      className={`text-[10px] font-mono font-normal ${
                        resolution === tier
                          ? 'text-white/80 dark:text-[#0B0F17]/80'
                          : 'text-[#575B66] dark:text-[#A6AEBE]'
                      }`}
                    >
                      {tier === 'HD' ? '1920px' : tier === '2K' ? '2560px' : '3840px'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Output Format */}
            <div>
              <label className="block text-xs font-medium text-[#3C4049] dark:text-[#D5DAE4] mb-1.5">
                Export Format
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['jpeg', 'png', 'webp'] as PhotoOutputFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setOutputFormat(fmt)}
                    className={`min-h-[44px] sm:min-h-0 py-2 rounded-lg border text-xs font-mono uppercase font-semibold transition-colors ${
                      outputFormat === fmt
                        ? 'border-[#8B6428] bg-[#8B6428] text-white dark:border-[#C69749] dark:bg-[#C69749] dark:text-[#0B0F17]'
                        : 'border-[#D8D1C4] dark:border-[#2B364C] text-[#3C4049] dark:text-[#D5DAE4] hover:border-[#B88A44]'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {/* AI Correction Toggles */}
            <div className="space-y-2.5 pt-2 border-t border-[#EFECE4] dark:border-[#242E42]">
              {[
                {
                  label: 'AI Face Enhancement',
                  desc: 'CLAHE facial & local detail recovery',
                  checked: aiFaceEnhance,
                  onChange: setAiFaceEnhance,
                },
                {
                  label: 'Remove Blur & Noise',
                  desc: 'Calibrated median denoising',
                  checked: removeBlurNoise,
                  onChange: setRemoveBlurNoise,
                },
                {
                  label: 'Brightness, Contrast & Colours',
                  desc: 'Dynamic range normalization & gamma',
                  checked: autoColorContrast,
                  onChange: setAutoColorContrast,
                },
                {
                  label: 'Image Sharpening',
                  desc: 'Adaptive unsharp-mask edge crispness',
                  checked: sharpen,
                  onChange: setSharpen,
                },
              ].map((toggle) => (
                <label
                  key={toggle.label}
                  className="flex items-center justify-between gap-3 py-1 cursor-pointer select-none"
                >
                  <div>
                    <p className="text-xs font-medium text-[#181A1F] dark:text-[#F4F1EA]">
                      {toggle.label}
                    </p>
                    <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE]">
                      {toggle.desc}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(e) => toggle.onChange(e.target.checked)}
                    className="w-4 h-4 rounded border-[#D8D1C4] dark:border-[#2B364C] accent-[#1B315E] dark:accent-[#C69749] shrink-0"
                  />
                </label>
              ))}
            </div>

            <button
              type="button"
              disabled={!sourceMeta || isBusy}
              onClick={() => {
                if (sourceMeta) void runEnhancement(sourceMeta);
              }}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing Enhancement...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{result ? `Re-Enhance at ${resolution}` : `Enhance Photo (${resolution})`}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Preview & Before/After Workspace */}
        <div className="xl:col-span-7 space-y-5">
          {/* Progress Bar when Running */}
          {isBusy && (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1B315E] dark:text-[#C69749]" />
                  {stage === 'validating' && 'Fetching and validating image format...'}
                  {stage === 'analyzing' && 'Running AI Vision defect inspection...'}
                  {stage === 'upscaling' && `Upscaling to ${resolution}, denoising & sharpening...`}
                </span>
                <span className="font-mono tabular-nums text-[#8B6428] dark:text-[#C69749]">
                  {progressPct}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#EFECE4] dark:bg-[#171F2E] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#1B315E] to-[#C69749] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Before / After Comparison Viewer */}
          {result ? (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#EFECE4] dark:border-[#242E42] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#1B5E43] dark:text-[#5DC296]" />
                    <span>Before & After Comparison</span>
                  </h3>
                  <p className="text-[11px] font-mono text-[#575B66] dark:text-[#A6AEBE] tabular-nums mt-0.5">
                    {result.originalMeta.width}×{result.originalMeta.height} → {result.enhancedMeta.width}×{result.enhancedMeta.height} ({result.enhancedMeta.resolutionTier} · {result.enhancedMeta.format.toUpperCase()}) · {formatBytes(result.enhancedMeta.sizeBytes)} · {(result.processingMs / 1000).toFixed(1)}s
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadEnhanced()}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1B5E43] hover:bg-[#154A35] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Download {result.enhancedMeta.resolutionTier} Image</span>
                </button>
              </div>

              {/* Interactive Split Container */}
              <div className="p-4 bg-[#0B0F17]">
                <div
                  ref={compareContainerRef}
                  onPointerDown={(e) => {
                    setIsDraggingSlider(true);
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateSliderFromPointer(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (isDraggingSlider) updateSliderFromPointer(e.clientX);
                  }}
                  onPointerUp={() => setIsDraggingSlider(false)}
                  onPointerCancel={() => setIsDraggingSlider(false)}
                  className="relative w-full max-h-[480px] aspect-[4/3] mx-auto overflow-hidden rounded-lg border border-[#242E42] select-none touch-none cursor-ew-resize bg-[#121824] flex items-center justify-center"
                >
                  {/* Enhanced Layer (Bottom) */}
                  <img
                    src={result.enhancedDataUrl}
                    alt="Enhanced output"
                    className="w-full h-full object-contain pointer-events-none"
                  />

                  {/* Original Layer (Clipped Left) */}
                  <div
                    className="absolute inset-0 overflow-hidden pointer-events-none"
                    style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}
                  >
                    <img
                      src={result.originalDataUrl}
                      alt="Original source"
                      className="w-full h-full object-contain"
                    />
                  </div>

                  {/* Divider Line & Handle */}
                  <div
                    className="absolute inset-y-0 w-0.5 bg-[#F4F1EA] shadow-[0_0_8px_rgba(0,0,0,0.8)] pointer-events-none"
                    style={{ left: `${comparePosition}%` }}
                  >
                    <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#FAF8F4] text-[#181A1F] border border-[#C69749] shadow-lg flex items-center justify-center text-[11px] font-bold">
                      ↔
                    </div>
                  </div>

                  {/* Corner Labels */}
                  <span className="absolute top-3 left-3 px-2 py-1 rounded bg-[#0B0F17]/85 border border-white/15 text-[#F4F1EA] text-[11px] font-mono pointer-events-none">
                    BEFORE · {result.originalMeta.width}×{result.originalMeta.height}
                  </span>
                  <span className="absolute top-3 right-3 px-2 py-1 rounded bg-[#1B315E]/90 border border-[#C69749]/40 text-[#F4F1EA] text-[11px] font-mono pointer-events-none">
                    AFTER ({result.enhancedMeta.resolutionTier}) · {result.enhancedMeta.width}×{result.enhancedMeta.height}
                  </span>
                </div>

                {/* Accessible Range Scrubber */}
                <div className="mt-3 flex items-center gap-3 text-xs text-[#A6AEBE]">
                  <span className="font-mono text-[11px]">Before</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(comparePosition)}
                    onChange={(e) => setComparePosition(Number(e.target.value))}
                    aria-label="Before and after comparison position"
                    className="flex-1 accent-[#C69749]"
                  />
                  <span className="font-mono text-[11px]">After</span>
                </div>
              </div>

              {/* AI Diagnostic Summary */}
              <div className="p-5 grid sm:grid-cols-3 gap-4 border-t border-[#EFECE4] dark:border-[#242E42] text-xs">
                <div>
                  <p className="text-[#575B66] dark:text-[#A6AEBE]">Detected Subject</p>
                  <p className="font-semibold text-[#181A1F] dark:text-[#F4F1EA] mt-0.5">
                    {result.analysis.detectedSubject}
                  </p>
                  <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                    {result.analysis.hasFaces ? 'Portrait / faces detected · CLAHE active' : 'General scene optimization'}
                  </p>
                </div>
                <div>
                  <p className="text-[#575B66] dark:text-[#A6AEBE]">Quality Clarity Score</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#181A1F] dark:text-[#F4F1EA] mt-0.5">
                    {result.analysis.qualityScoreBefore} → <span className="text-[#1B5E43] dark:text-[#5DC296]">{result.analysis.qualityScoreAfterEstimate}</span> / 100
                  </p>
                  <p className="text-[11px] text-[#575B66] dark:text-[#A6AEBE] mt-0.5">
                    Defects: {result.analysis.issuesFound.join(', ')}
                  </p>
                </div>
                <div>
                  <p className="text-[#575B66] dark:text-[#A6AEBE]">Pipeline Summary</p>
                  <p className="text-[#3C4049] dark:text-[#D5DAE4] mt-0.5 leading-relaxed">
                    {result.analysis.enhancementsSummary}
                  </p>
                </div>
              </div>
            </div>
          ) : sourcePreviewUrl && sourceMeta ? (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#EFECE4] dark:border-[#242E42] flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                    Validated Source Preview
                  </h3>
                  <p className="text-[11px] font-mono text-[#575B66] dark:text-[#A6AEBE] tabular-nums">
                    {sourceMeta.width}×{sourceMeta.height} · {sourceMeta.format.toUpperCase()} · {formatBytes(sourceMeta.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void runEnhancement(sourceMeta)}
                  className="px-3.5 py-2 rounded-lg bg-[#1B315E] hover:bg-[#132446] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold"
                >
                  Enhance Now
                </button>
              </div>
              <div className="p-4 bg-[#0B0F17] flex items-center justify-center max-h-[440px]">
                <img
                  src={sourcePreviewUrl}
                  alt="Validated source preview"
                  className="max-h-[400px] w-auto object-contain rounded-lg border border-white/10"
                />
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-10 text-center space-y-3">
              <Sparkles className="w-9 h-9 mx-auto text-[#8B6428] dark:text-[#C69749]" />
              <h3 className="font-display text-base font-semibold text-[#181A1F] dark:text-[#F4F1EA]">
                Ready for Automatic Photo Restoration
              </h3>
              <p className="text-xs text-[#575B66] dark:text-[#A6AEBE] max-w-md mx-auto leading-relaxed">
                Paste an image URL on the left or upload a file from your device. Media Booster fetches and inspects your photo automatically, applies HD/2K/4K upscaling and sharpening, and displays an interactive Before & After slider for instant download.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
