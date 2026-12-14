"use client";

// COPY of minty-web/components/ui/ModalFrame.tsx (here 2026-11-17, from minty-payment-request-web's copy) - lifted into
// @minty/shared at Part 3 step 4; change every copy (minty-web, minty-payment-request-web, here).

/**
 * Every portal modal's frame: the page blurred behind a pale backdrop, and one card over it.
 * Escape closes it through `onDismiss` (a click on the backdrop never does - the user, 2026-12-14) - unless `busy`, when nothing
 * closes it, because what the card is doing (a charge, a move) must not be abandoned mid-way.
 *
 * Extracted from `ConfirmDialog` (Figma 04-G / section 06) so a modal without a Minty in the
 * corner is the same modal rather than a second copy of the backdrop and the keyboard handling.
 * `className` dresses the card. (The billing-account dialogs are not on it: they are
 * onboarding's sheet - `AccountSheet` - whose scrim scrolls with a tall card form.)
 */

import { useEffect, type ReactNode } from "react";

export function ModalFrame({
  labelledBy,
  busy,
  onDismiss,
  className,
  children,
}: {
  /** The id of the heading that names the dialog. */
  labelledBy: string;
  busy: boolean;
  onDismiss: () => void;
  className: string;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onDismiss]);

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
      <div aria-hidden="true" className="absolute inset-0 bg-flask-white/60 backdrop-blur-[3px]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`relative w-full ${className}`}
      >
        {children}
      </div>
    </div>
  );
}
