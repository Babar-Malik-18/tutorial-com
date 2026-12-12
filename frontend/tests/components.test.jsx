import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/interactive";
import { ProgressBar } from "@/components/ui/display";
import { CourseCard } from "@/components/course/CourseCard";
import { catalog } from "@/lib/api/mock";
import { ViewsChart } from "@/components/studio/ViewsChart";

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
