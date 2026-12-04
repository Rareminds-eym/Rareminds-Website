import { useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";
import { useCompanySettings } from "../../hooks/useCompanySettings";
import { DEFAULT_COMPANY_SETTINGS } from "../../constants/companySettings";

export interface BrandLogoProps {
  /** Extra classes on the logo <img> (default "w-40 h-auto sm:w-64"). */
  logoClassName?: string;
  /** Extra classes appended to the wrapping <Link>. */
  linkClassName?: string;
  /** Wordmark text shown next to the icon; pass "" to hide. */
  brandName?: string;
  /** Alt text for the logo image. */
  alt?: string;
  /** Link destination (default "/"). */
  to?: string;
}

/**
 * Reusable brand lockup: logo icon + wordmark wrapped in a Router <Link>.
 * Used across all header variants so the brand is defined in one place.
 */
export default function BrandLogo({
  logoClassName,
  linkClassName,
  brandName = "RareMinds",
  alt = "Rareminds Logo",
  to = "/",
}: BrandLogoProps) {
  const { settings } = useCompanySettings();
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const configuredLogo = settings.logo_url || DEFAULT_COMPANY_SETTINGS.logo_url;
  const logoUrl = failedLogoUrl === configuredLogo
    ? DEFAULT_COMPANY_SETTINGS.logo_url
    : configuredLogo;

  return (
    <Link
      to={to}
      aria-label={brandName ? undefined : alt}
      className={cn("flex items-center gap-2 text-xl font-bold", linkClassName)}
    >
      <img
        src={logoUrl}
        alt={alt}
        width="256"
        height="76"
        className={cn("w-40 h-auto sm:w-64 aspect-[4258/1263]", logoClassName)}
        decoding="async"
        fetchPriority="high"
        onError={() => setFailedLogoUrl(configuredLogo)}
      />
      {brandName && <span className="text-xl font-bold">{brandName}</span>}
    </Link>
  );
}
