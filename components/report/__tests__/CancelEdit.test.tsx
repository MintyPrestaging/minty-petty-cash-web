// Cancel edit on a report reopened from Xero (components/report/CancelEdit.tsx; owner, 2026-12-29):
// offered only on such a draft, asked first, then POST /reports/<id>/cancel-edit and the report's
// view; the API's 409 (something changed since the reopen) is said and the draft stays.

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

import { ToastProvider } from "@/components/flask/Toasts";
import { CANCELLED, CancelEdit } from "@/components/report/CancelEdit";
import { ApiError, pettyCashFetch } from "@/lib/apiClient";
import { reportHref } from "@/lib/companyPages";
import type { OpeningPage } from "@/lib/opening";

const fetchMock = vi.mocked(pettyCashFetch);
const ENTITY = "360812e1-9f3a-4c21-8e5b-1a2b3c4d5e6f";
const NAME = "DB Test Co";

const draft = (over: Partial<NonNullable<OpeningPage["draft"]>> = {}): OpeningPage["draft"] => ({
  id: "r-1",
  status: "draft",
  current_section: "opening",
  completed_sections: ["opening", "sales", "expenses", "deposit"],
  xero_integrated: true,
  publishing_status: "completed",
  reopened_published: true,
  ...over,
});

function show(d: OpeningPage["draft"]) {
  render(
    <ToastProvider>
      <CancelEdit draft={d} entityId={ENTITY} entityName={NAME} />
    </ToastProvider>,
  );
}

describe("Cancel edit", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    router.push.mockReset();
  });

  it("is offered only on a draft reopened from Xero", () => {
    show(draft({ reopened_published: false }));
    expect(screen.queryByRole("button", { name: "Cancel edit" })).toBeNull();
  });

  it("is not offered on an older API's draft (no key)", () => {
    const d = draft();
    delete (d as { reopened_published?: boolean }).reopened_published;
    show(d);
    expect(screen.queryByRole("button", { name: "Cancel edit" })).toBeNull();
  });

  it("asks first, and Keep editing sends nothing", async () => {
    show(draft());
    await userEvent.click(screen.getByRole("button", { name: "Cancel edit" }));
    expect(await screen.findByText("Cancel edit?")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("puts the report back and opens its view", async () => {
    fetchMock.mockResolvedValueOnce({
      report_id: "r-1",
      transaction_date: "2026-12-26",
      status: "published",
    });
    show(draft());
    await userEvent.click(screen.getByRole("button", { name: "Cancel edit" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Cancel edit")!,
    );

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(reportHref(ENTITY, NAME, "r-1", "summary")),
    );
    expect(fetchMock).toHaveBeenCalledWith("/reports/r-1/cancel-edit", { method: "POST" });
    expect(await screen.findByText(CANCELLED)).toBeTruthy();
  });

  it("says the API's 409 and stays", async () => {
    fetchMock.mockRejectedValueOnce(
      new ApiError(409, "You've changed this report. Submit it to keep the changes."),
    );
    show(draft());
    await userEvent.click(screen.getByRole("button", { name: "Cancel edit" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      [...dialog.querySelectorAll("button")].find((b) => b.textContent === "Cancel edit")!,
    );

    expect(
      await screen.findByText("You've changed this report. Submit it to keep the changes."),
    ).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });
});
