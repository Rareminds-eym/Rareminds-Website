import { supabase } from '../lib/supabaseClient';
import type { CompanySettings } from '../types/companySettings';
import { normalizeCompanySettings } from '../constants/companySettings';

const BASE_COMPANY_SETTINGS_SELECT = 'office_address, city, state, pincode, logo_url';
const COMPANY_SETTINGS_SELECT = `${BASE_COMPANY_SETTINGS_SELECT}, registered_address`;
const UNDEFINED_COLUMN = '42703';

// Remembered for the session so the 60s polling does not repeat the failing query or the warning.
let registeredAddressColumnMissing = false;

function fetchCompanySettings(columns: string) {
  return supabase
    .from('company_settings')
    .select(columns)
    .limit(1)
    .maybeSingle<Record<string, unknown>>();
}

export async function getCompanySettings(): Promise<CompanySettings> {
  let { data, error } = await fetchCompanySettings(
    registeredAddressColumnMissing ? BASE_COMPANY_SETTINGS_SELECT : COMPANY_SETTINGS_SELECT
  );

  // If the registered_address migration has not run yet, keep the saved address and logo;
  // normalizeCompanySettings then uses the default registered address.
  // Any other missing column is still reported as an error below.
  if (
    !registeredAddressColumnMissing &&
    error?.code === UNDEFINED_COLUMN &&
    /registered_address/.test(error.message ?? '')
  ) {
    registeredAddressColumnMissing = true;
    console.warn('company_settings.registered_address is missing; loading settings without it.');
    ({ data, error } = await fetchCompanySettings(BASE_COMPANY_SETTINGS_SELECT));
  }

  if (error) {
    console.error('Error fetching company settings:', error);
    const detail = error.message ? ` ${error.message}` : '';

    const tableMissing =
      error.code === '42P01' ||
      (/company_settings/i.test(error.message ?? '') &&
        /does not exist|not found|schema cache/i.test(error.message ?? ''));

    if (tableMissing) {
      throw new Error(`Company settings database table is missing.${detail}`);
    }

    throw new Error(`Unable to load company settings from Supabase.${detail}`);
  }

  return normalizeCompanySettings(data);
}
