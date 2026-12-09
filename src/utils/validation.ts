export const LIMITS = {
  DISPLAY_NAME_MAX: 80,
  SERVICE_NAME_MAX: 120,
  SERVICE_DESC_MAX: 600,
  CAMPAIGN_TITLE_MAX: 120,
  URL_MAX: 512,
  REGION_MAX: 80,
  NOTES_MAX: 400,
  SUBJECT_MAX: 140,
  TICKET_MSG_MAX: 1500,
  ANNOUNCEMENT_MAX: 300,
};

export function sanitizeText(value: string, maxLength: number): string {
  return value.replace(/[<>]/g, '').trim().slice(0, maxLength);
}

export function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function maskAccountInput(raw: string): string {
  const cleaned = raw.replace(/\s+/g, '').trim();
  if (!cleaned) return '****';
  if (cleaned.length <= 4) return `**** ${cleaned}`;
  return `•••• ${cleaned.slice(-4)}`;
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function generateReferenceCode(prefix = 'MB'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${prefix}-${code}`;
}
