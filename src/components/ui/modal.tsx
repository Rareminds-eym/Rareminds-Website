import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ModalProps {
  open?: boolean;
  onClose: () => void;
  labelledBy?: string;
  closeLabel?: string;
  overlayClassName?: string;
  contentClassName?: string;
  children: React.ReactNode;
}

/**
 * Shared accessible modal dialog with backdrop dismissal, Escape handling,
 * and body scroll locking while open.
 */
export const Modal: React.FC<ModalProps> = ({
  open = true,
  onClose,
  labelledBy,
  closeLabel = "Close dialog",
  overlayClassName,
  contentClassName,
  children,
}) => {
  const onCloseRef = React.useRef(onClose);

  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm",
        overlayClassName,
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={() => onCloseRef.current()}
    >
      <div
        className={cn(
          "relative max-h-showcase-modal w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl md:p-8",
          contentClassName,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onCloseRef.current()}
          aria-label={closeLabel}
          className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-600 shadow-sm transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>

        {children}
      </div>
    </div>
  );
};
