import React, { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/modal';
import type { LearnerShowcaseCard } from '@/lib/skillpassportClient';
import { resolveGalleryMediaUrl } from '@/lib/mediaUrl';
import { ShowcaseImage } from './ShowcaseImage';

export interface ShowcaseDetailModalProps {
  card: LearnerShowcaseCard;
  onClose: () => void;
}

export const ShowcaseDetailModal: React.FC<ShowcaseDetailModalProps> = ({ card, onClose }) => {
  const [coverFailed, setCoverFailed] = useState(false);
  const [mediaRatio, setMediaRatio] = useState<number | null>(null);

  useEffect(() => {
    setCoverFailed(false);
  }, [card.cardId, card.coverImage]);

  useEffect(() => {
    setMediaRatio(null);
  }, [card.cardId, card.mediaUrl]);

  const isProject = card.contentType === 'project';
  const tags = isProject
    ? card.techStack
    : [card.issuer, card.category, card.level].filter((v): v is string => Boolean(v));
  const showTopCover = Boolean(card.coverImage) && !coverFailed;
  const exactFit =
    !(card.mediaKind === 'video' && card.mediaUrl) &&
    mediaRatio !== null &&
    mediaRatio <= 1.6;

  return (
    <Modal onClose={onClose} labelledBy="showcase-modal-title" closeLabel="Close preview">

        {showTopCover && (
          <div className="mb-6 overflow-hidden rounded-xl border border-slate-200">
            <img
              src={resolveGalleryMediaUrl(card.coverImage)}
              alt={`${card.title} cover`}
              loading="lazy"
              onError={() => setCoverFailed(true)}
              className="block h-auto w-full"
            />
          </div>
        )}

        <div className="flex flex-wrap items-stretch gap-7">
          <div className={`basis-80 grow ${exactFit ? 'self-start' : ''}`}>
            <div
              style={exactFit ? { aspectRatio: String(mediaRatio) } : undefined}
              className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-800 ${
                exactFit ? '' : 'aspect-video h-full'
              }`}
            >
              {card.mediaKind === 'video' && card.mediaUrl ? (
                <video
                  key={card.mediaUrl}
                  src={resolveGalleryMediaUrl(card.mediaUrl)}
                  controls
                  autoPlay
                  playsInline
                  className="absolute inset-0 h-full w-full bg-slate-950 object-contain"
                />
              ) : (
                <>
                  {card.mediaUrl && (
                    <img
                      src={resolveGalleryMediaUrl(card.mediaUrl)}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      className="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl brightness-75"
                    />
                  )}
                  <ShowcaseImage
                    src={card.mediaUrl}
                    alt={card.title}
                    fit="contain"
                    loading="lazy"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth && img.naturalHeight) {
                        setMediaRatio(img.naturalWidth / img.naturalHeight);
                      }
                    }}
                    className="absolute inset-0 h-full w-full"
                  />
                </>
              )}
            </div>
          </div>

          <div className="flex min-w-0 basis-72 grow flex-col">
            <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-700">
              {isProject ? 'Learner Project' : 'Learner Certificate'}
            </span>

            <h3
              id="showcase-modal-title"
              className="mt-3 pr-8 text-2xl font-bold text-slate-900"
            >
              {card.title}
            </h3>

            {!isProject && (card.issuer || card.issuedOn) && (
              <p className="mt-2 text-xs font-medium text-slate-500">
                {[
                  card.issuer ? `Issued by ${card.issuer}` : null,
                  card.issuedOn ? new Date(card.issuedOn).toLocaleDateString() : null,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            )}

            {tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {card.description && (
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {card.description}
              </p>
            )}
          </div>
        </div>
    </Modal>
  );
};
