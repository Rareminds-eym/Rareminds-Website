import React, { useEffect, useState } from 'react';
import { SHOWCASE_AVATAR_TONES } from '@/constants/learnerShowcase';
import { resolveGalleryMediaUrl } from '@/lib/mediaUrl';

function getAvatarTone(seed: string): string {
  const sum = Array.from(seed || 'L').reduce(
    (acc, ch) => acc + (ch.codePointAt(0) ?? 0),
    0,
  );
  return SHOWCASE_AVATAR_TONES[sum % SHOWCASE_AVATAR_TONES.length];
}

export interface LearnerAvatarBadgeProps {
  avatarUrl: string | null;
  initials: string;
  label: string | null;
}

export const LearnerAvatarBadge: React.FC<LearnerAvatarBadgeProps> = ({
  avatarUrl,
  initials,
  label,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const showImg = Boolean(avatarUrl) && !imgFailed;
  const tone = getAvatarTone(label || initials);

  return (
    <span
      aria-hidden={showImg ? undefined : true}
      title={label || undefined}
      className={`pointer-events-none absolute left-4 top-4 z-10 flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border text-xs font-semibold tracking-wide shadow-md ${
        showImg ? 'border-white/80 bg-white' : tone
      }`}
    >
      {showImg && avatarUrl ? (
        <img
          src={resolveGalleryMediaUrl(avatarUrl)}
          alt={label ? `${label} profile` : 'Learner profile'}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
};
