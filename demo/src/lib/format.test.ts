import { describe, expect, it } from "vitest";
import { formatRecordTime, formatRunTime, previewText, reviewReason, sortByTime, splitCitations } from "./format";

const record = (record_id: string, datetime: string) => ({ record_id, datetime, type: "", source: "", text: "" });

describe("formatRecordTime", () => {
  it("shows the time as written", () => {
    expect(formatRecordTime("2026-10-12T10:24:00")).toMatch(/^10\/12\/2026, 10:24\sAM$/);
  });
  it("says when a record has no date", () => {
    expect(formatRecordTime("")).toBe("Date not recorded");
  });
});

it("formatRunTime names the time zone", () => {
  expect(formatRunTime("2026-12-28T20:40:17.273Z")).toMatch(/^Dec 28, 2026, 8:40\sPM UTC$/);
});

it("sortByTime puts the oldest first and undated records last, without changing the input", () => {
  const input = [record("none", ""), record("late", "2026-02-01T00:00:00"), record("early", "2026-01-01T00:00:00")];
  expect(sortByTime(input).map((r) => r.record_id)).toEqual(["early", "late", "none"]);
  expect(input[0]!.record_id).toBe("none");
});

it("reviewReason explains known rules and falls back to readable text", () => {
  expect(reviewReason("contradicted")).toBe("contradicted claim");
  expect(reviewReason("new_rule")).toBe("new rule");
});

it("previewText cuts long text between words and leaves short text whole", () => {
  expect(previewText("one two three four five", 9)).toBe("one two…");
  expect(previewText("one two three", 11)).toBe("one two three");
});

it("splitCitations links only records that exist in the case", () => {
  const parts = splitCitations("See (R-18a1, R-90b).", new Set(["R-18a1", "R-90bb"]));
  expect(parts.map((p) => p.text).join("")).toBe("See (R-18a1, R-90b).");
  expect(parts.filter((p) => p.recordId).map((p) => p.recordId)).toEqual(["R-18a1"]);
});
