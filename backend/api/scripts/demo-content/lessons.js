/**
 * Demo programming lessons: short slide videos with English captions, made by make-media.mjs and published through the
 * real review workflow by seed-demo-content.js. Each slide is on screen for SLIDE_SEC seconds; each caption line is one cue.
 */
export const SLIDE_SEC = 8;

const python = "#3776ab";
const js = "#c9a400";
const java = "#e76f00";
const cpp = "#00599c";

export const lessons = [
  {
    key: "python-lists",
    title: "Python Lists in 60 Seconds",
    categoryId: "python",
    accent: python,
    slides: [
      { heading: "Python Lists", sub: "Store many values in one variable", captions: ["A list stores many values in one variable.", "Let's see how to create and use one."] },
      { heading: "Create a list", code: ['fruits = ["apple", "banana", "cherry"]', "print(fruits[0])   # apple", "print(len(fruits)) # 3"], captions: ["Square brackets create a list.", "Indexes start at zero, and len gives the size."] },
      { heading: "Change a list", code: ['fruits.append("mango")', 'fruits[1] = "kiwi"', "fruits.remove(\"apple\")", "print(fruits)  # ['kiwi', 'cherry', 'mango']"], captions: ["append adds to the end, and you can replace by index.", "remove deletes the first matching value."] },
      { heading: "Slice and loop", code: ["nums = [10, 20, 30, 40, 50]", "print(nums[1:3])  # [20, 30]", "for n in nums:", "    print(n * 2)"], captions: ["A slice takes a range: the end index is not included.", "A for loop visits every item in order."] },
    ],
  },
  {
    key: "js-async",
    title: "JavaScript async/await Explained",
    categoryId: "javascript",
    accent: js,
    slides: [
      { heading: "async / await", sub: "Readable asynchronous JavaScript", captions: ["async and await make asynchronous code read top to bottom.", "They are built on promises."] },
      { heading: "A promise", code: ["function wait(ms) {", "  return new Promise((resolve) =>", "    setTimeout(resolve, ms));", "}"], captions: ["A promise is a value that arrives later.", "Here it resolves after a delay."] },
      { heading: "await it", code: ["async function main() {", "  console.log('start');", "  await wait(1000);", "  console.log('one second later');", "}"], captions: ["await pauses this function until the promise settles.", "The rest of the page keeps running meanwhile."] },
      { heading: "Handle errors", code: ["async function load(url) {", "  try {", "    const res = await fetch(url);", "    return await res.json();", "  } catch (err) {", "    console.error('Failed:', err);", "  }", "}"], captions: ["A rejected promise throws at the await.", "So a normal try and catch handles the error."] },
    ],
  },
  {
    key: "java-classes",
    title: "Java Classes and Objects: A Quick Start",
    categoryId: "java",
    accent: java,
    slides: [
      { heading: "Classes and Objects", sub: "The building blocks of Java", captions: ["A class is a blueprint, and an object is one thing built from it.", "Let's write a small class."] },
      { heading: "Define a class", code: ["public class Dog {", "    private String name;", "", "    public Dog(String name) {", "        this.name = name;", "    }", "}"], captions: ["Fields hold the object's data, kept private.", "The constructor sets them when the object is created."] },
      { heading: "Add a method", code: ["public String speak() {", '    return name + " says woof";', "}"], captions: ["Methods are what an object can do.", "This one uses the object's own name."] },
      { heading: "Create objects", code: ['Dog rex = new Dog("Rex");', 'Dog luna = new Dog("Luna");', "System.out.println(rex.speak());", "// Rex says woof"], captions: ["new creates an object from the class.", "Each object keeps its own data."] },
    ],
  },
  {
    key: "cpp-references",
    title: "C++ References vs Pointers",
    categoryId: "cpp",
    accent: cpp,
    slides: [
      { heading: "References vs Pointers", sub: "Two ways to refer to a variable", captions: ["References and pointers both let you work with another variable.", "They behave differently."] },
      { heading: "A reference", code: ["int x = 10;", "int& ref = x;", "ref = 20;", "// x is now 20"], captions: ["A reference is another name for the same variable.", "It must be set once and cannot be reseated."] },
      { heading: "A pointer", code: ["int y = 5;", "int* ptr = &y;", "*ptr = 7;      // y is now 7", "ptr = nullptr; // can point elsewhere"], captions: ["A pointer stores an address, and star reads through it.", "It can change target or be null."] },
      { heading: "Which to use?", code: ["void bump(int& n) { n++; }", "", "int count = 1;", "bump(count);  // count == 2"], captions: ["Prefer references for parameters that must exist.", "Use pointers when 'nothing' is a valid value."] },
    ],
  },
];

