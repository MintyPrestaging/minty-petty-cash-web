// A click outside a dialog (on its backdrop) never closes it - only its own buttons and Escape
// do (the user, 2026-12-14). ModalFrame carries every question dialog; ReportChrome's Modal
// carries View Expense and Share Report.

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Modal } from "@/components/report/ReportChrome";
import { ModalFrame } from "@/components/ui/ModalFrame";

/** Clicks the layer around the dialog: the overlay itself or the backdrop laid behind the card. */
function clickOutside() {
  const dialog = screen.getByRole("dialog");
  const overlay = dialog.parentElement!;
  const backdrop = overlay.firstElementChild === dialog ? overlay : overlay.firstElementChild!;
  fireEvent.mouseDown(backdrop);
  fireEvent.click(backdrop);
}

describe("a click outside the dialog does not close it", () => {
  it("ModalFrame", async () => {
    const onDismiss = vi.fn();
    render(
      <ModalFrame labelledBy="t" busy={false} onDismiss={onDismiss} className="">
        <h2 id="t">Title</h2>
      </ModalFrame>,
    );
    clickOutside();
    expect(onDismiss).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("the report's Modal", async () => {
    const onClose = vi.fn();
    render(
      <Modal titleId="t" onClose={onClose} className="">
        <h2 id="t">Title</h2>
      </Modal>,
    );
    clickOutside();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
