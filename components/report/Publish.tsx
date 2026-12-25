"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { PublishingOverlay } from "@minty/shared/ui";

import { useToast } from "@/components/flask/Toasts";
import { QuestionDialog } from "@/components/ui/QuestionDialog";
import { reportHistoryHref } from "@/lib/history";
import {
  PUBLISH_WORDS,
  publishingLabel,
  republishedBefore,
  restoredSentence,
  runPublish,
  type PublishEnd,
  type SystemAccountLine,
} from "@/lib/publish";
import { settingsHref, settingsTabUrl } from "@/lib/settings";

/** Where the publish was started: Flask's two pages word their modal and their toasts differently. */
export type PublishPlace = "submitted" | "history";

/**
 * A publish asked for: straight away, or after the republish confirm (`inXero`: say it was
 * published before - in Xero, or edited since - and `publishedAt` when, owner 2026-12-01).
 */
export type PublishAsk = {
  reportId: string;
  confirm: null | { inXero: boolean; publishedAt: string | null };
};

/** A partly published report re-sent from history: only what failed goes (2026-11-17). */
export const REPUBLISH_MISSING =
  "Some of this report didn't reach Xero. Publishing again sends only what's missing.";

/**
 * "Republish Report" on minty-web's `ConfirmDialog` (owner's rule: every app's modals follow
 * minty-web's design; 2026-11-17, when a partly published report's confirm showed its question
 * alone in a red box). What the publish will do, then each page's own question (Flask's): the
 * Submitted page's report was published before; report history's was published before (in Xero,
 * or edited since) or is partly published (only what's missing is sent). "Published before" names
 * when (`republishedBefore`, owner 2026-12-01). Cancel / Confirm; Escape cancels.
 */
export function RepublishModal({
  place,
  inXero,
  publishedAt,
  onCancel,
  onConfirm,
}: {
  place: PublishPlace;
  inXero: boolean;
  publishedAt: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <QuestionDialog
      title="Republish Report"
      image="dont"
      busy={false}
      confirmLabel="Confirm"
      backLabel="Cancel"
      onConfirm={onConfirm}
      onBack={onCancel}
    >
      <p>{place === "submitted" || inXero ? republishedBefore(publishedAt) : REPUBLISH_MISSING}</p>
      <p>{place === "submitted" ? "Do you wish to continue?" : "Still want to go ahead?"}</p>
    </QuestionDialog>
  );
}

/**
 * A refusal because Xero must be connected again (`reconnect: true`). Connecting happens on
 * minty-web's Integration tab, so the API's sentence comes with a full-page link there,
 * through accounts-api's hand-off. Flask only toasted it.
 */
export function ReconnectModal({
  message,
  entityId,
  entityName,
  onClose,
}: {
  message: string;
  entityId: string;
  entityName: string;
  onClose: () => void;
}) {
  return (
    <QuestionDialog
      title="Reconnect Xero"
      image="dont"
      busy={false}
      confirmLabel="Reconnect Xero in Integration"
      confirmHref={settingsTabUrl(entityId, entityName, "integration")}
      backLabel="Close"
      onConfirm={() => undefined}
      onBack={onClose}
    >
      <p>{message}</p>
    </QuestionDialog>
  );
}

/**
 * A publish that ended partly done, said as a pop-up on minty-web's dialog (the user, 2026-12-24:
 * the toast faded and the page then read "Report Submitted Successfully!"): each entry that didn't
 * go, with its amount and why (the API's sentence). Someone who may publish is asked whether to
 * Republish all - every entry again, an entry deleted in Xero made again (the API's `{all: true}`)
 * - or Cancel, and nothing else closes it (Escape included; the backdrop never does). Anyone else
 * gets Close and "See the publish history". The Submitted page opens it too when it loads after
 * such a publish.
 */
