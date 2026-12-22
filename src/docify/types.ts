export type DocifyDocumentType =
  | "RoomPermission"
  | "AuditoriumPermission"
  | "Letter";

export type DayTiming = { date: string; start: string; end: string };

export type RoomPermissionPdfData = {
  society: string;
  eventName: string;
  eventDescription: string;
  date: string;
  time: string;
  roomNumber: string;
  department: string;
  audience: string;
};

export type AuditoriumPermissionPdfData = {
  society: string;
  eventName: string;
  date: string;
  time: string;
  additionalVenue?: string;
  eventDescription: string;
};

export type LetterPdfData = {
  receiver: string;
  receiver2: string;
  date: string;
  subject: string;
  respected: string;
  message: string;
  signatory1: string;
  signatory2: string;
  signatory3: string;
  signatory4: string;
};

export const EMPTY_LETTER_DATA: LetterPdfData = {
  receiver: "",
  receiver2: "",
  date: "",
  subject: "",
  respected: "",
  message: "",
  signatory1: "",
  signatory2: "",
  signatory3: "",
  signatory4: "",
};

export const MAX_RANGE_DAYS = 31;

export function datesInRange(fromISO: string, toISO: string): string[] {
  const out: string[] = [];
  const cursor = new Date(`${fromISO}T00:00:00`);
  const last = new Date(`${toISO}T00:00:00`);
  while (cursor <= last) {
    const m = `${cursor.getMonth() + 1}`.padStart(2, "0");
    const d = `${cursor.getDate()}`.padStart(2, "0");
    out.push(`${cursor.getFullYear()}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}
