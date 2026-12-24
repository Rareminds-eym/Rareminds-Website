import type { CompanySettings } from '../types/companySettings';

// Approved office details from the original company-settings seed (ee2b10f).
// Keep the bundled logo available even when the settings service is unavailable.
// The registered office is optional and has no fallback: empty values mean it is not set and is not shown.
export const DEFAULT_COMPANY_SETTINGS = {
  office_address: '#143, 10th Cross Road, Binnamangala, Stage 1, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
  logo_url: '/RareMinds-ISO-Logo.webp',
  registered_address: '',
  registered_city: '',
  registered_state: '',
  registered_pincode: '',
} satisfies Readonly<CompanySettings>;

export const COMPANY_SETTINGS_QUERY_KEY = ['company-settings'] as const;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function validLogoUrl(value: string): boolean {
  // Accept same-origin paths, but never protocol-relative external URLs.
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
    return true;
  }
  try {
    return ['https:', 'http:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export function normalizeCompanySettings(data: Record<string, unknown> | null): CompanySettings {
  const office_address = text(data?.office_address);
  const city = text(data?.city);
  const state = text(data?.state);
  const pincode = text(data?.pincode);
  const logo_url = text(data?.logo_url);
  const registered_address = text(data?.registered_address);
  const registered_city = text(data?.registered_city);
  const registered_state = text(data?.registered_state);
  const registered_pincode = text(data?.registered_pincode);
  const address = office_address && city && state && /^\d{6}$/.test(pincode)
    ? { office_address, city, state, pincode }
    : DEFAULT_COMPANY_SETTINGS;
  const registeredIsSet =
    registered_address && registered_city && registered_state && /^\d{6}$/.test(registered_pincode);

  // A missing or broken logo must not discard a valid address, or vice versa.
  // The current office falls back to the approved address as a whole.
  // The registered office is all or nothing: if any part is missing or invalid, it is not set.
  return {
    office_address: address.office_address,
    city: address.city,
    state: address.state,
    pincode: address.pincode,
    logo_url: validLogoUrl(logo_url) ? logo_url : DEFAULT_COMPANY_SETTINGS.logo_url,
    registered_address: registeredIsSet ? registered_address : '',
    registered_city: registeredIsSet ? registered_city : '',
    registered_state: registeredIsSet ? registered_state : '',
    registered_pincode: registeredIsSet ? registered_pincode : '',
  };
}

export const formatCompanyAddressLine = (
  settings: { city: string; state: string; pincode: string }
) => `${settings.city}, ${settings.state} - ${settings.pincode}`;

export const hasRegisteredAddress = (settings: { registered_address: string }) =>
  settings.registered_address !== '';

export const formatRegisteredAddressLine = (
  settings: { registered_city: string; registered_state: string; registered_pincode: string }
) => formatCompanyAddressLine({
  city: settings.registered_city,
  state: settings.registered_state,
  pincode: settings.registered_pincode,
});
