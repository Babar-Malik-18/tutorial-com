"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, GraduationCap, LogOut, Menu, Plus, Search, Settings, User, X } from "lucide-react";
import { Logo } from "./Logo";
import { navigation, areaLabels } from "./navigation";
import { Avatar, Badge } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { NotificationBell } from "./NotificationBell";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { useSession, homePathFor } from "@/lib/session/SessionProvider";
import { SiteFooter } from "./SiteFooter";
import { cn } from "@/lib/cn";

function matches(pathname, path) {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

/**
 * The one link that is current: the page link with the longest path that contains the current page, so the area's dashboard
 * is not also lit on its sub-pages. In-page anchors (/admin#approvals) are shortcuts, never the current page.
 */
function currentHref(items, pathname) {
  return items
    .filter((i) => !i.href.includes("#") && matches(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

function SidebarNav({ area, pathname, onNavigate }) {
  const { ready, user } = useSession();
  const guest = ready && !user;
  // Visitors see only public pages; personal ones would only send them to the sign-in page.
  const sections = navigation[area].filter((s) => !(guest && s.private)).map((s) => (guest ? { ...s, items: s.items.filter((i) => !i.private) } : s));
  const current = currentHref(sections.flatMap((s) => s.items), pathname);
  return (
    <nav aria-label={`${areaLabels[area] ?? "Main"} navigation`} className="flex flex-col gap-4 p-3">
      {sections.map((section, i) => (
        <div key={section.title ?? i} className={cn(i > 0 && "border-t border-line pt-4")}>
          {section.title && <p className="px-3 pb-2 text-caption-sm font-semibold tracking-wide text-subtle uppercase">{section.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              if (item.soon) {
                return (
                  <li key={item.label}>
                    <span
                      aria-disabled="true"
                      title={`Planned feature (SRS ${item.soon})`}
                      className="flex cursor-not-allowed items-center gap-3 rounded-control px-3 py-2 text-body-md text-subtle"
                    >
                      <Icon className="size-5" aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      <span className="rounded-full bg-neutral-bg px-2 text-caption-sm font-semibold text-muted">Soon</span>
                    </span>
                  </li>
                );
              }
              const active = item.href === current;
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-control px-3 py-2 text-body-md transition-colors",
                      active ? "bg-primary-soft font-semibold text-primary" : "text-body hover:bg-neutral-bg hover:text-ink",
                    )}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {guest && area === "student" && (
        <div className="rounded-card border border-line bg-neutral-bg p-3">
          <p className="text-body-md font-semibold text-ink">Learn with an account</p>
          <p className="mt-1 text-caption-md text-muted">Sign in to enrol, track your progress, save playlists and ask AskTutor about lessons.</p>
          <div className="mt-3 flex flex-col gap-2">
            <Button href="/signup" size="sm" onClick={onNavigate}>
              Create a free account
            </Button>
            <Button href="/login" size="sm" variant="secondary" onClick={onNavigate}>
              Sign in
            </Button>
          </div>
        </div>
      )}
    </nav>
  );
}

function HeaderSearch() {
  const router = useRouter();
  const onSubmit = (event) => {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get("q")?.toString().trim() ?? "";
    router.push(q ? `/explore?q=${encodeURIComponent(q)}` : "/explore");
  };
  return (
    <form role="search" onSubmit={onSubmit} className="mx-auto hidden w-full max-w-xl md:block">
      <label htmlFor="header-search" className="sr-only">
        Search courses
      </label>
      <div className="flex h-10 items-center rounded-full border border-line bg-page pr-1 pl-4 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
        <Search className="size-4 text-muted" aria-hidden="true" />
        <input id="header-search" name="q" type="search" placeholder="Search programming courses…" className="h-full flex-1 bg-transparent px-3 text-body-md text-ink outline-none placeholder:text-subtle" />
        <button type="submit" className="h-8 rounded-full bg-neutral-bg px-4 text-body-md font-medium text-ink hover:bg-line">
          Search
        </button>
      </div>
    </form>
  );
}

const NO_PROFILE = {};

function UserMenu() {
  const { user, activeMode, switchMode, hasRole } = useSession();
  const router = useRouter();
  const profile = useStoredValue(api.profiles.key(user.id), NO_PROFILE);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Signing out is confirmed on its own page (A08, M1-FE-5).
  const onSignOut = () => {
    setOpen(false);
    router.push("/logout");
  };

  const goToMode = (mode) => {
    switchMode(mode);
    setOpen(false);
    router.push(mode === "tutor" ? "/studio" : "/");
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account menu"
        className="rounded-full focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Avatar name={user.name} size="sm" src={profile.picture} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-card border border-line bg-surface p-2 shadow-overlay">
          <div className="border-b border-line px-3 pt-1 pb-3">
            <p className="truncate font-semibold text-ink">{user.name}</p>
            <p className="truncate text-caption-md text-muted">{user.email}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {user.roles.map((r) => (
                <Badge key={r} tone="info">
                  {r === "checker" ? "Content Checker" : r[0].toUpperCase() + r.slice(1)}
                </Badge>
              ))}
            </div>
          </div>
          <Link href="/profile" role="menuitem" onClick={() => setOpen(false)} className="mt-1 flex w-full items-center gap-2 rounded-control px-3 py-2 text-body-md text-ink hover:bg-neutral-bg">
            <User className="size-4" aria-hidden="true" />
            Your profile
          </Link>
          <Link href="/settings/profile" role="menuitem" onClick={() => setOpen(false)} className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-body-md text-ink hover:bg-neutral-bg">
            <Settings className="size-4" aria-hidden="true" />
            Settings
          </Link>
          {hasRole("tutor") && hasRole("student") && (
            <button
              type="button"
              role="menuitem"
              onClick={() => goToMode(activeMode === "tutor" ? "student" : "tutor")}
              className="mt-1 flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-body-md text-ink hover:bg-neutral-bg"
            >
              <ArrowLeftRight className="size-4" aria-hidden="true" />
              Switch to {activeMode === "tutor" ? "Student" : "Tutor"} mode
            </button>
          )}
          {!hasRole("tutor") && !hasRole("admin") && !hasRole("checker") && (
            <Link href="/become-tutor" role="menuitem" onClick={() => setOpen(false)} className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-body-md text-ink hover:bg-neutral-bg">
              <GraduationCap className="size-4" aria-hidden="true" />
              Become a Tutor
            </Link>
          )}
          <button type="button" role="menuitem" onClick={onSignOut} className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-body-md text-ink hover:bg-neutral-bg">
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * One shell for every role (no per-role duplication): header, sidebar on
 * desktop, slide-in drawer below 1024px. `area` picks the navigation config.
 */
export function AppShell({ area, children }) {
  const pathname = usePathname();
  const { user, ready, hasRole } = useSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = () => setDrawerOpen(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e) => e.key === "Escape" && setDrawerOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const homeHref = area === "student" ? "/" : homePathFor(user);

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 flex h-header items-center gap-1 border-b border-line bg-surface px-3 sm:gap-3 sm:px-4">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="rounded-control p-2 text-body hover:bg-neutral-bg lg:hidden"
          aria-label="Open navigation"
          aria-expanded={drawerOpen}
          aria-controls="mobile-drawer"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <Logo href={homeHref} className="h-9 w-auto sm:h-12 lg:h-14" />
        {areaLabels[area] && (
          <span className="hidden sm:inline-flex">
            <Badge tone="info" className="uppercase">
              {areaLabels[area]}
            </Badge>
          </span>
        )}
        <div className="min-w-0 flex-1">{area === "student" && <HeaderSearch />}</div>
        <div className="flex items-center gap-2">
          {area === "student" && (
            <Link href="/explore" aria-label="Search courses" className="inline-flex size-10 items-center justify-center rounded-full text-muted hover:bg-neutral-bg hover:text-ink md:hidden">
              <Search className="size-5" aria-hidden="true" />
            </Link>
          )}
          {area === "student" && hasRole("tutor") && (
            <Button href="/studio" variant="secondary" size="sm" className="hidden sm:inline-flex">
              <Plus className="size-4" aria-hidden="true" />
              Create
            </Button>
          )}
          {ready && user && <NotificationBell />}
          {ready && user && <UserMenu />}
          {ready && !user && (
            <>
              <Button href="/login" variant="ghost" size="sm">
                Sign in
              </Button>
              <Button href="/signup" size="sm" className="hidden sm:inline-flex">
                Sign up
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="flex">
        <aside className="sticky top-header hidden h-[calc(100vh-var(--spacing-header))] w-sidebar shrink-0 overflow-y-auto border-r border-line bg-surface lg:block">
          <SidebarNav area={area} pathname={pathname} />
        </aside>

        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-ink/45" onClick={closeDrawer} aria-hidden="true" />
            <div id="mobile-drawer" role="dialog" aria-modal="true" aria-label="Navigation" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-surface shadow-overlay">
              <div className="flex h-header items-center justify-between border-b border-line px-4">
                <Logo href={homeHref} className="h-10 w-auto" />
                <button type="button" onClick={closeDrawer} className="rounded-control p-2 hover:bg-neutral-bg" aria-label="Close navigation">
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
              <div className="overflow-y-auto">
                {area === "student" && (
                  <div className="p-3 pb-0 md:hidden">
                    <Link href="/explore" onClick={closeDrawer} className="flex items-center gap-2 rounded-control border border-line px-3 py-2 text-body-md text-muted">
                      <Search className="size-4" aria-hidden="true" /> Search courses
                    </Link>
                  </div>
                )}
                <SidebarNav area={area} pathname={pathname} onNavigate={closeDrawer} />
              </div>
            </div>
          </div>
        )}

        <main id="main" className="flex min-h-[calc(100vh-var(--spacing-header))] min-w-0 flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
          <div className="w-full flex-1">{children}</div>
          <SiteFooter />
        </main>
      </div>
    </div>
  );
}
