import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChatText } from "@/components/asktutor/ChatText";

const show = (text) => render(<ChatText text={text} />).container;

describe("AskTutor answers (M6-FE-2, M6-FE-5)", () => {
  it("shows code, links and italics inside bold text without the marks", () => {
    const box = show("1. **`==` (Loose equality):** Compares values *after* converting them.\n2. **`===`:** Compares the value *and* the type.");
    expect(box.textContent).toBe("1. == (Loose equality): Compares values after converting them.\n2. ===: Compares the value and the type.");
    expect(box.querySelectorAll("strong code")).toHaveLength(2);
    expect([...box.querySelectorAll("em")].map((e) => e.textContent)).toEqual(["after", "and"]);
  });

  it("turns bullet lines into a list and # lines into headings", () => {
    const box = show("### Steps\n* **Open** the file\n- Read it\n    * One line at a time\n\nThen close it.");
    expect(box.textContent).not.toMatch(/[#*]/);
    expect(box.querySelectorAll("li")).toHaveLength(3);
    expect(screen.getByText("Steps").tagName).toBe("P");
    expect(screen.getByText("Then close it.")).toBeInTheDocument();
  });

  it("leaves arithmetic, *args and code alone", () => {
    const text = "2 * 3 * 4 and 2 ** 3 ** 2, or a*b*c. Use *args and **kwargs.";
    expect(show(text).textContent).toBe(text);
    const box = show("```python\n# a comment\n* not a list\nx = `y`\n```\nUse `a ** b`.");
    expect(box.querySelector("pre").textContent).toBe("# a comment\n* not a list\nx = `y`");
    expect(box.querySelector("p code").textContent).toBe("a ** b");
  });

  it("links only to the platform's own pages and never inserts HTML", () => {
    const box = show("**[Python Basics](/courses/abc)**, [elsewhere](https://example.com) and <img src=x onerror=alert(1)>");
    expect(screen.getByRole("link", { name: "Python Basics" })).toHaveAttribute("href", "/courses/abc");
    expect(box.querySelectorAll("a")).toHaveLength(1);
    expect(box.querySelector("img")).toBeNull();
  });
});
