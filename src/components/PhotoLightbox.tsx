import { useEffect, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  EditorialPortraitVisual,
  isMonogramImageUrl,
  parseMonogramValue,
} from './EditorialPortraitVisual';
import type { FaceEntity } from '../types';

interface PhotoLightboxProps {
  entry: FaceEntity | null;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function PhotoLightbox({
  entry,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
}: PhotoLightboxProps) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!entry) return;
    requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev) {
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext) {
        onNext();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [entry, hasPrev, hasNext, onPrev, onNext, onClose]);

  if (!entry) return null;

  const isMonogram = isMonogramImageUrl(entry.image_public_url);
  const accessibleAlt = isMonogram
    ? `Monogram portrait for ${parseMonogramValue(entry.image_public_url).title}`
    : entry.blob_name;

  const handleTrapKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !modalRef.current) return;
    const focusables = modalRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Zoomed view of ${accessibleAlt}`}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0C1611]/92 backdrop-blur-md p-4 sm:p-8"
      onClick={onClose}
    >
      <motion.div
        ref={modalRef}
        onKeyDown={handleTrapKeyDown}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl rounded-2xl border border-[#2F4D3E] bg-[#14231B] text-[#FAF7F2] overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#253D31]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-semibold truncate">
              {entry.blob_name}
            </h2>
            <p className="font-mono-tabular text-xs text-[#A4B3AA] truncate">
              Uploaded {entry.timestamp}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close zoomed photo"
            className="p-2.5 rounded-lg bg-[#1F3429] hover:bg-[#A62626] text-[#FAF7F2] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C97D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative bg-[#0B1410] flex items-center justify-center max-h-[68vh] min-h-[300px] p-4">
          {isMonogram ? (
            <EditorialPortraitVisual value={entry.image_public_url} variant="lightbox" />
          ) : (
            <img
              src={entry.image_public_url}
              alt={accessibleAlt}
              referrerPolicy="no-referrer"
              className="max-h-[62vh] max-w-full object-contain rounded-lg"
            />
          )}

          {hasPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-[#14231B]/85 hover:bg-[#1E4D3B] text-[#FAF7F2] border border-[#2F4D3E] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {hasNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-[#14231B]/85 hover:bg-[#1E4D3B] text-[#FAF7F2] border border-[#2F4D3E] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#253D31] flex flex-wrap items-center justify-between gap-3 text-sm">
          <div>
            <span className="text-[#B8C4BC]">Joy Likelihood for Face: </span>
            <span className="font-semibold text-[#F2C97D]">{entry.joy}</span>
            <span className="text-[#8FA899] mx-2" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-xs text-[#B8C4BC]">
              {entry.faceCount} {entry.faceCount === 1 ? 'face' : 'faces'} detected
            </span>
          </div>
          <p className="text-xs text-[#C5BEB3]">{entry.observation}</p>
        </div>
      </motion.div>
    </div>
  );
}