/** A free beginner course: each lesson is its own short video; the first is a free preview. */
export const course = {
  title: "Python Basics: Your First Steps",
  description: "A short, free introduction to Python for complete beginners: variables and types, decisions with if statements, and repeating work with for loops. Each lesson is under a minute with English captions.",
  categoryId: "python",
  level: "Beginner",
  sections: [
    {
      title: "Getting started",
      lessons: [
        {
          key: "py-variables",
          title: "Variables and types",
          accent: python,
          slides: [
            { heading: "Variables and Types", sub: "Lesson 1", captions: ["A variable is a name for a value.", "Python works out the type for you."] },
            { heading: "Make variables", code: ['name = "Ayesha"', "age = 21", "height = 1.65", "is_student = True"], captions: ["Text, whole numbers, decimals and true or false.", "No type declarations are needed."] },
            { heading: "Check a type", code: ["print(type(age))     # <class 'int'>", "print(type(height))  # <class 'float'>", 'print(name + " is " + str(age))'], captions: ["type tells you what kind of value you have.", "str turns a number into text for joining."] },
          ],
        },
        {
          key: "py-if",
          title: "Making decisions with if",
          accent: python,
          slides: [
            { heading: "if Statements", sub: "Lesson 2", captions: ["if runs code only when a condition is true.", "Indentation shows which lines belong to it."] },
            { heading: "if, elif, else", code: ["score = 72", "if score >= 80:", '    print("A")', "elif score >= 60:", '    print("B")', "else:", '    print("Keep practising")'], captions: ["Conditions are checked from top to bottom.", "The first true branch runs, and the rest are skipped."] },
          ],
        },
      ],
    },
    {
      title: "Repeating work",
      lessons: [
        {
          key: "py-for",
          title: "Repeating with for loops",
          accent: python,
          slides: [
            { heading: "for Loops", sub: "Lesson 3", captions: ["A for loop repeats code for each item.", "It works on lists, text and ranges."] },
            { heading: "Loop a range", code: ["for i in range(3):", "    print(i)   # 0, 1, 2", "", "total = 0", "for n in [4, 5, 6]:", "    total += n", "print(total)   # 15"], captions: ["range gives numbers from zero up to, not including, the end.", "Add to a running total inside the loop."] },
          ],
        },
      ],
    },
  ],
};

/** Every video to make: the standalone lessons and the course's lessons. */
export const allVideos = () => [...lessons, ...course.sections.flatMap((s) => s.lessons)];

const pad = (n, width = 2) => String(n).padStart(width, "0");
const stamp = (sec) => {
  const ms = Math.round(sec * 1000);
  return `${pad(Math.floor(ms / 60000))}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
};
/** English WebVTT captions: each slide's caption lines share its time evenly. */
export function vttFor(video) {
  const cues = video.slides.flatMap((slide, i) => {
    const each = SLIDE_SEC / slide.captions.length;
    return slide.captions.map((text, j) => ({ start: i * SLIDE_SEC + j * each, end: i * SLIDE_SEC + (j + 1) * each, text }));
  });
  return `WEBVTT\n\n${cues.map((c, n) => `${n + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}`).join("\n\n")}\n`;
}
