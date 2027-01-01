
import React from 'react';
import { Film, Play } from 'lucide-react';
import type { LearnerShowcaseCard } from '@/lib/skillpassportClient';
import { resolveGalleryMediaUrl } from '@/lib/mediaUrl';
import { LearnerAvatarBadge } from './LearnerAvatarBadge';
import { ShowcaseImage } from './ShowcaseImage';

export interface ShowcaseCardSlideProps {
  card: LearnerShowcaseCard;
  onSelect: (card: LearnerShowcaseCard) => void;
}

export const ShowcaseCardSlide = React.memo(
  React.forwardRef<HTMLDivElement, ShowcaseCardSlideProps>(({ card, onSelect }, ref) => (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`Open ${card.title}`}
      onClick={() => onSelect(card)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(card);
        }
      }}
      className="ls-card absolute left-1/2 top-1/2 cursor-pointer overflow-hidden rounded-2xl border border-white/80 bg-gradient-to-br from-slate-50 to-slate-200 shadow-[0_8px_16px_-14px_rgba(0,0,0,0.35)] outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
    >
      {card.mediaKind === 'video' && card.mediaUrl ? (
        <video
          src={`${resolveGalleryMediaUrl(card.mediaUrl)}${card.coverImage ? '' : '#t=1'}`}
          poster={card.coverImage ? resolveGalleryMediaUrl(card.coverImage) : undefined}
          muted
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full bg-slate-950 object-cover"
        />
      ) : (
        <>
          <ShowcaseImage
            src={card.mediaUrl}
            alt={card.title}
            fit="cover"
            loading="eager"
            className="absolute inset-0 h-full w-full"
          />
        </>
      )}

      <LearnerAvatarBadge
        avatarUrl={card.learnerAvatar}
        label={card.learnerName}
      />

      {card.mediaKind === 'video' && card.mediaUrl && (
        <>
          <span className="pointer-events-none absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/70 text-white">
            <Film className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg">
              <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden="true" />
            </span>
          </span>
        </>
      )}
    </div>
  )),
);

ShowcaseCardSlide.displayName = 'ShowcaseCardSlide';