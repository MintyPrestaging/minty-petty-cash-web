"use client";

import { useEffect, useState } from "react";

import { useToast } from "@/components/flask/Toasts";
import { ApiError, pettyCashFetch } from "@/lib/apiClient";
import {
  receiptsNotUploadedTitle,
  uploadAgainOutcome,
  uploadReceiptsAgain,
  type PublishingStatus,
} from "@/lib/publish";

const UNREACHABLE = "We couldn't reach Petty Cash. Check your connection, then try again.";

/**
 * "Published, but 1 receipt didn't upload" with **Upload again** (2026-12-29, the user: "Match
 * Payment Request" - a bill reads "Published, but 1 attachment didn't upload to Xero.", one amber
 * strip with its button on the same line, `PaymentRequestDetailBody.tsx`). A published report
 * whose receipts Xero didn't take keeps them on its rows with no Xero id
 * (minty-petty-cash-api `services/receipt_resend.py`); the publish itself stands.
 *
 * `count` comes with the Daily Report (its view); without it (the Submitted page)
 * the notice reads the publish status once. Upload again (`POST .../receipts/upload-again`, the
 * publish right - `canUpload`) waits for the send to end, then says how it went and calls `onDone`
 * so the page reads the report again. Nothing shows while nothing is missing.
 */
export function MissingReceipts({
  reportId,
  count,
  canUpload,
  onDone,
  className = "mb-6",
}: {
  reportId: string;
  count?: number;
  canUpload: boolean;
  onDone: () => void;
  className?: string;
}) {
  const toast = useToast();
  const [read, setRead] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (count !== undefined) return;
    let live = true;
    pettyCashFetch<PublishingStatus>(`/reports/${encodeURIComponent(reportId)}/publishing-status`)
      .then((status) => {
        if (live) setRead(status.missing_receipts ?? 0);
      })
      // the page stands without it: the report's History lists each receipt that didn't upload
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [reportId, count]);

  const missing = count ?? read ?? 0;
  if (missing <= 0) return null;

  async function uploadAgain() {
    setBusy(true);
    try {
      const left = await uploadReceiptsAgain(reportId);
      const outcome = uploadAgainOutcome(left);
      toast(outcome.message, outcome.tone);
      setRead(left);
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      toast(err instanceof ApiError ? err.message : UNREACHABLE, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="status"
      className={`${className} flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[8px] bg-flask-amber-bg px-4 py-3 text-left text-sm text-flask-amber-ink`}
    >
      <p className="min-w-0 flex-1 basis-56">{receiptsNotUploadedTitle(missing)}</p>
      {canUpload ? (
        <button
          type="button"
          onClick={() => void uploadAgain()}
          disabled={busy}
          className="inline-flex min-h-11 items-center justify-center rounded-flask-lg border border-flask-gray-300 bg-flask-white px-4 py-2 text-sm font-medium text-flask-gray-900 transition-colors hover:bg-flask-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Uploading…" : "Upload again"}
        </button>
      ) : null}
    </div>
  );
}
