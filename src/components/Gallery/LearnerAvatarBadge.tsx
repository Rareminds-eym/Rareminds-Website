import React, { useEffect, useState } from 'react';
import { resolveGalleryMediaUrl } from '@/lib/mediaUrl';

export interface LearnerAvatarBadgeProps {
  avatarUrl: string | null;
  label: string | null;
}

export const LearnerAvatarBadge: React.FC<LearnerAvatarBadgeProps> = ({
  avatarUrl,
  label,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  if (!avatarUrl || imgFailed) {
    return null;
  }

  return (
    <span
      title={label || undefined}
      className="pointer-events-none absolute left-4 top-4 z-10 flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/80 bg-white shadow-md"
    >
      <img
        src={resolveGalleryMediaUrl(avatarUrl)}
        alt={label ? `${label} profile` : 'Learner profile'}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  );
};
