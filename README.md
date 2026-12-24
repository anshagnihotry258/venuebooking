# PEC Venue Booking Portal

Official **Club & Society Venue Booking, Permission Letter, Post-Event Report, and Financial Sanction Portal** for **Punjab Engineering College (Deemed to be University), Chandigarh** — Office of the Dean of Student Affairs (DSA).

Built with **TanStack Start**, **React 19**, **Tailwind CSS v4**, and **Supabase** (Auth, Postgres with RLS & RPCs, and Storage).

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Application Routes](#application-routes)
- [Project Structure](#project-structure)
- [Database & Migrations](#database--migrations)
- [Environment Variables](#environment-variables)
- [Local Development](#local-development)
- [Deployment (Vercel)](#deployment-vercel)
- [Weekly Backups](#weekly-backups)
- [Admin Contact](#admin-contact)

---

## Features

### 1. Authentication & Role-Based Access
- Username-based sign-in mapped internally to a synthetic email domain (`username@venue-booking-pec.vercel.app`) via Supabase Auth.
- Two roles enforced at the database level via Row Level Security (RLS) and `SECURITY DEFINER` RPCs:
  - **`org` (Clubs & Societies):** Scoped strictly to their own bookings, reports, and sanctions.
  - **`admin` (DSA / Admin):** Cross-organization visibility, editing/cancellation authority, report approval, blacklisting, venue booking toggles, and admin overrides for past dates or closed venues.
- **Club Blacklist System:** Admins can blacklist/unblacklist any club with an optional reason. Blacklisted clubs cannot create new bookings and see a clear notice with admin contact details.

### 2. Docify Permission & Venue Booking (`/book`)
- Integrated **50/50 split-pane workspace** with a draggable middle slider (double-click to reset) and a **double-buffered live PDF preview** that updates smoothly without flashing.
- Supports three document types:
  - **Room Permission** — excludes `Auditorium` (since it has its own performa) and lets clubs select one or more lecture/tutorial rooms with a `Venue (for letter)` field.
  - **Auditorium Permission** — auto-selects the Auditorium and includes an optional free-text **Additional Venue** field reflected in the generated PDF.
  - **Application Letter** — general printable DSA/faculty application letter.
- **Multi-day & multi-venue booking:** Group multiple dates together (with uniform or per-day timings) under a single `booking_group_id` so multi-day events appear as **one unified event** across the portal.
- **Three booking actions** (with bottom hover tooltips):
  1. **Download PDF Only** — downloads the permission letter without creating a booking.
  2. **Confirm Booking Only** — creates the booking in Supabase.
  3. **Confirm & Download PDF** — creates the booking, downloads the PDF, and **auto-attaches the generated PDF** to the booking in Supabase Storage (`event-reports/permissions/...`).
- **Server-side Clash Detection:** Uses standard interval overlap (`new_start < existing_end AND new_end > existing_start`). Any clash rejects the entire booking atomically and lists all conflicting venues/times. Cancelled bookings never block a room.
- **Past-date & Closed-venue Guards:** Non-admin clubs cannot book past dates or rooms switched OFF by Admin (enforced both in the UI and inside the Postgres RPCs).

### 3. Checkmarks & Sequential Post-Event Report Gate (`/reports`)
- Each confirmed event tracks two checkmarks:
  - **Event Done** — checked by the club after the event concludes.
  - **Permission Signed** — checked **only by Admin** (protected by database trigger).
- Clubs can submit a post-event report only after **both** checkmarks are ticked.
- **Strict Sequential Gate:** Once a booking requires a report, clubs cannot book a new venue until their report (or cancellation request) is **approved by Admin**.
- **Report Requirements:**
  - Exact club name (from login) & event name (from the booking)
  - Brief description (**minimum 100 words**, not characters)
  - Points of Contact (POCs) & **exact student attendance count**
  - Mandatory **event report PDF** upload
  - Mandatory **minimum 4 event images**
  - Optional sanction photo & Google Drive video link (viewable by everyone)
- **Event Cancellation Flow:** If an event is cancelled, the club submits a cancellation confirmation by typing `"event cancelled"`, which Admin reviews and approves to unlock future bookings.
- **Status Bar:** A persistent top bar shows whether the logged-in club is **Cleared** or **Blocked** (pending report / review / blacklisted).

### 4. Financial Sanction Generator (`/sanction`)
- Matches the official **PEC Financial Sanction Performa** (Cha-Ching layout) in a 50/50 split-pane editor with live double-buffered PDF preview.
- **Auto-filled & Locked Club Name:** Automatically populates and locks `Name of Club/Technical Society` from the logged-in club (admins can edit freely).
- **One-Click Prefill from Bookings:** Clicking **Sanction** from Booking Confirmation, Booking Details, or the Bookings table opens `/sanction` pre-filled with the club, event name, date(s), venue(s), and timing.
- **Drafts & History:** Save drafts, update existing forms, auto-save on PDF download, reopen/edit, and delete saved sanctions stored in `public.sanctions`.

### 5. Campus Views & Booking Management
- **Dashboard (`/dashboard`):** Upcoming bookings, quick stats, and report status.
- **Availability (`/availability`):** Check venue status for any date and time slot, see **Closed** badges for disabled rooms, and click an available slot to book directly.
- **Calendar (`/calendar`):** Shared monthly calendar with dots marking booked dates and click-to-view booking details.
- **My Bookings (`/my-bookings`):** Grouped event list for the logged-in club with View, Edit (re-runs clash detection), Cancel, Checkmark, Report, and Sanction actions.
- **Account (`/account`):** Account & organization details and password management.

### 6. Admin Console (`/all-bookings`) & Club Status (`/club-status`)
- **Admin Console (`/all-bookings`):**
  - KPI overview across all organizations.
  - **Venue Booking Switches** — ON/OFF toggles to disable/re-enable booking per room (Admin can still override).
  - **Club Blacklist Management** — dropdown selector, optional reason, and one-click unblacklist.
  - **All Bookings** & **Reports & Approvals** tabs, plus **Book for a club**.
- **Club Status (`/club-status` — admin-only):**
  - KPI summary of total clubs, events booked, total sanction amount, blacklisted clubs, and closed venues.
  - Searchable & sortable **Club & Society Summary** table (Name A–Z, Most Bookings, Highest Sanction, Most Done, Most Cancelled, Pending Reports, Blacklisted First) with quick Blacklist/Unblacklist actions.
  - **Download Full Backup (`.zip`)** with date-range filter and optional sanction PDF generation.

### 7. UI & Themes
- Compact **single-row sticky navbar** with responsive mobile/tablet dropdown menu.
- Three built-in themes cycling on click: **Default (PEC Classic)** → **Dark** → **Graphite Emerald**.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | [TanStack Start](https://tanstack.com/start) (`1.170.1`), TanStack Router (`1.171.0`), TanStack Query (`5.101.1`) |
| UI | React `19.2`, Tailwind CSS `v4`, Radix UI primitives, Lucide icons, Sonner toasts |
| PDF Generation & Preview | `@react-pdf/renderer` (`4.9.2`), `react-pdf` (`11.1.0`) with double-buffered rendering |
| Backups & Utilities | `jszip`, `date-fns`, `zod`, `react-hook-form`, `recharts` |
| Backend & Database | Supabase (Auth, PostgreSQL, RLS, `SECURITY DEFINER` RPCs, Storage) |
| Build & Runtime | Vite `8.1.5`, Nitro (`3.0.260603-beta`), TypeScript `5.8.3` |

---

## Application Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Login & organization sign-in |
| `/dashboard` | Authenticated | Club/admin summary and upcoming events |
| `/book` | Authenticated | Docify permission letter generator & venue booking |
| `/availability` | Authenticated | Real-time venue availability checker & quick book |
| `/calendar` | Authenticated | Shared campus monthly calendar |
| `/my-bookings` | Club / Org | Own grouped bookings, edit, cancel, checkmarks, reports |
| `/reports` | Authenticated | Submit/track post-event reports & cancellation requests |
| `/sanction` | Authenticated | Financial sanction performa editor, PDF preview & history |
| `/account` | Authenticated | Account info & settings |
| `/club-status` | **Admin only** | Club summary table, sorting & full `.zip` backup exporter |
| `/all-bookings` | **Admin only** | Admin console: all bookings, reports, blacklist & venue switches |

---

## Project Structure

```text
├── public/                     # Static assets (PEC logo, seal, etc.)
├── src/
│   ├── assets/                 # Bundled images (pec-logo.png)
│   ├── components/             # Shared UI & domain components
│   │   ├── ui/                 # Radix/shadcn UI primitives
│   │   ├── AdminReportsTable.tsx
│   │   ├── BookingConfirmation.tsx
│   │   ├── BookingDetailDialog.tsx
│   │   ├── BookingForm.tsx
│   │   ├── BookingsManager.tsx
│   │   ├── EventCancelDialog.tsx
│   │   ├── EventReportDialog.tsx
│   │   ├── ReportReviewDialog.tsx
│   │   ├── SplitPane.tsx       # Reusable 50/50 draggable split pane
│   │   ├── StatusBadge.tsx
│   │   └── StatusBar.tsx       # Persistent booking gate status bar
│   ├── docify/                 # Room/Auditorium/Letter permission generator
│   │   ├── DocifyBookingPage.tsx
│   │   ├── Documents.tsx
│   │   ├── PECHeader.tsx
│   │   └── types.ts
│   ├── integrations/supabase/  # Supabase client & generated DB types
│   ├── lib/                    # Data hooks, server functions, theme, backup exporter
│   │   ├── backupExport.ts     # Structured .zip backup generator (jszip)
│   │   ├── booking.functions.ts# TanStack Start server functions (RPC wrappers)
│   │   ├── campus.ts           # Helpers, constants, word count, email domain
│   │   ├── data.ts             # React Query hooks & multi-day grouping helpers
│   │   ├── session.tsx         # Auth/org/admin session hook
│   │   └── theme.tsx           # Default -> Dark -> Graphite Emerald switcher
│   ├── routes/                 # File-based TanStack Router routes
│   │   ├── __root.tsx
│   │   ├── index.tsx
│   │   └── _authenticated/
│   ├── sanction/               # Financial sanction form & double-buffered PDF viewer
│   │   ├── LivePdfPreview.tsx
│   │   ├── PaperViewer.tsx     # Double-buffered react-pdf viewer
│   │   ├── SanctionDocument.tsx
│   │   ├── SanctionForm.tsx
│   │   ├── SanctionPage.tsx
│   │   ├── SanctionWorkspace.tsx
│   │   ├── types.ts
│   │   └── usePdfPreview.ts
│   ├── router.tsx
│   └── styles.css              # Tailwind v4 theme tokens (Default, Dark, Emerald)
├── supabase/
│   └── migrations/             # Ordered SQL schema, RLS, RPC & storage migrations
├── package.json
└── vite.config.ts
```

---

## Database & Migrations

Run the SQL migrations in **`supabase/migrations/`** in chronological order inside **Supabase Dashboard → SQL Editor**:

1. `20260828125057_fe60c085-cd1d-43db-8d88-2c5e222a6aff.sql` — Base schema (`organizations`, `venues`, `bookings`, `booking_venues`, roles, RLS, clash detection)
2. `20260828125126_477f46d5-fd6b-43bf-9819-1e502e3d6ae5.sql` — Schema updates
3. `20260829064302_a9492b62-8d6f-427f-9490-edb8714105e8.sql` — Functions & policies
4. `20260829064351_c1a03e7b-ec07-4695-a940-13ee5a722797.sql` — Updates
5. `20260829064506_68b171d4-be48-4958-859f-1e2a46151602.sql` — Updates
6. `20260830071233_b46c8cb0-ea2b-4531-92aa-d11c30bb3714.sql` — Updates
7. `20261222000000_event_reports_and_booking_gate.sql` — `event_reports` table, `event-reports` storage bucket & policies, sequential booking gate
8. `20261222010000_checkmarks_blacklist_and_permissions.sql` — `event_done` / `permission_signed` triggers, club blacklist columns & RPCs
9. `20261222020000_club_status_sanctions_venue_toggle.sql` — `venues.booking_enabled`, `bookings.permission_pdf_path`, `sanctions` table & RLS, past-date & closed-venue booking guards
10. `20261224120000_report_student_count_and_min_images.sql` — `event_reports.student_count` and minimum 4 event images enforcement

> **Storage Bucket:** Uploaded report PDFs, event images, sanction photos, and auto-attached Docify permission letters are stored in the private Supabase Storage bucket **`event-reports`**.

---

## Environment Variables

Create a `.env` file in the project root (never commit it — it is gitignored) and configure the same keys in **Vercel → Settings → Environment Variables**:

```env
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
SUPABASE_URL=https://<your-project>.supabase.co
SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
```

---

## Local Development

Requires **Node.js** and **npm**.

```sh
# Install dependencies
npm install

# Start local dev server
npm run dev

# Type-check the project
npx tsc --noEmit

# Build for production
npm run build

# Preview production build locally
npm run preview
```

Linting and formatting:

```sh
npm run lint
npm run format
```

---

## Deployment (Vercel)

1. Push commits to the `main` branch on GitHub.
2. In Vercel, ensure all four Supabase environment variables above are set for **Production** (and Preview if needed).
3. Deploy from `main` (Vercel auto-deploys on push, or trigger via **Create Deployment**).
4. Optional custom `.vercel.app` domain: **Vercel → Settings → Domains → Edit**.

---

## Weekly Backups

Because Supabase's free tier does not include automated backups, admins can download a complete snapshot anytime from **`/club-status` → Download Full Backup (.zip)**.

The exported archive is organized as:

```text
PEC_Backup_<from-date>_to_<to-date>/
├── summary_clubs.csv
├── summary_bookings.csv
├── summary_sanctions.csv
├── summary_venues.csv
├── backup_notes.txt                   # Only present if any file was skipped
└── <CLUB>/
    ├── <date>_<event>_<venues>_<id>/
    │   ├── details.txt                # Schedule, checkmarks, report text, POCs, video link
    │   ├── permission_letter.pdf      # Auto-attached Docify permission letter
    │   ├── event_report.pdf           # Submitted post-event report PDF
    │   ├── sanction_photo.*           # Optional sanction photo from report
    │   ├── event_images/              # Uploaded event photos
    │   ├── sanction.txt               # Linked sanction details
    │   └── sanction.pdf               # Optional auto-rendered sanction PDF
    └── Unlinked_Sanctions/            # Sanctions saved without a linked booking
```

---

## Admin Contact

For access changes, club blacklists, past-date overrides, or closed-venue requests:

**Admin - Ansh (`7259490848`)**
