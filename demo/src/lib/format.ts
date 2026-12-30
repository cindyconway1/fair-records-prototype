import type { ClaimStatus, SourceRecord } from "./types";

const DATE = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" } as const;
const TIME = { hour: "numeric", minute: "2-digit", timeZone: "UTC" } as const;

/** Record times have no zone, so they are shown exactly as written, wherever the viewer is. */
export function formatRecordTime(datetime: string): string {
  const date = new Date(`${datetime}Z`);
  if (datetime === "" || Number.isNaN(date.getTime())) return "Date not recorded";
  const day = date.toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${day}, ${date.toLocaleTimeString("en-US", TIME)}`;
}

export function formatRunDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", DATE);
}

export function formatRunTime(iso: string): string {
  return `${formatRunDate(iso)}, ${new Date(iso).toLocaleTimeString("en-US", TIME)} UTC`;
}

/** Oldest first. Records without a date go last. */
export function sortByTime(records: readonly SourceRecord[]): SourceRecord[] {
  return [...records].sort((a, b) => {
    if (a.datetime === "" || b.datetime === "") return Number(a.datetime === "") - Number(b.datetime === "");
    return a.datetime.localeCompare(b.datetime);
  });
}

export const STATUS: Record<ClaimStatus, { icon: string; label: string }> = {
  supported: { icon: "✓", label: "Supported" },
  contradicted: { icon: "✕", label: "Contradicted" },
  inconclusive: { icon: "?", label: "Inconclusive" },
};

const REVIEW_REASONS: Record<string, string> = {
  inconclusive: "inconclusive result",
  contradicted: "contradicted claim",
  material_conflict: "material conflict",
  unresolved_questions: "unresolved questions",
  mixed_evidence: "mixed evidence",
};

export function reviewReason(trigger: string): string {
  return REVIEW_REASONS[trigger] ?? trigger.replaceAll("_", " ");
}

/** The opening of a long text, cut between words. Text that is only slightly longer is left whole. */
export function previewText(text: string, length = 220): string {
  if (text.length <= length * 1.3) return text;
  return `${text.slice(0, text.lastIndexOf(" ", length))}…`;
}

export type TextPart = { text: string; recordId: string | null };

/** Splits text so that each mention of a known record can become a link. */
export function splitCitations(text: string, recordIds: ReadonlySet<string>): TextPart[] {
  return text
    .split(/(\bR-[0-9a-z]+\b)/i)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, recordId: recordIds.has(part) ? part : null }));
}
