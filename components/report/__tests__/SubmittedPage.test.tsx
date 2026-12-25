// The Submitted page's "Continue to next day report" (components/report/SubmittedPage.tsx).
//
// 2026-11-03 walk: on today's report the button went to the dashboard, which then could not
// start tomorrow and the person saw nothing they could act on. A report of today has no next
// day yet, so the page says so and stays.

import { existsSync } from "node:fs";
import { join } from "node:path";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/lib/apiClient", async (original) => ({
  ...(await original<typeof import("@/lib/apiClient")>()),
  pettyCashFetch: vi.fn(),
}));
vi.mock("@/lib/useAuth", () => ({
  useAuth: () => ({ entityId: "360812e1-9f3a-4c21-8e5b-1a2b3c4d5e6f", entityName: "DB Test Co" }),
}));

import { ToastProvider } from "@/components/flask/Toasts";
import {
  CLOSING_DOOR_ASSETS,
  CLOSING_DOOR_END,
  CLOSING_DOOR_MP4,
  CLOSING_DOOR_START,
  CLOSING_DOOR_WEBM,
} from "@/components/report/ClosingDoor";
import { SubmittedPage } from "@/components/report/SubmittedPage";
import { ApiError, pettyCashFetch } from "@/lib/apiClient";
import type { ReportOutcome } from "@/lib/report";

const fetchMock = vi.mocked(pettyCashFetch);

const outcome = (overrides: Partial<ReportOutcome>): ReportOutcome =>
  ({
    report_id: "r-1",
    transaction_date: "2026-11-03",
    currency_code: "HKD",
    company_name: "DB Test Co",
    status: "submitted",
    submitted: true,
    submitted_at: "2026-11-03T10:00:00Z",
    submitted_by: "Angelika",
    xero: {
      publishing_status: "unpublished",
      published_at: null,
      xero_integrated: false,
      was_published: false,
      updated_after_publish: false,
    },
    can_publish: true,
    is_today: false,
    next_day: "2026-11-04",
    ...overrides,
  }) as ReportOutcome;

const show = async (answer: ReportOutcome) => {
  fetchMock.mockResolvedValue(answer);
  render(
    <ToastProvider>
      <SubmittedPage reportId="r-1" />
    </ToastProvider>,
  );
  return screen.findByRole("button", { name: /Continue to next day report/ });
};

beforeEach(() => {
  // jsdom has no media playback
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  router.push.mockClear();
  sessionStorage.clear();
});

describe("the page's frame", () => {
  it("is a white page with no grey card behind the column (the owner, 2026-12-08)", async () => {
    const button = await show(outcome({}));
    const page = button.closest(".min-h-screen.bg-surface-page");
    expect(page).not.toBeNull();
    expect(page?.querySelector(".flask-main-container")).not.toBeNull();
    expect(document.querySelector(".bg-flask-gray-50, .shadow-flask-xl")).toBeNull();
  });
});

describe("Minty closing the door (the user, 2026-12-11)", () => {
  const publicFile = (path: string) =>
    existsSync(join(process.cwd(), "public", ...path.split("/").filter(Boolean)));

  it("loops in place of the tick, silent (the user, 2026-12-11)", async () => {
    await show(outcome({}));

    const video = document.querySelector("video");
    expect(video).not.toBeNull();
    expect(video!.loop).toBe(true);
    expect(video!.muted).toBe(true);
    expect(video).toHaveAttribute("playsinline");
    expect(video).toHaveAttribute("aria-hidden", "true");
    expect(video).toHaveAttribute("poster", CLOSING_DOOR_START);
    expect([...video!.querySelectorAll("source")].map((s) => s.getAttribute("src"))).toEqual([
      CLOSING_DOOR_WEBM,
      CLOSING_DOOR_MP4,
    ]);
    expect(document.querySelector("svg path[d='M5 13l4 4L19 7']")).toBeNull();
  });

  it("shows Minty's last frame, not the film, under reduce motion", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      await show(outcome({}));
      await waitFor(() => expect(document.querySelector("video")).toBeNull());
      expect(document.querySelector(`img[src='${CLOSING_DOOR_END}']`)).not.toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });

  it("serves every file it draws from public/", () => {
    for (const file of CLOSING_DOOR_ASSETS) expect(publicFile(file), file).toBe(true);
  });
});

describe("Continue to next day report", () => {
  it("says today's report has no next day yet, and stays", async () => {
    const button = await show(outcome({ transaction_date: "2026-11-03", is_today: true }));

    await userEvent.click(button);

    expect(
      await screen.findByText(
        "Transaction date cannot be in the future. You can only create reports for dates up to 03 Nov 2026.",
      ),
    ).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
  });

  it("goes on to the dashboard to start the next day of an earlier report", async () => {
    const button = await show(
      outcome({ transaction_date: "2026-11-02", is_today: false, next_day: "2026-11-03" }),
    );

    await userEvent.click(button);

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/\/petty-cash$/)),
    );
    expect(sessionStorage.getItem("petty_cash_next_day")).toBe("2026-11-03");
  });
});

