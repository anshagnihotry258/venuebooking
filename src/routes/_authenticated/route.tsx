import { createFileRoute, Link, Outlet, redirect, useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Menu } from "lucide-react";
import { useState } from "react";

import pecLogo from "@/assets/pec-logo.png";
import { StatusBar } from "@/components/StatusBar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { ADMIN_CONTACT_TEXT } from "@/lib/campus";
import { useSession } from "@/lib/session";
import { ThemeToggle } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { ToggleButton } from "@/components/ui/toggle-button";


export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/" });
    return { user: data.user };
  },
  component: AppShell,
});

type NavItem = { to: string; label: string };

const NAV: NavItem[] = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/availability", label: "Availability" },
  { to: "/book", label: "Book a Venue" },
  { to: "/calendar", label: "Calendar" },
  { to: "/sanction", label: "Sanction" },
  { to: "/account", label: "Account" },
];

function AppShell() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const isWidePage =
    location.pathname.startsWith("/sanction") ||
    location.pathname.startsWith("/book");

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  }

  const links: NavItem[] = session?.isAdmin
    ? [
        ...NAV.filter((link) => link.to !== "/my-bookings"),
        { to: "/club-status", label: "Club Status" },
        { to: "/all-bookings", label: "Admin Console" },
      ]
    : NAV.filter((link) => link.to !== "/reports");

  return (
    <div className="glass-app flex min-h-screen flex-col bg-background">
      <header className="glass-header sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="h-[3px] w-full bg-primary" />
        <div className="flex h-14 max-w-[1600px] items-center gap-3 px-4">
          {/* Brand */}
          <Link to="/dashboard" className="flex shrink-0 items-center gap-2.5">
            <img
              src={pecLogo}
              alt="Punjab Engineering College logo"
              className="h-8 w-auto shrink-0 rounded bg-white p-0.5 ring-1 ring-border/70"
            />
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-tight text-foreground">
                PEC Venue Booking
              </p>
              <p className="max-w-[190px] truncate text-[11px] text-muted-foreground">
                {session?.isAdmin
                  ? "Dean of Student Affairs"
                  : (session?.organization?.name ?? "Club & Society Portal")}
              </p>
            </div>
          </Link>

          {/* Desktop single-row nav */}
          <nav className="hidden min-w-0 flex-1 items-center gap-0 overflow-x-auto [scrollbar-width:none] lg:flex 2xl:gap-0.5 [&::-webkit-scrollbar]:hidden">
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                activeProps={{
                  className: "bg-primary/10 text-primary font-semibold",
                }}
                className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground 2xl:px-2.5"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* User box: username + logout */}
          <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1 text-sm">
            {session?.username ? (
              <span className="font-medium text-foreground">
                {session.username}
              </span>
            ) : null}
            <Button
              size="icon"
              variant="ghost"
              className="p-1.5 rounded-md hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              aria-label="Logout"
              onClick={signOut}
            >
              <LogOut className="size-3.5" /> 
            </Button>
          </div>

          {/* Theme toggle */}
          <ThemeToggle className="ml-2" />

          {/* UI options toggle button */}
          <ToggleButton
            aria-label="Show UI options"
            className="ml-2"
          />

          {/* Mobile / tablet dropdown nav */}
          <nav
            className={cn(
              "glass-nav border-t border-border bg-card px-3 py-2 lg:hidden",
              open ? "block" : "hidden",
            )}
          >
            <ul className="flex flex-col gap-0.5 text-sm">
              {links.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    onClick={() => setOpen(false)}
                    activeProps={{
                      className: "bg-primary/10 text-primary font-semibold",
                    }}
                    className="block rounded-md px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li className="mt-1 border-t border-border pt-1 sm:hidden">
                <button
                  onClick={signOut}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <LogOut className="size-3.5" /> Logout
                </button>
              </li>
            </ul>
          </nav>
        </div>
        <nav
          className={cn(
            "glass-nav border-t border-border bg-card px-3 py-2 lg:hidden",
            open ? "block" : "hidden",
          )}
        >
          <ul className="flex flex-col gap-0.5 text-sm">
            {links.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  onClick={() => setOpen(false)}
                  activeProps={{
                    className: "bg-primary/10 text-primary font-semibold",
                  }}
                  className="block rounded-md px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="mt-1 border-t border-border pt-1 sm:hidden">
              <button
                onClick={signOut}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <LogOut className="size-3.5" /> Logout
              </button>
            </li>
          </ul>
        </nav>
      </header>

      <StatusBar />

      <main
        className={cn(
          "mx-auto w-full flex-1",
          isWidePage ? "max-w-none px-3 py-3" : "max-w-6xl px-4 py-6",
        )}
      >
        <Outlet />
      </main>

      <footer className="border-t border-border py-4 text-center text-xs text-muted-foreground">
        <p>
          Punjab Engineering College (Deemed to be University), Chandigarh · Office of Dean of
          Student Affairs
        </p>
        <p className="mt-1 font-medium text-foreground/80">{ADMIN_CONTACT_TEXT}</p>
      </footer>
    </div>
  );
}
