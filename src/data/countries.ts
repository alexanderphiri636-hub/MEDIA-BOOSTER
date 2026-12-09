import { PaymentMethod } from '../types/mediaBooster';

export interface CountryPaymentConfig {
  code: string;
  name: string;
  currency: string;
  exchangeRateToUsd: number;
  phonePrefix: string;
  availableMethods: {
    method: PaymentMethod;
    label: string;
    instructions: string;
    processingTime: string;
    accountPlaceholder: string;
  }[];
}

export const COUNTRY_CONFIGS: CountryPaymentConfig[] = [
  {
    code: 'ZM',
    name: 'Zambia',
    currency: 'ZMW',
    exchangeRateToUsd: 26.5,
    phonePrefix: '+260',
    availableMethods: [
      {
        method: 'MTN Mobile Money',
        label: 'MTN MoMo (Zambia)',
        instructions: 'Approve the MTN MoMo USSD prompt on your registered handset or send via Merchant Code MB-ZM-402.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+260 96 XXX XXXX',
      },
      {
        method: 'Airtel Money',
        label: 'Airtel Money (Zambia)',
        instructions: 'Confirm the Airtel Money PIN prompt on your device using your reference code.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+260 97 XXX XXXX',
      },
      {
        method: 'Bank Transfer',
        label: 'Zanaco / FNB / Stanbic EFT',
        instructions: 'Transfer to Media Booster Treasury Clearing Account and attach your transaction reference.',
        processingTime: '1 – 4 hours',
        accountPlaceholder: 'Bank Account / IBAN ending',
      },
      {
        method: 'Card Payment',
        label: 'Visa / Mastercard (3DS)',
        instructions: 'Authorized 3D-Secure card settlement in ZMW or USD.',
        processingTime: 'Instant',
        accountPlaceholder: 'Last 4 digits of card',
      },
    ],
  },
  {
    code: 'KE',
    name: 'Kenya',
    currency: 'KES',
    exchangeRateToUsd: 129.0,
    phonePrefix: '+254',
    availableMethods: [
      {
        method: 'Mobile Money',
        label: 'M-Pesa Express / Paybill',
        instructions: 'Paybill 522533 · Account MEDIA-KE or accept the STK Push prompt on your phone.',
        processingTime: 'Instant – 3 mins',
        accountPlaceholder: '+254 7XX XXX XXX',
      },
      {
        method: 'Airtel Money',
        label: 'Airtel Money Kenya',
        instructions: 'Send via Airtel Money Merchant Till MB-KE-118 and enter your reference.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+254 73X XXX XXX',
      },
      {
        method: 'Bank Transfer',
        label: 'PesaLink / KCB / Equity Bank',
        instructions: 'Instant PesaLink transfer to Media Booster East Africa Settlement.',
        processingTime: '15 – 60 mins',
        accountPlaceholder: 'Account last 4 digits',
      },
      {
        method: 'Card Payment',
        label: 'Visa / Mastercard',
        instructions: 'Tokenized 3DS card checkout with KES auto-conversion.',
        processingTime: 'Instant',
        accountPlaceholder: 'Last 4 digits of card',
      },
    ],
  },
  {
    code: 'NG',
    name: 'Nigeria',
    currency: 'NGN',
    exchangeRateToUsd: 1580.0,
    phonePrefix: '+234',
    availableMethods: [
      {
        method: 'Bank Transfer',
        label: 'NIP Instant Bank Transfer',
        instructions: 'Transfer via GTBank, Zenith, Access, or Kuda using your unique payment reference.',
        processingTime: 'Instant – 10 mins',
        accountPlaceholder: 'NUBAN Account last 4 digits',
      },
      {
        method: 'Card Payment',
        label: 'Verve / Visa / Mastercard',
        instructions: '3D-Secure Naira & USD card settlement.',
        processingTime: 'Instant',
        accountPlaceholder: 'Last 4 digits of card',
      },
      {
        method: 'Mobile Money',
        label: 'OPay / PalmPay / Paga Wallet',
        instructions: 'Authorize transfer from your Nigerian mobile wallet.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+234 8XX XXX XXXX',
      },
    ],
  },
  {
    code: 'GH',
    name: 'Ghana',
    currency: 'GHS',
    exchangeRateToUsd: 15.6,
    phonePrefix: '+233',
    availableMethods: [
      {
        method: 'MTN Mobile Money',
        label: 'MTN MoMo (Ghana)',
        instructions: 'Approve the MTN MoMo prompt via *170# My Approvals with your reference code.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+233 24 XXX XXXX',
      },
      {
        method: 'Airtel Money',
        label: 'AT Money (AirtelTigo)',
        instructions: 'Confirm AT Money transfer using Merchant ID MB-GH-809.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+233 27 XXX XXXX',
      },
      {
        method: 'Bank Transfer',
        label: 'GhIPSS Instant Pay / Ecobank',
        instructions: 'Local bank transfer in GHS with reference verification.',
        processingTime: '30 – 90 mins',
        accountPlaceholder: 'Account last 4 digits',
      },
      {
        method: 'Card Payment',
        label: 'Visa / Mastercard',
        instructions: 'Secure 3DS card processing.',
        processingTime: 'Instant',
        accountPlaceholder: 'Last 4 digits of card',
      },
    ],
  },
  {
    code: 'UG',
    name: 'Uganda',
    currency: 'UGX',
    exchangeRateToUsd: 3680.0,
    phonePrefix: '+256',
    availableMethods: [
      {
        method: 'MTN Mobile Money',
        label: 'MTN MoMo (Uganda)',
        instructions: 'Dial *165# or approve the MoMo push notification for Media Booster.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+256 77X XXX XXX',
      },
      {
        method: 'Airtel Money',
        label: 'Airtel Money Uganda',
        instructions: 'Approve Airtel Money Merchant Code MB-UG-214.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+256 75X XXX XXX',
      },
      {
        method: 'Bank Transfer',
        label: 'Stanbic / Centenary EFT',
        instructions: 'Standard EFT transfer in UGX.',
        processingTime: '1 – 4 hours',
        accountPlaceholder: 'Account last 4 digits',
      },
      {
        method: 'Card Payment',
        label: 'Visa / Mastercard',
        instructions: '3DS card checkout.',
        processingTime: 'Instant',
        accountPlaceholder: 'Last 4 digits of card',
      },
    ],
  },
  {
    code: 'ZA',
    name: 'South Africa',
    currency: 'ZAR',
    exchangeRateToUsd: 18.2,
    phonePrefix: '+27',
    availableMethods: [
      {
        method: 'Bank Transfer',
        label: 'PayShap / Instant EFT (FNB, Capitec, Nedbank)',
        instructions: 'Instant EFT settlement with your unique reference code.',
        processingTime: 'Instant – 15 mins',
        accountPlaceholder: 'Account last 4 digits',
      },
      {
        method: 'Card Payment',
        label: 'Visa / Mastercard / Amex',
        instructions: '3D-Secure card processing in ZAR.',
        processingTime: 'Instant',
        accountPlaceholder: 'Last 4 digits of card',
      },
      {
        method: 'Mobile Money',
        label: 'SnapScan / Zapper Mobile Wallet',
        instructions: 'Scan or authorize mobile wallet payment.',
        processingTime: 'Instant',
        accountPlaceholder: '+27 8X XXX XXXX',
      },
    ],
  },
  {
    code: 'TZ',
    name: 'Tanzania',
    currency: 'TZS',
    exchangeRateToUsd: 2640.0,
    phonePrefix: '+255',
    availableMethods: [
      {
        method: 'Airtel Money',
        label: 'Airtel Money Tanzania',
        instructions: 'Pay via Lipa Namba 449012 with your Media Booster reference.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+255 78X XXX XXX',
      },
      {
        method: 'Mobile Money',
        label: 'M-Pesa / Mixx by Yas',
        instructions: 'Authorize mobile money transfer in TZS.',
        processingTime: 'Instant – 5 mins',
        accountPlaceholder: '+255 75X XXX XXX',
      },
      {
        method: 'Bank Transfer',
        label: 'CRDB / NMB Bank Transfer',
        instructions: 'Local TISS bank transfer.',
        processingTime: '1 – 4 hours',
        accountPlaceholder: 'Account last 4 digits',
      },
      {
        method: 'Card Payment',
        label: 'Visa / Mastercard',
        instructions: '3DS card settlement.',
        processingTime: 'Instant',
        accountPlaceholder: 'Last 4 digits of card',
      },
    ],
  },
  {
    code: 'US',
    name: 'International (USD)',
    currency: 'USD',
    exchangeRateToUsd: 1.0,
    phonePrefix: '+1',
    availableMethods: [
      {
        method: 'Card Payment',
        label: 'Visa / Mastercard / Amex',
        instructions: 'Encrypted 3D-Secure card settlement in USD.',
        processingTime: 'Instant',
        accountPlaceholder: 'Last 4 digits of card',
      },
      {
        method: 'Bank Transfer',
        label: 'ACH / SWIFT Wire Transfer',
        instructions: 'International wire settlement with reference tracking.',
        processingTime: '1 – 2 business days',
        accountPlaceholder: 'Account last 4 digits',
      },
    ],
  },
];

export function getCountryConfig(code: string): CountryPaymentConfig {
  return COUNTRY_CONFIGS.find((c) => c.code === code) ?? COUNTRY_CONFIGS[0];
}

export function formatCurrency(amountUsd: number, countryCode?: string): string {
  const safeAmount = Number.isFinite(amountUsd) ? amountUsd : 0;
  if (!countryCode || countryCode === 'US') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  }
  const cfg = getCountryConfig(countryCode);
  const local = safeAmount * cfg.exchangeRateToUsd;
  return `${cfg.currency} ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: cfg.exchangeRateToUsd > 100 ? 0 : 2,
    maximumFractionDigits: cfg.exchangeRateToUsd > 100 ? 0 : 2,
  }).format(local)}`;
}

export function formatUsd(amountUsd: number): string {
  const safeAmount = Number.isFinite(amountUsd) ? amountUsd : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);
}
