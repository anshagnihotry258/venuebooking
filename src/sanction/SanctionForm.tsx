import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ExpenditureItem, SanctionFormData } from "./types";

const BASIC_INFO_FIELDS: {
  label: string;
  name: keyof Pick<
    SanctionFormData,
    | "clubName"
    | "eventName"
    | "fromEventDate"
    | "toEventDate"
    | "venues"
    | "fromTime"
    | "toTime"
  >;
  type: string;
  placeholder?: string;
}[] = [
  {
    label: "Name of Club/Technical Society",
    name: "clubName",
    type: "text",
    placeholder: "Enter club/society name...",
  },
  {
    label: "Event Name",
    name: "eventName",
    type: "text",
    placeholder: "Enter event name...",
  },
  {
    label: "From Date",
    name: "fromEventDate",
    type: "date",
  },
  {
    label: "To Date",
    name: "toEventDate",
    type: "date",
  },
  {
    label: "Venue(s)",
    name: "venues",
    type: "text",
    placeholder: "Enter venue...",
  },
  {
    label: "From Time",
    name: "fromTime",
    type: "time",
  },
  {
    label: "To Time",
    name: "toTime",
    type: "time",
  },
];

export function SanctionForm({
  formData,
  onFormDataChange,
}: {
  formData: SanctionFormData;
  onFormDataChange: (data: SanctionFormData) => void;
}) {
  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const { name, value } = e.target;
    onFormDataChange({ ...formData, [name]: value });
  }

  function addExpenditureItem() {
    const newItem: ExpenditureItem = {
      id: Date.now().toString(),
      description: "",
      cost: 0,
      quantity: 1,
      justification: "",
    };
    onFormDataChange({
      ...formData,
      expenditureItems: [...formData.expenditureItems, newItem],
    });
    toast.success("Expenditure item added");
  }

  function updateExpenditureItem(
    id: string,
    field: keyof Omit<ExpenditureItem, "id">,
    value: string,
  ) {
    const updatedItems = formData.expenditureItems.map((item) => {
      if (item.id !== id) return item;
      return {
        ...item,
        [field]:
          field === "cost" || field === "quantity"
            ? Number.parseFloat(value) || 0
            : value,
      };
    });

    const totalAmount = updatedItems.reduce(
      (sum, item) => sum + item.cost * item.quantity,
      0,
    );

    onFormDataChange({
      ...formData,
      expenditureItems: updatedItems,
      totalAmount,
    });
  }

  function removeExpenditureItem(id: string) {
    const updatedItems = formData.expenditureItems.filter((item) => item.id !== id);
    const totalAmount = updatedItems.reduce(
      (sum, item) => sum + item.cost * item.quantity,
      0,
    );
    onFormDataChange({
      ...formData,
      expenditureItems: updatedItems,
      totalAmount,
    });
    toast.success("Expenditure item removed");
  }

  return (
    <div className="space-y-4">
      <div className="text-center mb-2">
        <h2 className="text-lg font-bold text-foreground">
          Event Permission &amp; Financial Sanction
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Fill out the details for event permission and funding
        </p>
      </div>

      {/* Basic Event Information */}
      <div className="space-y-3">
        {BASIC_INFO_FIELDS.map((field) => (
          <div
            key={field.name}
            className="grid grid-cols-1 gap-1 sm:grid-cols-2 sm:items-center sm:gap-2"
          >
            <Label htmlFor={field.name} className="text-xs font-medium">
              {field.label}
            </Label>
            <Input
              id={field.name}
              name={field.name}
              type={field.type}
              value={formData[field.name]}
              onChange={handleChange}
              placeholder={field.placeholder}
              className="h-8 text-sm"
            />
          </div>
        ))}
      </div>

      {/* Event Description */}
      <div className="space-y-1">
        <Label htmlFor="eventDescription" className="text-xs font-medium">
          Brief Event Description
        </Label>
        <Textarea
          id="eventDescription"
          name="eventDescription"
          value={formData.eventDescription}
          onChange={handleChange}
          placeholder="Provide a brief description of your event..."
          className="min-h-[68px] resize-y text-sm"
          rows={2}
        />
      </div>

      {/* Expenditure Details */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-sm font-semibold">Expenditure Details</Label>
          <Button
            type="button"
            onClick={addExpenditureItem}
            variant="outline"
            size="sm"
            className="h-7 px-2 text-xs"
          >
            <Plus className="mr-1 size-3" />
            Add Item
          </Button>
        </div>

        <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
          {formData.expenditureItems.map((item) => (
            <Card key={item.id} className="p-3">
              <div className="space-y-2">
                <div>
                  <Label className="mb-1 block text-xs font-medium">Description</Label>
                  <Input
                    value={item.description}
                    onChange={(e) =>
                      updateExpenditureItem(item.id, "description", e.target.value)
                    }
                    placeholder="Item description..."
                    className="h-7 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="mb-1 block text-xs font-medium">
                      Cost Per Unit (₹)
                    </Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.cost}
                      onChange={(e) =>
                        updateExpenditureItem(item.id, "cost", e.target.value)
                      }
                      className="h-7 text-xs"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <Label className="mb-1 block text-xs font-medium">Quantity</Label>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={item.quantity}
                      onChange={(e) =>
                        updateExpenditureItem(item.id, "quantity", e.target.value)
                      }
                      className="h-7 text-xs"
                      placeholder="1"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Label className="mb-1 block text-xs font-medium">Justification</Label>
                    <Input
                      value={item.justification}
                      onChange={(e) =>
                        updateExpenditureItem(item.id, "justification", e.target.value)
                      }
                      placeholder="Justification..."
                      className="h-7 text-xs"
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      type="button"
                      onClick={() => removeExpenditureItem(item.id)}
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10"
                      aria-label="Remove item"
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}

          {formData.expenditureItems.length === 0 ? (
            <div className="rounded-lg border-2 border-dashed border-border py-4 text-center text-muted-foreground">
              <p className="text-xs">No expenditure items added yet.</p>
              <p className="mt-1 text-xs">Click &ldquo;Add Item&rdquo; to add expenses.</p>
            </div>
          ) : null}
        </div>

        {formData.expenditureItems.length > 0 ? (
          <div className="rounded-lg border border-success/40 bg-success/10 p-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Total Cost:</span>
              <span className="text-lg font-bold text-success">
                ₹{formData.totalAmount.toFixed(2)}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Financial Details */}
      <div className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="fundSource" className="text-xs font-medium">
            Fund Source
          </Label>
          <Input
            id="fundSource"
            name="fundSource"
            type="text"
            value={formData.fundSource}
            onChange={handleChange}
            placeholder="e.g., Club Fund, College Fund..."
            className="h-8 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="advanceAmount" className="text-xs font-medium">
              Advance Amount (₹)
            </Label>
            <Input
              id="advanceAmount"
              name="advanceAmount"
              type="number"
              value={formData.advanceAmount}
              onChange={handleChange}
              placeholder="0.00"
              className="h-8 text-sm"
              min="0"
              step="0.01"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="recipientName" className="text-xs font-medium">
              Recipient Name
            </Label>
            <Input
              id="recipientName"
              name="recipientName"
              type="text"
              value={formData.recipientName}
              onChange={handleChange}
              placeholder="Recipient name..."
              className="h-8 text-sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
