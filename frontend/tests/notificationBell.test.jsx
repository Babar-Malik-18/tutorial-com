import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const session = { user: { id: "u-admin", name: "Admin", roles: ["admin"] } };
let pathname = "/admin";
vi.mock("@/lib/session/SessionProvider", () => ({ useSession: () => session }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

import { api } from "@/lib/api";
import { writeKey } from "@/lib/storage/localStore";
import { NotificationBell } from "@/components/layout/NotificationBell";

const KEY = api.notifications.key("u-admin");
const notice = (id, minutesAgo, over = {}) => ({ id, category: "content", title: `Notice ${id}`, body: "", href: "/admin/approvals", createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(), readAt: null, ...over });
const alertBox = () => document.querySelector("[data-notice-alert]");
const push = (...items) => act(() => writeKey(KEY, [...items, ...api.notifications.list("u-admin")]));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T10:00:00Z") });
  pathname = "/admin";
  window.localStorage.clear();
  writeKey(KEY, [notice("old", 60)]);
});
afterEach(() => vi.useRealTimers());

describe("notification bell (F04, M9-FE-3)", () => {
  it("shows what each notification says, when it came, and where it leads", () => {
    writeKey(KEY, [notice("a", 5, { title: "New submission", body: "Video, from Ali." }), notice("b", 120, { category: "account", readAt: "2026-12-28T09:00:00Z", href: null })]);
    render(<NotificationBell />);
    fireEvent.click(screen.getByRole("button", { name: "Notifications, 1 unread" }));
    const first = screen.getByRole("link", { name: /New submission/ });
    expect(first).toHaveAttribute("href", "/admin/approvals");
    expect(within(first).getByText("Video, from Ali.")).toBeInTheDocument();
    expect(within(first).getByText("5 minutes ago")).toBeInTheDocument();
    expect(within(first).getByText("Unread")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Notice b/ })).toHaveAttribute("href", "/notifications");
  });

  it("alerts for what arrives while the page is open, not for older items, and goes away by itself", () => {
    render(<NotificationBell />);
    expect(alertBox()).toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    push(notice("new", 0, { body: "Video, from Ali." }));
    expect(within(screen.getByRole("status")).getByRole("link", { name: "Notice new" })).toHaveAttribute("href", "/admin/approvals");
    act(() => vi.advanceTimersByTime(8000));
    expect(alertBox()).toBeNull();
    expect(screen.getByRole("button", { name: "Notifications, 2 unread" })).toBeInTheDocument(); // it stays unread in the list
  });

  it("can be dismissed, counts the others, and marks the item read when it is opened", () => {
    render(<NotificationBell />);
    act(() => vi.advanceTimersByTime(1000));
    push(notice("two", 0), notice("one", 0));
    expect(within(alertBox()).getByRole("link", { name: "and 1 more" })).toHaveAttribute("href", "/notifications");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss this notification" }));
    expect(alertBox()).toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    push(notice("three", 0));
    fireEvent.click(within(alertBox()).getByRole("link", { name: "Notice three" }));
    expect(api.notifications.list("u-admin").find((n) => n.id === "three").readAt).not.toBeNull();
    expect(alertBox()).toBeNull();
  });

  it("shows no alert on the notifications page, where the list already shows it", () => {
    pathname = "/notifications";
    render(<NotificationBell />);
    act(() => vi.advanceTimersByTime(1000));
    push(notice("new", 0));
    expect(alertBox()).toBeNull();
  });
});
