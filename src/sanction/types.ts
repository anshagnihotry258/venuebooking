export type ExpenditureItem = {
  id: string;
  description: string;
  cost: number;
  quantity: number;
  justification: string;
};

export type SanctionFormData = {
  clubName: string;
  eventName: string;
  fromEventDate: string;
  toEventDate: string;
  venues: string;
  fromTime: string;
  toTime: string;
  eventDescription: string;
  detailsSigned: string;
  expenditureItems: ExpenditureItem[];
  totalAmount: number;
  fundSource: string;
  advanceAmount: string;
  recipientName: string;
};

export const EMPTY_SANCTION_DATA: SanctionFormData = {
  clubName: "",
  eventName: "",
  fromEventDate: "",
  toEventDate: "",
  venues: "",
  fromTime: "",
  toTime: "",
  eventDescription: "",
  detailsSigned: "NO",
  expenditureItems: [],
  totalAmount: 0,
  fundSource: "",
  advanceAmount: "",
  recipientName: "",
};
