import { useState } from "react";
import { Download, GripVertical, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { round2, type ExpenditureItem, type SanctionFormData } from "./types";

export function SanctionForm({
  formData,
  onFormDataChange,
  onSubmit,
  isSubmitting,
  lockClubName = false,
}: {
  formData: SanctionFormData;
  onFormDataChange: (data: SanctionFormData) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  lockClubName?: boolean;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  function computeTotal(items: ExpenditureItem[]) {
    return items.reduce(
      (sum, item) =>
        sum +
        round2((Number(item.cost) || 0) * (Number(item.quantity) || 1)),
      0,
    );
  }

  function handleChange<K extends keyof SanctionFormData>(
    field: K,
    value: SanctionFormData[K],
  ) {
    const updatedItems =
      field === "expenditureItems"
        ? (value as ExpenditureItem[])
        : formData.expenditureItems;
    const totalAmount = computeTotal(updatedItems || []);
    onFormDataChange({
      ...formData,
      [field]: value,
      totalAmount,
    });
  }

  function addExpenditureItem() {
    const newItem: ExpenditureItem = {
      id: Date.now().toString(),
      description: "",
      quantity: 1,
      cost: 0,
      justification: "",
    };
    handleChange("expenditureItems", [...(formData.expenditureItems || []), newItem]);
    toast.success("Added expenditure item");
  }

  function updateExpenditureItem(
    id: string,
    field: keyof Omit<ExpenditureItem, "id">,
    value: string | number,
  ) {
    const updatedItems = (formData.expenditureItems || []).map((item) =>
      item.id === id ? { ...item, [field]: value } : item,
    );
    handleChange("expenditureItems", updatedItems);
  }

  function removeExpenditureItem(id: string) {
    const updatedItems = (formData.expenditureItems || []).filter(
      (item) => item.id !== id,
    );
    handleChange("expenditureItems", updatedItems);
    toast.success("Removed expenditure item");
  }

  function handleDrop(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    const items = [...(formData.expenditureItems || [])];
    const [moved] = items.splice(dragIndex, 1);
    if (moved) {
      items.splice(targetIndex, 0, moved);
      handleChange("expenditureItems", items);
    }
    setDragIndex(null);
  }

  return (
    <div className="sanction-sheet relative w-full font-serif text-black">
      {/* Header */}
      <div className="mb-8 flex flex-row items-center justify-between gap-4">
        <div className="flex-grow text-center">
          <h2 className="text-lg font-bold tracking-wide">
            PUNJAB ENGINEERING COLLEGE
          </h2>
          <h3 className="text-sm font-semibold tracking-wide">
            (Deemed to be University)
          </h3>
          <h3 className="mt-2 text-sm font-bold">
            PERFORMA FOR EVENT PERMISSION AND FINANCIAL SANCTION BY
          </h3>
          <h3 className="text-sm font-bold">
            CLUBS/SOCIETIES/SPORTS DEPARTMENT
          </h3>
        </div>
        <div>
          <Button
            size="sm"
            disabled={isSubmitting}
            onClick={onSubmit}
            className="gap-1.5 bg-blue-600 text-xs text-white hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            {isSubmitting ? "Processing..." : "Download PDF"}
          </Button>
        </div>
      </div>

      {/* Event Details Table */}
      <div className="mb-6 border border-black">
        {/* Club Name */}
        <div className="flex items-center border-b border-black">
          <div className="w-1/3 border-r border-black bg-gray-50 p-2.5 text-xs font-bold">
            Name of Club/Technical Society
          </div>
          <div className="flex w-2/3 items-center gap-2 p-1">
            <Input
              value={formData.clubName || ""}
              onChange={(e) => {
                if (lockClubName) return;
                handleChange("clubName", e.target.value);
              }}
              readOnly={lockClubName}
              placeholder="Enter Club / Society Name..."
              className="h-8 border-none bg-transparent text-sm text-black shadow-none focus-visible:ring-0"
            />
            {lockClubName && (
              <span className="shrink-0 pr-2 text-[10px] font-medium text-gray-500">
                from login
              </span>
            )}
          </div>
        </div>

        {/* Event Name */}
        <div className="flex items-center border-b border-black">
          <div className="w-1/3 border-r border-black bg-gray-50 p-2.5 text-xs font-bold">
            Event Name
          </div>
          <div className="w-2/3 p-1">
            <Input
              value={formData.eventName || ""}
              onChange={(e) => handleChange("eventName", e.target.value)}
              placeholder="Enter Event Name..."
              className="h-8 border-none bg-transparent text-sm text-black shadow-none focus-visible:ring-0"
            />
          </div>
        </div>

        {/* Date, Venue, Time Row */}
        <div className="flex items-stretch border-b border-black text-xs">
          <div className="flex w-1/3 flex-col justify-center border-r border-black p-2.5">
            <span className="mb-1 font-bold">Date</span>
            <Input
              type="text"
              value={formData.eventDate || ""}
              onChange={(e) => handleChange("eventDate", e.target.value)}
              className="h-7 border-none bg-transparent p-0 text-xs text-black shadow-none focus-visible:ring-0"
              placeholder="20-08-2026"
            />
          </div>
          <div className="flex w-1/3 flex-col justify-center border-r border-black p-2.5">
            <span className="mb-1 font-bold">Venue(s):</span>
            <Input
              value={formData.venues || ""}
              onChange={(e) => handleChange("venues", e.target.value)}
              placeholder="e.g. Audi, Drawing Hall"
              className="h-7 border-none bg-transparent p-0 text-xs text-black shadow-none focus-visible:ring-0"
            />
          </div>
          <div className="flex w-1/3 flex-col justify-center p-2.5">
            <span className="mb-1 font-bold">Time:</span>
            <Input
              type="text"
              value={formData.time || ""}
              onChange={(e) => handleChange("time", e.target.value)}
              placeholder="12:00 PM to 03:00 PM"
              className="h-7 border-none bg-transparent p-0 text-xs text-black shadow-none focus-visible:ring-0"
            />
          </div>
        </div>

        {/* Brief Event Description */}
        <div className="flex items-stretch">
          <div className="w-1/3 border-r border-black bg-gray-50 p-2.5 text-xs font-bold">
            Brief Event Description
          </div>
          <div className="w-2/3 p-1">
            <Textarea
              value={formData.eventDescription || ""}
              onChange={(e) => handleChange("eventDescription", e.target.value)}
              placeholder="Enter brief description of event..."
              className="min-h-[60px] resize-y border-none bg-transparent text-sm text-black shadow-none focus-visible:ring-0"
            />
          </div>
        </div>
      </div>

      {/* Details signed row */}
      <div className="mb-6 flex items-center justify-between gap-4 font-serif text-xs">
        <span>
          Have the details of the event signed by Club Secretary attached along with
          sanction?
        </span>
        <Select
          value={formData.detailsSigned || "NO"}
          onValueChange={(val) =>
            handleChange("detailsSigned", val as "YES" | "NO")
          }
        >
          <SelectTrigger className="h-8 w-24 border-gray-300 bg-white text-xs font-bold text-black">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="YES">YES</SelectItem>
            <SelectItem value="NO">NO</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <p className="mb-6 font-serif text-xs">
        Permission may please be granted for conducting above mentioned event.
      </p>

      {/* Expenditure Table Section */}
      <div className="mb-6">
        <div className="mb-2 text-center text-xs font-bold">
          PROPOSED EXPENDITURE ITEMS
        </div>
        <div className="border border-black">
          <div className="flex border-b border-black bg-gray-50 text-center text-xs font-bold">
            <div className="w-[6%] shrink-0 border-r border-black p-1.5" />
            <div className="w-[6%] shrink-0 border-r border-black p-1.5">
              S.No
            </div>
            <div className="w-[28%] shrink-0 border-r border-black p-1.5">
              Description of Item
            </div>
            <div className="w-[10%] shrink-0 border-r border-black p-1.5">
              Qty
            </div>
            <div className="w-[16%] shrink-0 border-r border-black p-1.5">
              Cost (₹)
            </div>
            <div className="w-[26%] shrink-0 border-r border-black p-1.5">
              Justification
            </div>
            <div className="w-[8%] shrink-0 p-1.5">Action</div>
          </div>

          {(formData.expenditureItems || []).length === 0 ? (
            <div className="p-4 text-center text-xs italic text-gray-500">
              No expenditure items added yet. Click below to add items.
            </div>
          ) : (
            (formData.expenditureItems || []).map((item, index) => (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(index)}
                onDragEnd={() => setDragIndex(null)}
                className="flex items-stretch border-b border-black text-xs last:border-b-0"
              >
                <div className="flex w-[6%] cursor-grab items-center justify-center border-r border-black p-1 text-center font-bold active:cursor-grabbing">
                  <GripVertical className="h-4 w-4 text-gray-500" />
                </div>
                <div className="flex w-[6%] items-center justify-center border-r border-black p-1 text-center text-sm font-bold">
                  {index + 1}
                </div>
                <div className="w-[28%] border-r border-black p-1">
                  <Input
                    value={item.description || ""}
                    onChange={(e) =>
                      updateExpenditureItem(item.id, "description", e.target.value)
                    }
                    placeholder="Item name"
                    className="h-7 border-none bg-transparent text-xs text-black shadow-none"
                  />
                </div>
                <div className="w-[10%] border-r border-black p-1">
                  <Input
                    type="number"
                    value={item.quantity ?? 1}
                    onChange={(e) =>
                      updateExpenditureItem(
                        item.id,
                        "quantity",
                        Number.parseFloat(e.target.value) || 0,
                      )
                    }
                    className="h-7 border-none bg-transparent text-center text-xs text-black shadow-none"
                  />
                </div>
                <div className="w-[16%] border-r border-black p-1">
                  <Input
                    type="number"
                    value={item.cost ?? 0}
                    onChange={(e) =>
                      updateExpenditureItem(
                        item.id,
                        "cost",
                        Number.parseFloat(e.target.value) || 0,
                      )
                    }
                    className="h-7 border-none bg-transparent text-center text-xs text-black shadow-none"
                  />
                </div>
                <div className="w-[26%] border-r border-black p-1">
                  <Input
                    value={item.justification || ""}
                    onChange={(e) =>
                      updateExpenditureItem(
                        item.id,
                        "justification",
                        e.target.value,
                      )
                    }
                    placeholder="Why needed?"
                    className="h-7 border-none bg-transparent text-xs text-black shadow-none"
                  />
                </div>
                <div className="flex w-[8%] items-center justify-center p-1 text-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeExpenditureItem(item.id)}
                    className="h-6 w-6 text-red-600 hover:bg-red-50 hover:text-red-700"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-2 flex items-center justify-between text-xs">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addExpenditureItem}
            className="gap-1 border-gray-300 bg-white text-xs text-black hover:bg-gray-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Item
          </Button>
          <div className="font-bold">
            Total Amount: ₹ {(formData.totalAmount || 0).toFixed(2)}
          </div>
        </div>
      </div>

      {/* Financial Details */}
      <div className="mb-8 space-y-3 border border-black bg-gray-50/50 p-4 text-xs">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <span className="mb-1 block font-bold">Source of Funds:</span>
            <Input
              value={formData.fundSource || ""}
              onChange={(e) => handleChange("fundSource", e.target.value)}
              placeholder="e.g. Student Council / Club Funds"
              className="h-8 border-gray-300 bg-white text-xs text-black"
            />
          </div>
          <div>
            <span className="mb-1 block font-bold">
              Advance Amount Required (if any):
            </span>
            <Input
              value={formData.advanceAmount || ""}
              onChange={(e) => handleChange("advanceAmount", e.target.value)}
              placeholder="e.g. ₹ 5,000"
              className="h-8 border-gray-300 bg-white text-xs text-black"
            />
          </div>
        </div>
        <div>
          <span className="mb-1 block font-bold">
            Name of Recipient for Advance:
          </span>
          <Input
            value={formData.recipientName || ""}
            onChange={(e) => handleChange("recipientName", e.target.value)}
            placeholder="Full name of student recipient"
            className="h-8 w-full border-gray-300 bg-white text-xs text-black sm:w-1/2"
          />
        </div>
      </div>

      {/* Signatures */}
      <div className="flex flex-wrap justify-between gap-4 pt-12 text-xs">
        <div className="text-center">
          <div className="mb-1 w-48 border-b border-black" />
          <span className="font-bold">Club President / Secretary</span>
        </div>
        <div className="text-center">
          <div className="mb-1 w-48 border-b border-black" />
          <span className="font-bold">Faculty Incharge / Advisor</span>
        </div>
      </div>
    </div>
  );
}

export default SanctionForm;
