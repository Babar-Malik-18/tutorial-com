import { describe, expect, it } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import { Pagination, usePaged } from "@/components/ui/Table";

const items = Array.from({ length: 23 }, (_, i) => i + 1);

describe("usePaged (owner's request, 2026-12-15)", () => {
  it("shows one page at a time and starts again when the filter changes", () => {
    const { result, rerender } = renderHook(({ list, key }) => usePaged(list, 10, key), { initialProps: { list: items, key: "all" } });
    expect(result.current.shown).toEqual(items.slice(0, 10));
    act(() => result.current.pager.onPage(2));
    expect(result.current.shown).toEqual([21, 22, 23]);
    rerender({ list: items.slice(0, 15), key: "all" }); // fewer items: stays on the last page there is
    expect(result.current.page).toBe(1);
    rerender({ list: items, key: "unread" });
    expect(result.current.page).toBe(0);
  });

  it("renders page controls only when there is more than one page", () => {
    const { rerender } = render(<Pagination page={0} pageSize={10} total={8} onPage={() => {}} label="Pages" />);
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
    rerender(<Pagination page={1} pageSize={10} total={23} onPage={() => {}} label="Pages" />);
    expect(screen.getByRole("navigation", { name: "Pages" })).toHaveTextContent("Showing 11–20 of 23");
  });
});
