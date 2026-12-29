// The range calendar rings the company's today, not Hong Kong's (TESTING, 2026-12-25: every time on
// Report History was Hong Kong's). The API's report list says what today is on the company's
// calendar (`today`); at 02:00 UTC on 29 Dec a US company's today is still the 28th.

import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RangeCalendar } from "@/components/history/RangeCalendar";

const noop = () => undefined;

beforeEach(() => {
  // jsdom has no matchMedia: a phone, one month shown
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-29T02:00:00Z")); // Hong Kong: 29 Dec 10:00
});

afterEach(() => {
  vi.useRealTimers();
});

const ringed = () =>
  screen
    .getAllByRole("button")
    .filter((b) => b.className.includes("border-flask-selected-edge"))
    .map((b) => b.getAttribute("aria-label"));

describe("the range calendar's today", () => {
  it("is the company's today, as the report list gives it", () => {
    render(
      <RangeCalendar
        picked={[]}
        today="2026-12-28"
        onPick={noop}
        onClear={noop}
        onSearch={noop}
        onClose={noop}
      />,
    );
    expect(ringed()).toEqual([expect.stringMatching(/^28 December 2026$/)]);
  });

  it("rings no day before the list has said what today is", () => {
    render(
      <RangeCalendar
        picked={[]}
        today={null}
        onPick={noop}
        onClear={noop}
        onSearch={noop}
        onClose={noop}
      />,
    );
    expect(ringed()).toEqual([]);
  });
});
