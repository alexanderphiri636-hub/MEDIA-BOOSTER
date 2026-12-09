import {
  AlertCircle,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  XCircle,
} from 'lucide-react';
import { ServicePlatform } from '../types/mediaBooster';
import { SocialBrandLogo } from './SocialBrandLogos';

export function StatusText({ status }: { status: string }) {
  const s = status.toLowerCase();
  if (s === 'active' || s === 'approved' || s === 'completed' || s === 'credited' || s === 'resolved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span className="capitalize">{status.replace('_', ' ')}</span>
      </span>
    );
  }
  if (s === 'processing' || s === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
        <PlayCircle className="w-3.5 h-3.5 shrink-0" />
        <span className="capitalize">{status.replace('_', ' ')}</span>
      </span>
    );
  }
  if (s === 'pending' || s === 'open' || s === 'draft') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span className="capitalize">{status.replace('_', ' ')}</span>
      </span>
    );
  }
  if (s === 'paused') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
        <PauseCircle className="w-3.5 h-3.5 shrink-0" />
        <span className="capitalize">{status}</span>
      </span>
    );
  }
  if (s === 'rejected' || s === 'cancelled' || s === 'suspended') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span className="capitalize">{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span className="capitalize">{status}</span>
    </span>
  );
}

export function PlatformMark({
  platform,
  size = 'md',
}: {
  platform: ServicePlatform;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  return <SocialBrandLogo platform={platform} size={size} />;
}
