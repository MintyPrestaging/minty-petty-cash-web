// Receipts that didn't reach Xero on a published report (2026-12-29, the user: "Match Payment
// Request"): the notice's wording and Upload again's call and polling.

import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/apiClient";
import {
  MAX_POLLS,
  POLL_MS,
  receiptsNotUploadedTitle,
  uploadAgainOutcome,
  uploadReceiptsAgain,
} from "@/lib/publish";

describe("the notice's wording", () => {
  it("counts one receipt or several", () => {
    expect(receiptsNotUploadedTitle(1)).toBe("Published, but 1 receipt didn't upload to Xero.");
    expect(receiptsNotUploadedTitle(3)).toBe("Published, but 3 receipts didn't upload to Xero.");
  });

  it("says every receipt is in Xero, or how many are still not", () => {
    expect(uploadAgainOutcome(0)).toEqual({
      message: "Every receipt is in Xero now.",
      tone: "success",
    });
    expect(uploadAgainOutcome(1)).toEqual({
      message: "1 receipt still didn't upload. Try again in a minute.",
      tone: "error",
    });
    expect(uploadAgainOutcome(2).message).toBe(
      "2 receipts still didn't upload. Try again in a minute.",
    );
  });
});

describe("Upload again (POST /reports/<id>/receipts/upload-again)", () => {
  const pause = vi.fn(async () => {});

  it("posts, then polls the status until it settles, and answers what is left", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ missing_receipts: 2 })
      .mockResolvedValueOnce({ publishing_status: "publishing", missing_receipts: 2 })
      .mockResolvedValueOnce({ publishing_status: "completed", missing_receipts: 0 });
    const left = await uploadReceiptsAgain("r/1", { fetcher, pause });
    expect(left).toBe(0);
    expect(fetcher.mock.calls[0]).toEqual([
      "/reports/r%2F1/receipts/upload-again",
      { method: "POST" },
    ]);
    expect(fetcher.mock.calls[1]).toEqual(["/reports/r%2F1/publishing-status"]);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(pause).toHaveBeenCalledWith(POLL_MS);
  });

  it("answers the start's count when the status never settles", async () => {
    const fetcher = vi.fn(async (path: string) =>
      path.endsWith("upload-again") ? { missing_receipts: 1 } : { publishing_status: "publishing" },
    );
    const left = await uploadReceiptsAgain("r-1", { fetcher: fetcher as never, pause });
    expect(left).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(1 + MAX_POLLS);
  });

  it("throws a refusal as it came", async () => {
    const refused = new ApiError(409, "Every receipt is in Xero already.");
    const fetcher = vi.fn().mockRejectedValueOnce(refused);
    await expect(uploadReceiptsAgain("r-1", { fetcher, pause })).rejects.toBe(refused);
  });
});
