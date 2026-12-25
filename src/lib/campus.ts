export type Purpose = string;

export const EMAIL_DOMAIN = "venue-booking-pec.vercel.app";

export function usernameToEmail(username: string) {
  return `${username.trim().toLowerCase()}@${EMAIL_DOMAIN}`;
}

/** "14:00:00" | "14:00" -> "2:00 PM" */
export function formatTime(value: string) {
  const [hStr, mStr] = value.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr ?? "00"} ${suffix}`;
}

export function formatRange(start: string, end: string) {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export function toHHMM(value: string) {
  return value.slice(0, 5);
}

export function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString(undefined, {

    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function todayISO() {
  const now = new Date();
  return toISODate(now);
}

export function toISODate(date: Date) {
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

export function minutesBetween(start: string, end: string) {
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };
  return toMin(end) - toMin(start);
}

/** Count whitespace-separated words (not characters). */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export const MIN_REPORT_WORDS = 100;
export const MIN_REPORT_IMAGES = 4;
export const REPORT_BUCKET = "event-reports";

export const ADMIN_CONTACT_NAME = "Ansh";
export const ADMIN_CONTACT_PHONE = "7259490848";
export const ADMIN_CONTACT_TEXT = `For any changes, contact Admin - ${ADMIN_CONTACT_NAME} (${ADMIN_CONTACT_PHONE})`;

