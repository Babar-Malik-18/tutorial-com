import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/interactive";
import { Avatar, ProgressBar } from "@/components/ui/display";
import { CourseCard } from "@/components/course/CourseCard";
import { catalog } from "@/lib/api/mock";
import { ViewsChart } from "@/components/studio/ViewsChart";
import { DataTable } from "@/components/ui/Table";
import { FilterBar, matchesText } from "@/components/ui/FilterBar";

describe("Button", () => {
  it("calls onClick and is disabled while loading", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<Button loading onClick={onClick}>Save</Button>);
    expect(screen.getByRole("button", { name: /save/i })).toBeDisabled();
  });
  it("renders a link when href is set", () => {
    render(<Button href="/explore">Explore</Button>);
    expect(screen.getByRole("link", { name: "Explore" })).toHaveAttribute("href", "/explore");
  });
});

describe("Tabs", () => {
  function Harness() {
    const [value, setValue] = useState("a");
    return <Tabs label="Demo" value={value} onChange={setValue} tabs={[{ id: "a", label: "All" }, { id: "b", label: "Done", count: 2 }]} />;
  }
  it("selects tabs by click and arrow keys", async () => {
    render(<Harness />);
    expect(screen.getByRole("tab", { name: "All" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: /done/i }));
    expect(screen.getByRole("tab", { name: /done/i })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "All" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("Avatar", () => {
  it("has one text colour and one background, so the initials can be read on light and dark", () => {
    render(<><Avatar name="Dr. Alan Smith" /><Avatar name="Sara Khan" tone="light" /></>);
    const colours = (initials) => screen.getByText(initials).className.split(" ").filter((c) => /^(bg-|text-(white|navy))/.test(c));
    expect(colours("AS")).toEqual(["bg-primary", "text-white"]);
    expect(colours("SK")).toEqual(["bg-white", "text-navy"]);
  });
});

describe("ProgressBar", () => {
  it("exposes its value accessibly", () => {
    render(<ProgressBar value={42} label="Course progress" />);
    expect(screen.getByRole("progressbar", { name: "Course progress" })).toHaveAttribute("aria-valuenow", "42");
  });
});

describe("CourseCard", () => {
  it("shows title, tutor, price and links to the course", () => {
    const course = catalog.getCourse("complete-python-masterclass");
    render(<CourseCard course={course} />);
    expect(screen.getByText(course.title)).toBeInTheDocument();
    expect(screen.getByText("$24.99")).toBeInTheDocument();
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("href", "/courses/complete-python-masterclass");
  });
});

describe("ViewsChart (M9-FE-2)", () => {
  it("labels every day, totals the period, shows a day on hover and offers a table", async () => {
    const days = Array.from({ length: 30 }, (_, i) => ({ day: new Date(Date.UTC(2026, 10, 13 + i)).toISOString().slice(0, 10), views: i === 29 ? 3 : i % 7 === 0 ? 1 : 0 }));
    render(<ViewsChart days={days} />);
    expect(screen.getByText("in the last 30 days")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(30);
    const last = screen.getByRole("listitem", { name: "Dec 12: 3 views" });
    await userEvent.hover(last);
    expect(screen.getByRole("status")).toHaveTextContent("3 views");
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});

describe("DataTable paging", () => {
  const rows = Array.from({ length: 23 }, (_, i) => ({ id: `r${i + 1}`, name: `Row ${i + 1}` }));
  const columns = [{ key: "name", header: "Name" }];

  it("shows ten rows a page, moves between pages, and hides the controls when everything fits", async () => {
    const { rerender } = render(<DataTable caption="Things" rows={rows} columns={columns} />);
    expect(screen.getAllByRole("row")).toHaveLength(11); // header + 10
    expect(screen.getByText("1–10")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Row 23")).toBeInTheDocument();
    expect(screen.getByText("Page 3 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    rerender(<DataTable caption="Things" rows={rows.slice(0, 12)} columns={columns} />); // the list shrank: stay on a real page
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    rerender(<DataTable caption="Things" rows={rows.slice(0, 4)} columns={columns} />);
    expect(screen.queryByRole("navigation", { name: "Things pages" })).not.toBeInTheDocument();
  });
});

describe("FilterBar", () => {
  it("matches text in any field, counts results and clears every filter", async () => {
    expect(matchesText(" ALAN ", "Dr. Alan Smith", "x")).toBe(true);
    expect(matchesText("zzz", "Dr. Alan Smith")).toBe(false);
    expect(matchesText("", null)).toBe(true);
    const onSearch = vi.fn();
    const onStatus = vi.fn();
    render(<FilterBar search={{ value: "py", onChange: onSearch, label: "Search users" }} filters={[{ id: "s", label: "Status", value: "active", onChange: onStatus, options: [{ value: "", label: "Any" }, { value: "active", label: "Active" }] }]} shown={2} total={9} />);
    expect(screen.getByLabelText("Search users")).toHaveValue("py");
    expect(screen.getByText("2 of 9")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onSearch).toHaveBeenCalledWith("");
    expect(onStatus).toHaveBeenCalledWith("");
  });
});
