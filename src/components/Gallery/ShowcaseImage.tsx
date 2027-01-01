import React, { useEffect, useState } from 'react';
import FALLBACK_IMAGE from '@/assets/RMLogo.webp';
import { resolveGalleryMediaUrl } from '@/lib/mediaUrl';

export interface ShowcaseImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fit?: 'cover' | 'contain';
  onLoad?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
  loading?: 'lazy' | 'eager';
}

export const ShowcaseImage: React.FC<ShowcaseImageProps> = ({
  src,
  alt,
  className = 'h-full w-full',
  fit = 'cover',
  onLoad,
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);

  const resolvedSrc = resolveGalleryMediaUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  const effectiveSrc = !resolvedSrc || failed ? FALLBACK_IMAGE : resolvedSrc;
  const isFallback = effectiveSrc === FALLBACK_IMAGE;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      onLoad={onLoad}
      onError={() => {
        if (!failed) setFailed(true);
      }}
      className={`${className} ${
        isFallback
          ? 'bg-slate-50 object-contain p-5'
          : fit === 'contain'
            ? 'object-contain'
            : 'object-cover'
      }`}
    />
  );
};
