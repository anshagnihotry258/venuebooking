import { createFileRoute } from "@tanstack/react-router";
import { SanctionPage } from "@/sanction/SanctionPage";

export const Route = createFileRoute("/_authenticated/sanction")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sanction Form — PEC Chandigarh Venue Booking" },
      {
        name: "description",
        content:
          "Generate PEC Event Permission and Financial Sanction PDFs directly in your browser.",
      },
      { property: "og:title", content: "Sanction Form — PEC Chandigarh" },
      {
        property: "og:description",
        content: "Create PEC Event Permission and Financial Sanction forms as PDF.",
      },
    ],
  }),
  component: SanctionPage,
});
