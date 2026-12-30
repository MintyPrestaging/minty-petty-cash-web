"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useToast } from "@/components/flask/Toasts";
import { QuestionDialog } from "@/components/ui/QuestionDialog";
import { ApiError, pettyCashFetch } from "@/lib/apiClient";
import { reportHref } from "@/lib/companyPages";
import type { OpeningPage } from "@/lib/opening";

const UNREACHABLE = "We couldn't reach Petty Cash. Check your connection, then reload the page.";
export const CANCEL_EDIT_QUESTION = "The report goes back to Published, as it is in Xero.";
export const CANCELLED = "No changes, so the report stays Published.";

type Cancelled = { report_id: string; transaction_date: string; status: string; next: "summary" };

/**
 * "Cancel edit" (red, the danger role; the user, 2026-12-30) under a wizard step's Save & Exit (Ending: under Finish Daily Report) on a report
 * reopened from Xero (the API's `draft.reopened_published`; owner, 2026-12-29; placed below the
 * step's buttons by the user, 2026-12-30). Nothing on any other draft. The steps save as they go,
 * so the API puts the report back to Published only while nothing has changed since the reopen;
 * otherwise its 409 ("You've changed this report. Submit it to keep the changes.") is said in a
 * toast and the draft stays. A published report submitted again unchanged stays Published too
 * (petty-cash-api's `reopen_snapshot`), so this is only the way out without finishing the steps.
 */
export function CancelEdit({
  draft,
  entityId,
  entityName,
}: {
  draft: OpeningPage["draft"];
  entityId: string;
  entityName: string;
}) {
  const toast = useToast();
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function cancel() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      await pettyCashFetch<Cancelled>(`/reports/${encodeURIComponent(draft.id)}/cancel-edit`, {
        method: "POST",
      });
      toast(CANCELLED, "success");
      router.push(reportHref(entityId, entityName, draft.id, "summary"));
    } catch (err) {
      setBusy(false);
      setAsking(false);
      if (err instanceof ApiError && err.status === 401) return;
      toast(err instanceof ApiError ? err.message : UNREACHABLE, "error");
    }
  }

  if (draft?.status !== "draft" || !draft.reopened_published) return null;
  return (
    <>
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="flex min-h-[40px] items-center justify-center px-4 py-2 text-sm font-medium text-flask-danger-ink transition-colors hover:text-flask-danger-ink/80"
        >
          <span>Cancel edit</span>
        </button>
      </div>
      {asking ? (
        <QuestionDialog
          title="Cancel edit?"
          image="dont"
          entityName={entityName}
          busy={busy}
          confirmLabel="Cancel edit"
          backLabel="Keep editing"
          onConfirm={() => void cancel()}
          onBack={() => setAsking(false)}
          onDismiss={() => setAsking(false)}
        >
          <p>{CANCEL_EDIT_QUESTION}</p>
        </QuestionDialog>
      ) : null}
    </>
  );
}
