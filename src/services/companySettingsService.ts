import { supabase } from '../lib/supabaseClient';
import type { CompanySettings } from '../types/companySettings';
import { normalizeCompanySettings } from '../constants/companySettings';

const COMPANY_SETTINGS_SELECT =
  'office_address, city, state, pincode, logo_url, registered_address, registered_city, registered_state, registered_pincode';

export async function getCompanySettings(): Promise<CompanySettings> {
  const { data, error } = await supabase
    .from('company_settings')
    .select(COMPANY_SETTINGS_SELECT)
    .limit(1)
    .maybeSingle<Record<string, unknown>>();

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
