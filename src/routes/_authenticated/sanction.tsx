import { createFileRoute } from "@tanstack/react-router";
import { SanctionPage, type SanctionPrefill } from "@/sanction/SanctionPage";

export const Route = createFileRoute("/_authenticated/sanction")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): SanctionPrefill => ({
    bookingId: typeof search["bookingId"] === "string" ? search["bookingId"] : undefined,
    clubName: typeof search["clubName"] === "string" ? search["clubName"] : undefined,
    eventName: typeof search["eventName"] === "string" ? search["eventName"] : undefined,
    eventDate: typeof search["eventDate"] === "string" ? search["eventDate"] : undefined,
    venues: typeof search["venues"] === "string" ? search["venues"] : undefined,
    time: typeof search["time"] === "string" ? search["time"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sanction Form — PEC Chandigarh Venue Booking" },
      {
        name: "description",
        content:
          "Generate, save, and manage PEC Event Permission and Financial Sanction PDFs directly in your browser.",
      },
      { property: "og:title", content: "Sanction Form — PEC Chandigarh" },
      {
        property: "og:description",
        content: "Create and save PEC Event Permission and Financial Sanction forms as PDF.",
      },
    ],
  }),
  component: SanctionRouteComponent,
});

function SanctionRouteComponent() {
  const prefill = Route.useSearch();
  return <SanctionPage prefill={prefill} />;
}
