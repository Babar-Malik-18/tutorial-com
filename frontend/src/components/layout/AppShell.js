"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, BookOpen, Clapperboard, GraduationCap, LogOut, Menu, Plus, Search, Settings, Upload, User, X } from "lucide-react";
import { Logo } from "./Logo";
import { navigation, areaLabels } from "./navigation";
import { Avatar, Badge } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { NotificationBell } from "./NotificationBell";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { writeKey } from "@/lib/storage/localStore";
import { useSession, homePathFor } from "@/lib/session/SessionProvider";
import { SiteFooter } from "./SiteFooter";
import { HeaderSearch } from "./HeaderSearch";
import { MiniPlayer } from "@/components/watch/MiniPlayer";
import { cn } from "@/lib/cn";

function matches(pathname, path) {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

/**
 * The one link that is current: the page link with the longest path that contains the current page, so the area's dashboard
 * is not also lit on its sub-pages. In-page anchors (#section) are shortcuts, never the current page.
 */
function currentHref(items, pathname) {
  return items
    .filter((i) => !i.href.includes("#") && matches(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/** Remembers whether the desktop sidebar is collapsed to an icon rail (like YouTube's mini guide). */
const SIDEBAR_KEY = "tutorial-com:sidebar-collapsed";

function SidebarNav({ area, pathname, onNavigate, mini = false }) {
  const { ready, user } = useSession();
  const guest = ready && !user;
  // Visitors see only public pages; personal ones would only send them to the sign-in page.
  const sections = navigation[area]
    .filter((s) => !(guest && s.private))
    .map((s) => ({ ...s, items: s.items.filter((i) => !(guest && i.private)) }));
  const current = currentHref(sections.flatMap((s) => s.items), pathname);
  return (
    <nav aria-label={`${areaLabels[area] ?? "Main"} navigation`} className={cn("flex flex-col", mini ? "gap-2 p-1.5" : "gap-4 p-3")}>
      {sections.map((section, i) => (
        <div key={section.title ?? i} className={cn(i > 0 && (mini ? "border-t border-line pt-2" : "border-t border-line pt-4"))}>
          {section.title && !mini && <p className="px-3 pb-2 text-caption-sm font-semibold tracking-wide text-subtle uppercase">{section.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              if (item.soon && mini) return null;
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
                    title={mini ? item.label : undefined}
                    className={cn(
                      "rounded-control transition-colors",
                      mini ? "flex flex-col items-center gap-1 px-1 py-2.5 text-center text-[11px] leading-tight" : "flex items-center gap-3 px-3 py-2 text-body-md",
                      active ? "bg-primary-soft font-semibold text-primary" : "text-body hover:bg-neutral-bg hover:text-ink",
                    )}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden="true" />
                    <span className={cn(mini && "line-clamp-2 w-full break-words")}>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {guest && area === "student" && !mini && (
        <div className="rounded-card border border-line bg-neutral-bg p-3">
          <p className="text-body-md font-semibold text-ink">Learn with an account</p>
          <p className="mt-1 text-caption-md text-muted">Sign in to enroll, track your progress, save playlists and ask AskTutor about lessons.</p>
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

const NO_PROFILE = {};

/** Closes a popup menu on an outside click or Escape. */
function useDismiss(open, setOpen, ref) {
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
  }, [open, setOpen, ref]);
}

const CREATE_OPTIONS = [
  { href: "/studio/new?type=video", icon: Upload, label: "Upload a video", text: "One standalone lesson" },
  { href: "/studio/new?type=course", icon: BookOpen, label: "Create a course", text: "Sections of lessons" },
  { href: "/studio", icon: Clapperboard, label: "Open Tutor Studio", text: "Dashboard, content and earnings" },
];

/** The header "Create" menu for Tutors (H01): each choice opens its form directly, in Tutor mode. */
function CreateMenu() {
  const { switchMode } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);
  return (
    <div className="relative hidden sm:block" ref={ref}>
      <Button variant="secondary" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu">
        <Plus className="size-4" aria-hidden="true" />
        Create
      </Button>
      {open && (
        <div role="menu" aria-label="Create" className="absolute right-0 z-50 mt-2 w-72 rounded-card border border-line bg-surface p-2 shadow-overlay">
          {CREATE_OPTIONS.map(({ href, icon: Icon, label, text }) => (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={() => {
                switchMode("tutor");
                setOpen(false);
              }}
              className="flex items-start gap-3 rounded-control px-3 py-2.5 hover:bg-neutral-bg"
            >
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span className="block text-body-md font-medium text-ink">{label}</span>
                <span className="block text-caption-md text-muted">{text}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, activeMode, switchMode, hasRole } = useSession();
  const router = useRouter();
  const profile = useStoredValue(api.profiles.key(user.id), NO_PROFILE);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);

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
  const collapsed = useStoredValue(SIDEBAR_KEY, false) === true;
  const closeDrawer = () => setDrawerOpen(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e) => e.key === "Escape" && setDrawerOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const homeHref = area === "student" ? "/" : homePathFor(user);

  return (
    <div className="min-h-viewport">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 flex h-header items-center gap-1 border-b border-line bg-surface px-3 sm:gap-3 sm:px-4">
        <button
          type="button"
          onClick={() => writeKey(SIDEBAR_KEY, !collapsed)}
          className="hidden rounded-control p-2 text-body hover:bg-neutral-bg lg:inline-flex"
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          aria-expanded={!collapsed}
          aria-controls="desktop-sidebar"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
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
          {ready && user && hasRole("tutor") && (area === "student" || area === "tutor") && <CreateMenu />}
          {ready && user && <NotificationBell />}
          {ready && user && <UserMenu />}
          {ready && !user && (
            <>
              <Button href="/login" variant="ghost" size="sm">
                Sign in
              </Button>
              <Button href="/signup" size="sm" className="max-sm:hidden">
                Sign up
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="flex">
        <aside
          id="desktop-sidebar"
          className={cn("sticky top-header hidden h-[calc(100vh/var(--app-zoom)-var(--spacing-header))] shrink-0 overflow-y-auto border-r border-line bg-surface transition-[width] duration-200 lg:block", collapsed ? "w-[84px]" : "w-sidebar")}
        >
          <SidebarNav area={area} pathname={pathname} mini={collapsed} />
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

        <main id="main" className="flex min-h-[calc(100vh/var(--app-zoom)-var(--spacing-header))] min-w-0 flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
          <div className="w-full flex-1">{children}</div>
          <SiteFooter />
        </main>
      </div>
      {area === "student" && user && <MiniPlayer />}
    </div>
  );
}
