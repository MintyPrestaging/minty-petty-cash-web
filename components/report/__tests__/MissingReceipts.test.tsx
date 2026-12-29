// "Published, but 1 receipt didn't upload" with Upload again (components/report/MissingReceipts.tsx,
// the user 2026-12-29: "Match Payment Request").

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiClient", async (original) => ({
  ...(await original<typeof import("@/lib/apiClient")>()),
  pettyCashFetch: vi.fn(),
}));

import { ToastProvider } from "@/components/flask/Toasts";
import { MissingReceipts } from "@/components/report/MissingReceipts";
import { pettyCashFetch } from "@/lib/apiClient";

const fetchMock = vi.mocked(pettyCashFetch);

function show(props: Partial<Parameters<typeof MissingReceipts>[0]> = {}) {
  const onDone = vi.fn();
  render(
    <ToastProvider>
      <MissingReceipts reportId="r-1" canUpload onDone={onDone} {...props} />
    </ToastProvider>,
  );
  return onDone;
}

afterEach(() => {
  fetchMock.mockReset();
  vi.useRealTimers();
});

describe("the missing receipts notice", () => {
  it("shows nothing while nothing is missing", () => {
    const { container } = render(
      <ToastProvider>
        <MissingReceipts reportId="r-1" count={0} canUpload onDone={() => {}} />
      </ToastProvider>,
    );
    expect(container.textContent).toBe("");
  });

  it("says the count in one line, with Upload again for a publisher", () => {
    show({ count: 2 });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Published, but 2 receipts didn't upload to Xero.",
    );
    expect(screen.getByRole("button", { name: "Upload again" })).toBeInTheDocument();
  });

  it("offers no Upload again without the publish right", () => {
    show({ count: 1, canUpload: false });
    expect(screen.getByText("Published, but 1 receipt didn't upload to Xero.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Upload again" })).toBeNull();
  });

  it("reads the count itself when the page has none (the Submitted page)", async () => {
    fetchMock.mockResolvedValueOnce({ publishing_status: "completed", missing_receipts: 1 });
    show();
    expect(
      await screen.findByText("Published, but 1 receipt didn't upload to Xero."),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/reports/r-1/publishing-status");
  });

  it("uploads again, says how it went and asks the page to read the report again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock
      .mockResolvedValueOnce({ missing_receipts: 1 })
      .mockResolvedValueOnce({ publishing_status: "completed", missing_receipts: 0 });
    const onDone = show({ count: 1 });
    await userEvent.click(screen.getByRole("button", { name: "Upload again" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(await screen.findByText("Every receipt is in Xero now.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/reports/r-1/receipts/upload-again", {
      method: "POST",
    });
  });
});
