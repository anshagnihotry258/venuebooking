export type ExpenditureItem = {
  id: string;
  description: string;
  quantity: number;
  cost: number;
  justification: string;
};

export type SanctionFormData = {
  clubName: string;
  eventName: string;
  eventDate: string;
  venues: string;
  time: string;
  eventDescription: string;
  detailsSigned: "YES" | "NO";
  expenditureItems: ExpenditureItem[];
  fundSource: string;
  advanceAmount: string;
  recipientName: string;
  totalAmount: number;
};

export const EMPTY_SANCTION_DATA: SanctionFormData = {
  clubName: "",
  eventName: "",
  eventDate: "",
  venues: "",
  time: "",
  eventDescription: "",
  detailsSigned: "NO",
  expenditureItems: [],
  fundSource: "",
  advanceAmount: "",
  recipientName: "",
  totalAmount: 0,
};

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
