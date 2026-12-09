import { useQuery } from '@tanstack/react-query';
import { getCompanySettings } from '../services/companySettingsService';
import { COMPANY_SETTINGS_QUERY_KEY, DEFAULT_COMPANY_SETTINGS } from '../constants/companySettings';

export function useCompanySettings() {
  const query = useQuery({
    queryKey: COMPANY_SETTINGS_QUERY_KEY,
    queryFn: getCompanySettings,
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchOnMount: true,
  });

  const errorMessage = query.error instanceof Error
    ? query.error.message
    : query.error
      ? 'Unable to load company settings.'
      : null;

  return {
    ...query,
    settings: query.data ?? DEFAULT_COMPANY_SETTINGS,
    errorMessage,
  };
}