describe("a report edited after a publish (owner, 2026-12-01)", () => {
  const edited = {
    publishing_status: "completed",
    published_at: "2026-11-28T07:04:00+00:00",
    xero_integrated: false,
    was_published: true,
    updated_after_publish: true,
  };

  it("says it changed since it was published, above Publish to Xero", async () => {
    await show(outcome({ xero: edited }));

    expect(screen.getByText("Updated after publishing")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This report has changed since it was published to Xero. Publish it again so Xero matches.",
      ),
    ).toBeInTheDocument();
  });

  it("warns, with the date, before publishing it again", async () => {
    await show(outcome({ xero: edited }));

    await userEvent.click(screen.getByRole("button", { name: /Publish to Xero/ }));

    const dialog = await screen.findByRole("dialog", { name: "Republish Report" });
    expect(dialog).toHaveTextContent(
      "This report has already been published to Xero (on 28 Nov 2026 15:04). Publishing again updates its entries there.",
    );
  });

  it("says nothing of the kind on a report never published", async () => {
    await show(outcome({}));

    expect(screen.queryByText("Updated after publishing")).not.toBeInTheDocument();
  });
});

describe("a publish refused with a pop-up (the user, 2026-12-11)", () => {
  const ARCHIVED =
    "ABC Supplies is archived in Xero, so this wasn't published. Restore it in Xero, or pick another contact, then publish again.";
  const SETTINGS =
    "Set the Petty Cash contacts in Petty Cash Settings before publishing: Cash Sales contact, Director / Responsible person.";

  const refuse = (error: ApiError) =>
    fetchMock.mockImplementation((path: string) =>
      path.endsWith("/publish") ? Promise.reject(error) : Promise.resolve(outcome({})),
    );

  it("says a contact archived in Xero in a dialog with OK, not a toast", async () => {
    await show(outcome({}));
    refuse(
      new ApiError(409, ARCHIVED, {
        error: ARCHIVED,
        code: "contact_archived",
        contact: { id: "c-1", name: "ABC Supplies" },
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /Publish to Xero/ }));

    const dialog = await screen.findByRole("dialog", { name: "Contact archived in Xero" });
    expect(dialog).toHaveTextContent(ARCHIVED);
    expect(document.querySelector("[data-toast-type]")).toBeNull();
    const buttons = [...dialog.querySelectorAll("button, a")].map((b) => b.textContent);
    expect(buttons.filter((b) => b === "OK")).toHaveLength(1);
    expect(buttons).not.toContain("Go back");

    await userEvent.click(screen.getByRole("button", { name: "OK" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Contact archived in Xero" })).toBeNull(),
    );
  });

  it("names the missing Petty Cash contacts and links to the hub's Petty Cash Settings", async () => {
    await show(outcome({}));
    refuse(
      new ApiError(400, SETTINGS, {
        error: SETTINGS,
        code: "settings_incomplete",
        missing: ["Cash Sales contact", "Director / Responsible person"],
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /Publish to Xero/ }));

    const dialog = await screen.findByRole("dialog", { name: "Finish Petty Cash Settings" });
    const items = [...dialog.querySelectorAll("li")].map((li) => li.textContent);
    expect(items).toEqual(["Cash Sales contact", "Director / Responsible person"]);
    expect(document.querySelector("[data-toast-type]")).toBeNull();
    const link = screen.getByRole("link", { name: "Open Petty Cash Settings" });
    const href = new URL(link.getAttribute("href") ?? "", "http://x");
    expect(href.pathname).toBe("/handoff/minty-web");
    expect(href.searchParams.get("next")).toMatch(/\/settings\/petty-cash$/);

    // the footer's Close (the corner X is "Close" too)
    await userEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Finish Petty Cash Settings" })).toBeNull(),
    );
  });

  it("lists the lines on Xero system accounts in a dialog with OK, not a toast", async () => {
    const SYSTEM =
      "These lines are on Xero system accounts, which can't take an expense:\n• Expense 'Rounding receipt' - 497 Bank Revaluations\n• Expense 'FX receipt' - 499 Realised Currency Gains\n\nChoose another account for each, then publish again.";
    await show(outcome({}));
    refuse(
      new ApiError(400, SYSTEM, {
        error: SYSTEM,
        code: "system_account",
        lines: [
          { expense: "Rounding receipt", account: "497 Bank Revaluations" },
          { expense: "FX receipt", account: "499 Realised Currency Gains" },
        ],
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /Publish to Xero/ }));

    const dialog = await screen.findByRole("dialog", { name: "Xero system accounts" });
    const items = [...dialog.querySelectorAll("li")].map((li) => li.textContent);
    expect(items).toEqual([
      "Expense 'Rounding receipt' - 497 Bank Revaluations",
      "Expense 'FX receipt' - 499 Realised Currency Gains",
    ]);
    expect(dialog).toHaveTextContent("Choose another account for each, then publish again.");
    expect(document.querySelector("[data-toast-type]")).toBeNull();
    const buttons = [...dialog.querySelectorAll("button, a")].map((b) => b.textContent);
    expect(buttons.filter((b) => b === "OK")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "OK" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Xero system accounts" })).toBeNull(),
    );
  });

  it("still toasts any other refusal", async () => {
    await show(outcome({}));
    refuse(
      new ApiError(409, "This report is still a draft.", {
        error: "This report is still a draft.",
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /Publish to Xero/ }));

    expect(await screen.findByText("This report is still a draft.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("a publish that ended partly done (2026-12-24)", () => {
  // TESTING, prestaging: the partial reason was only in the toast; once it faded the page read
  // "Report Submitted Successfully!" with a plain Publish to Xero button. Now a pop-up (the user).
  const failed = (over: Partial<ReportOutcome> = {}) =>
    outcome({
      xero: {
        publishing_status: "failed",
        published_at: "2026-11-03T10:30:00Z",
        xero_integrated: false,
        was_published: true,
        updated_after_publish: false,
      },
      ...over,
    });
  const answer =
    (reasons: { text: string; resolved: boolean }[], over: Partial<ReportOutcome> = {}) =>
    (path: string) =>
      Promise.resolve(
        path.endsWith("/publishing-status")
          ? { report_id: "r-1", publishing_status: "failed", reasons }
          : path.endsWith("/publish")
            ? { publishing_status: "publishing", message: "Publishing to Xero." }
            : failed(over),
      );
  const showWith = async (
    reasons: { text: string; resolved: boolean }[],
    over: Partial<ReportOutcome> = {},
  ) => {
    fetchMock.mockImplementation(answer(reasons, over) as typeof pettyCashFetch);
    render(
      <ToastProvider>
        <SubmittedPage reportId="r-1" />
      </ToastProvider>,
    );
    await screen.findByRole("button", { name: /Continue to next day report/ });
  };
  const TITLE = "Some entries couldn't be republished";
  const RECONCILED =
    "Expense 'Coffee' HKD 35.00 — reconciled in Xero, so it can't be changed. Unreconcile it in Xero first, then republish";
  const DELETED = "Deposit HKD 2,000.00 — deleted in Xero. Republish all to put it back";

  it("lists each entry with its amount and asks to republish all (the user, 2026-12-24)", async () => {
    await showWith([
      { text: RECONCILED, resolved: false },
      { text: DELETED, resolved: false },
      { text: "Cash Sales — contact is archived in Xero", resolved: true },
    ]);
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    expect(dialog).toHaveTextContent("Expense 'Coffee' HKD 35.00");
    expect(dialog).toHaveTextContent("Deposit HKD 2,000.00 — deleted in Xero");
    expect(dialog).not.toHaveTextContent("Cash Sales");
    expect(dialog).toHaveTextContent("Do you want to republish all entries again?");
    expect(dialog).toHaveTextContent(
      "Entries reconciled in Xero can't be changed. Unreconcile them in Xero first.",
    );
    // it stays open until a choice is made
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: TITLE })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Republish all" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/reports/r-1/publish", {
        method: "POST",
        json: { all: true },
      }),
    );
    expect(screen.queryByRole("dialog", { name: TITLE })).toBeNull();
  });

  it("cancels, sending nothing; no reconciled entry, no unreconcile note", async () => {
    await showWith([{ text: DELETED, resolved: false }]);
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    expect(dialog).not.toHaveTextContent("Unreconcile");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: TITLE })).toBeNull());
    expect(fetchMock).not.toHaveBeenCalledWith("/reports/r-1/publish", expect.anything());
  });

  it("says published, not republished, for a report never in Xero before", async () => {
    await showWith([{ text: DELETED, resolved: false }], {
      xero: {
        publishing_status: "failed",
        published_at: null,
        xero_integrated: false,
        was_published: false,
        updated_after_publish: false,
      },
    });
    expect(
      await screen.findByRole("dialog", { name: "Some entries couldn't be published" }),
    ).toBeInTheDocument();
  });

  it("gives someone who can't publish Close and the publish history instead", async () => {
    await showWith([{ text: RECONCILED, resolved: false }], { can_publish: false });
    const dialog = await screen.findByRole("dialog", { name: TITLE });
    expect(dialog).toHaveTextContent("Fix them, then publish again");
    expect(screen.queryByRole("button", { name: "Republish all" })).toBeNull();
    const link = screen.getByRole("link", { name: "See the publish history" });
    expect(link.getAttribute("href")).toMatch(/#history$/);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: TITLE })).toBeNull());
  });

  it("says nothing more when every reason is fixed since", async () => {
    await showWith([{ text: "Cash Sales — contact is archived in Xero", resolved: true }]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/reports/r-1/publishing-status"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not ask for the reasons of a report whose publish did not fail", async () => {
    await show(outcome({}));
    expect(fetchMock).not.toHaveBeenCalledWith("/reports/r-1/publishing-status");
  });
});