export function PartialPublishDialog({
  reasons,
  republish,
  historyHref,
  onRepublishAll,
  onClose,
}: {
  reasons: string[];
  /** The report was in Xero before: "couldn't be republished". */
  republish: boolean;
  historyHref: string;
  /** Present when the person may publish: Republish all / Cancel. */
  onRepublishAll?: () => void;
  onClose: () => void;
}) {
  const reconciled = reasons.some((text) => text.includes(RECONCILED_MARK));
  const list = (
    <ul className="list-inside list-disc space-y-1 break-words">
      {reasons.map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  );
  const title = partialTitle(republish);
  if (onRepublishAll)
    return (
      <QuestionDialog
        title={title}
        image="dont"
        busy={false}
        confirmLabel="Republish all"
        backLabel="Cancel"
        onConfirm={onRepublishAll}
        onBack={onClose}
        // stays open until Republish all or Cancel is chosen (the user, 2026-12-24)
        onDismiss={() => undefined}
      >
        {list}
        <p>Do you want to republish all entries again?</p>
        {reconciled ? (
          <p>Entries reconciled in Xero can&apos;t be changed. Unreconcile them in Xero first.</p>
        ) : null}
      </QuestionDialog>
    );
  return (
    <QuestionDialog
      title={title}
      image="dont"
      busy={false}
      confirmLabel="See the publish history"
      confirmHref={historyHref}
      backLabel="Close"
      onConfirm={() => undefined}
      onBack={onClose}
    >
      {list}
      <p>Fix them, then publish again: only what&apos;s missing is sent.</p>
    </QuestionDialog>
  );
}

/** The pop-up's title: a report that was in Xero before was being republished. */
export function partialTitle(republish: boolean): string {
  return republish ? "Some entries couldn't be republished" : "Some entries couldn't be published";
}

/** The API's reconciled sentence (`errors.XERO_RECONCILED`), which earns the unreconcile note. */
const RECONCILED_MARK = "reconciled in Xero";

/** A refused start the page answers with a pop-up instead of a toast (the user, 2026-12-11). */
export type PublishNotice =
  | { code: "contact_archived"; message: string }
  | { code: "settings_incomplete"; message: string; missing: string[] }
  | { code: "system_account"; message: string; lines: SystemAccountLine[] };

/**
 * A publish refused before anything was sent, said as a pop-up (the user, 2026-12-11) on
 * minty-web's dialog: a contact archived in Xero - the API's sentence and OK; or Petty Cash
 * Settings missing its contacts - what is missing and a way to the hub's Petty Cash Settings tab,
 * where they are set; or (2026-12-25, was a fading toast that lost its line breaks) the lines on Xero
 * system accounts, one a line, and OK.
 */
export function PublishNoticeDialog({
  notice,
  entityId,
  entityName,
  onClose,
}: {
  notice: PublishNotice;
  entityId: string;
  entityName: string;
  onClose: () => void;
}) {
  if (notice.code === "contact_archived")
    return (
      <QuestionDialog
        title="Contact archived in Xero"
        image="dont"
        busy={false}
        hideBack
        confirmLabel="OK"
        onConfirm={onClose}
        onBack={onClose}
      >
        <p>{notice.message}</p>
      </QuestionDialog>
    );
  if (notice.code === "system_account")
    return (
      <QuestionDialog
        title="Xero system accounts"
        image="dont"
        busy={false}
        hideBack
        confirmLabel="OK"
        onConfirm={onClose}
        onBack={onClose}
      >
        {notice.lines.length ? (
          <>
            <p>
              {notice.lines.length === 1
                ? "This line is on a Xero system account, which can't take an expense:"
                : "These lines are on Xero system accounts, which can't take an expense:"}
            </p>
            <ul className="list-inside list-disc space-y-1">
              {notice.lines.map((l, i) => (
                <li key={i}>{`Expense '${l.expense}' - ${l.account}`}</li>
              ))}
            </ul>
            <p>
              {notice.lines.length === 1
                ? "Choose another account for it, then publish again."
                : "Choose another account for each, then publish again."}
            </p>
          </>
        ) : (
          <p className="whitespace-pre-line">{notice.message}</p>
        )}
      </QuestionDialog>
    );
  return (
    <QuestionDialog
      title="Finish Petty Cash Settings"
      image="dont"
      busy={false}
      confirmLabel="Open Petty Cash Settings"
      confirmHref={settingsHref(entityId, entityName)}
      backLabel="Close"
      onConfirm={() => undefined}
      onBack={onClose}
    >
      {notice.missing.length ? (
        <>
          <p>Set these in Petty Cash Settings, then publish again:</p>
          <ul className="list-inside list-disc space-y-1">
            {notice.missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </>
      ) : (
        <p>{notice.message}</p>
      )}
    </QuestionDialog>
  );
}

/**
 * Publish to Xero, as Flask's two pages did it: `ask` opens the republish confirm when one is due,
 * else starts at once; the overlay runs while `lib/publish.ts` polls; the outcome is said as
 * Flask's toast, then `onChanged` lets the page read itself again. A page that goes away cancels
 * the poll. `ui` goes in the page's overlays.
 */
export function usePublish({
  place,
  entityId,
  entityName,
  onChanged,
}: {
  place: PublishPlace;
  entityId: string;
  entityName: string;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [confirm, setConfirm] = useState<{
    reportId: string;
    inXero: boolean;
    publishedAt: string | null;
  } | null>(null);
  const [running, setRunning] = useState<{
    reportId: string;
    republish: boolean;
    label: string;
    percent: number;
    slow: boolean;
  } | null>(null);
  const [reconnect, setReconnect] = useState<string | null>(null);
  const [notice, setNotice] = useState<PublishNotice | null>(null);
  const [partial, setPartial] = useState<{
    reportId: string;
    reasons: string[];
    republish: boolean;
  } | null>(null);
  const publishing = useRef<string | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  const changed = useRef(onChanged);
  useEffect(() => {
    changed.current = onChanged;
  }, [onChanged]);
  useEffect(
    () => () => {
      cancel.current?.();
      cancel.current = null;
    },
    [],
  );

  const ended = useCallback(
    (end: PublishEnd, republish: boolean) => {
      cancel.current = null;
      if (end.kind === "slow") {
        setRunning((r) => (r ? { ...r, slow: true } : r));
        return;
      }
      setRunning(null);
      switch (end.kind) {
        case "published":
          toast(
            place === "history"
              ? PUBLISH_WORDS.historyPublished
              : republish
                ? PUBLISH_WORDS.republished
                : PUBLISH_WORDS.published,
            "success",
          );
          break;
        case "partial":
          // a pop-up, not a toast (the user, 2026-12-24)
          if (publishing.current)
            setPartial({ reportId: publishing.current, reasons: end.reasons, republish });
          break;
        case "failed":
          toast(PUBLISH_WORDS.failed, "error");
          break;
        case "lost":
          toast(end.message, "error");
          break;
        case "refused":
          if (end.reconnect) setReconnect(end.message);
          else if (end.code === "contact_archived")
            setNotice({ code: end.code, message: end.message });
          else if (end.code === "settings_incomplete")
            setNotice({ code: end.code, message: end.message, missing: end.missing ?? [] });
          else if (end.code === "system_account")
            setNotice({ code: end.code, message: end.message, lines: end.lines ?? [] });
          // the Submitted page warned of a publish already under way; history said it as an error
          else
            toast(end.message, end.status === 409 && place === "submitted" ? "warning" : "error");
          return;
        case "signed-out":
          return;
      }
      changed.current();
    },
    [place, toast],
  );

  const go = useCallback(
    (reportId: string, republish: boolean, start: boolean, all = false) => {
      if (cancel.current) return;
      publishing.current = reportId;
      setRunning({
        reportId,
        republish,
        label: publishingLabel(republish),
        percent: 0,
        slow: false,
      });
      cancel.current = runPublish(reportId, {
        republish,
        start,
        all,
        onProgress: (percent, label) => setRunning((r) => (r ? { ...r, percent, label } : r)),
        onEnd: (end) => ended(end, republish),
        // a contact archived in Minty is brought back, and the page says so (owner, 2026-12-02)
        onRestored: (contacts) => contacts.forEach((c) => toast(restoredSentence(c.name), "info")),
      });
    },
    [ended, toast],
  );

  const ask = useCallback(
    (what: PublishAsk) => {
      if (cancel.current) return;
      if (what.confirm) setConfirm({ reportId: what.reportId, ...what.confirm });
      else go(what.reportId, false, true);
    },
    [go],
  );

  /** The pop-up's Republish all: every entry again, the deleted made again (2026-12-24). */
  const republishAll = useCallback(
    (reportId: string) => {
      if (!cancel.current) go(reportId, true, true, true);
    },
    [go],
  );

  const ui = (
    <>
      {confirm ? (
        <RepublishModal
          place={place}
          inXero={confirm.inXero}
          publishedAt={confirm.publishedAt}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            go(confirm.reportId, true, true);
          }}
        />
      ) : null}
      {reconnect ? (
        <ReconnectModal
          message={reconnect}
          entityId={entityId}
          entityName={entityName}
          onClose={() => setReconnect(null)}
        />
      ) : null}
      {partial ? (
        <PartialPublishDialog
          reasons={partial.reasons}
          republish={partial.republish}
          historyHref={reportHistoryHref(entityId, entityName, partial.reportId)}
          // only someone who may publish gets here: they just published
          onRepublishAll={() => {
            setPartial(null);
            republishAll(partial.reportId);
          }}
          onClose={() => setPartial(null)}
        />
      ) : null}
      {notice ? (
        <PublishNoticeDialog
          notice={notice}
          entityId={entityId}
          entityName={entityName}
          onClose={() => setNotice(null)}
        />
      ) : null}
      {/* @minty/shared's overlay, the one Payment Request shows too (the user, 2026-12-21) - was
          Flask's #publishingOverlay, drawn here in its own colours */}
      {running ? (
        <PublishingOverlay
          open
          label={running.label}
          progress={{ kind: "percent", value: running.percent }}
          slow={
            running.slow
              ? {
                  title: "Still publishing to Xero",
                  message: PUBLISH_WORDS.slow,
                  onCheck: () => go(running.reportId, running.republish, false),
                  onClose: () => setRunning(null),
                }
              : undefined
          }
          zIndex={9999}
        />
      ) : null}
    </>
  );

  return { ask, ui, busy: running !== null, republishAll };
}
