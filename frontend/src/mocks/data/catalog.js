/**
 * FICTIONAL demo catalog for frontend development (Phases 1–3).
 * - Categories are programming languages only (SRS CON-11, Table 1.1).
 * - Prices are integer US cents (working assumption D5). 0 means free.
 * - No ratings, discounts or certificates (out of approved scope).
 */

export const categories = [
  { id: "python", name: "Python", tint: "bg-[#e0e7ff]" },
  { id: "javascript", name: "JavaScript", tint: "bg-[#fef3c7]" },
  { id: "java", name: "Java", tint: "bg-[#fee2e2]" },
  { id: "cpp", name: "C++", tint: "bg-[#dbeafe]" },
  { id: "csharp", name: "C#", tint: "bg-[#ede9fe]" },
  { id: "php", name: "PHP", tint: "bg-[#ccfbf1]" },
];

export const tutors = [
  {
    id: "t-alan-smith",
    name: "Dr. Alan Smith",
    headline: "Software engineer and Python educator",
    bio: "Teaches Python and software design with a focus on clear fundamentals and practical projects.",
  },
  {
    id: "t-sara-khan",
    name: "Sara Khan",
    headline: "Front-end engineer",
    bio: "Builds and teaches modern JavaScript, from language fundamentals to asynchronous programming.",
  },
  {
    id: "t-wei-zhang",
    name: "Wei Zhang",
    headline: "Systems programmer",
    bio: "Specialises in C++ and Java, data structures and object-oriented design.",
  },
  {
    id: "t-ananya-rao",
    name: "Ananya Rao",
    headline: "Back-end developer",
    bio: "Teaches C# and PHP for building reliable server-side applications.",
  },
];

/** Builds sections/lessons with stable ids: `${courseId}-s1-l2`. */
function buildSections(courseId, outline) {
  return outline.map(([sectionTitle, lessons], si) => ({
    id: `${courseId}-s${si + 1}`,
    title: sectionTitle,
    lessons: lessons.map(([title, durationSec, isFreePreview = false], li) => ({
      id: `${courseId}-s${si + 1}-l${li + 1}`,
      title,
      durationSec,
      isFreePreview,
      // Demo chapters (fictional sample content), shown as marks on the seek bar.
      chapters: durationSec >= 240 ? [{ at: 0, title: "Introduction" }, { at: Math.round(durationSec / 3), title: "Worked example" }, { at: Math.round((durationSec * 5) / 6), title: "Recap" }] : [],
    })),
  }));
}

const rawCourses = [
  {
    id: "complete-python-masterclass",
    title: "Complete Python Masterclass for Beginners",
    subtitle: "Learn Python from the ground up: syntax, data structures, files and object-oriented programming.",
    categoryId: "python",
    level: "Beginner",
    tutorId: "t-alan-smith",
    priceMinor: 2499,
    enrolledCount: 45200,
    views: 245000,
    trendingScore: 88,
    updatedAt: "2026-10-12T00:00:00Z",
    outcomes: [
      "Core Python syntax, data types, control flow and exceptions",
      "Working with files, JSON data and modules",
      "Object-oriented programming with classes and inheritance",
      "Writing small command-line programs and scripts",
    ],
    outline: [
      ["Getting Started with Python", [["Introduction and environment setup", 860, true], ["Variables, numbers and strings", 1125], ["Booleans and conditionals", 970]]],
      ["Data Structures", [["Lists and tuples", 1350], ["Dictionaries and sets", 1210], ["Loops and comprehensions", 1480]]],
      ["Functions and Object-Oriented Python", [["Functions and scope", 1290], ["Classes and objects", 1620], ["Inheritance and polymorphism", 1540]]],
    ],
  },
  {
    id: "modern-javascript-deep-dive",
    title: "Modern JavaScript (ES6+) Deep Dive",
    subtitle: "Master let/const, arrow functions, destructuring, modules and the features of modern JavaScript.",
    categoryId: "javascript",
    level: "Intermediate",
    tutorId: "t-sara-khan",
    priceMinor: 0,
    enrolledCount: 31800,
    views: 115000,
    trendingScore: 92,
    updatedAt: "2026-11-02T00:00:00Z",
    outcomes: [
      "Use modern syntax: let/const, arrow functions, template literals",
      "Destructuring, spread and rest patterns",
      "ES modules and code organization",
      "Iterators, generators and the Map/Set collections",
    ],
    outline: [
      ["Modern Syntax", [["Why ES6+ matters", 640, true], ["let, const and block scope", 910], ["Arrow functions and this", 1080]]],
      ["Working with Data", [["Destructuring and defaults", 990], ["Spread and rest", 860], ["Map, Set and iteration", 1170]]],
      ["Modules", [["ES modules explained", 1020], ["Organizing a project", 930]]],
    ],
  },
  {
    id: "java-object-oriented-programming",
    title: "Java Object-Oriented Programming",
    subtitle: "Classes, interfaces, inheritance and collections: write clean, maintainable Java.",
    categoryId: "java",
    level: "Intermediate",
    tutorId: "t-wei-zhang",
    priceMinor: 1999,
    enrolledCount: 18900,
    views: 98000,
    trendingScore: 71,
    updatedAt: "2026-09-21T00:00:00Z",
    outcomes: [
      "Design classes with encapsulation and constructors",
      "Apply inheritance, interfaces and abstract classes",
      "Use the Java Collections Framework effectively",
      "Handle errors with checked and unchecked exceptions",
    ],
    outline: [
      ["Java Foundations", [["Course overview and JDK setup", 720, true], ["Classes and objects", 1340], ["Encapsulation", 1110]]],
      ["Inheritance and Interfaces", [["Inheritance", 1250], ["Interfaces and abstract classes", 1390], ["Polymorphism in practice", 1180]]],
      ["Collections and Exceptions", [["Lists, sets and maps", 1460], ["Exception handling", 1240]]],
    ],
  },
  {
    id: "data-structures-in-cpp",
    title: "Data Structures in C++",
    subtitle: "Implement arrays, linked lists, stacks, queues, trees and hash tables in modern C++.",
    categoryId: "cpp",
    level: "Advanced",
    tutorId: "t-wei-zhang",
    priceMinor: 2999,
    enrolledCount: 12400,
    views: 74000,
    trendingScore: 64,
    updatedAt: "2026-08-30T00:00:00Z",
    outcomes: [
      "Analyze time and space complexity",
      "Implement linear structures with pointers and templates",
      "Build binary search trees and traversals",
      "Understand hashing and collision handling",
    ],
    outline: [
      ["Foundations", [["Complexity and Big-O", 980, true], ["Pointers and memory refresher", 1320]]],
      ["Linear Structures", [["Dynamic arrays", 1270], ["Linked lists", 1510], ["Stacks and queues", 1190]]],
      ["Trees and Hashing", [["Binary search trees", 1630], ["Tree traversals", 1150], ["Hash tables", 1420]]],
    ],
  },
  {
    id: "csharp-programming-essentials",
    title: "C# Programming Essentials",
    subtitle: "A practical introduction to C#: types, control flow, methods, classes and LINQ basics.",
    categoryId: "csharp",
    level: "Beginner",
    tutorId: "t-ananya-rao",
    priceMinor: 0,
    enrolledCount: 21500,
    views: 87000,
    trendingScore: 69,
    updatedAt: "2026-10-28T00:00:00Z",
    outcomes: [
      "Write C# programs with types, variables and control flow",
      "Create methods and classes",
      "Work with collections",
      "Query data with LINQ basics",
    ],
    outline: [
      ["C# Basics", [["Hello, C#", 610, true], ["Types and variables", 940], ["Control flow", 1020]]],
      ["Methods and Classes", [["Methods and parameters", 1100], ["Classes and properties", 1260]]],
      ["Collections and LINQ", [["Lists and dictionaries", 1080], ["LINQ basics", 1340]]],
    ],
  },
  {
    id: "php-for-web-backends",
    title: "PHP for Web Back-ends",
    subtitle: "Build server-side features with modern PHP: forms, sessions, databases and security basics.",
    categoryId: "php",
    level: "Beginner",
    tutorId: "t-ananya-rao",
    priceMinor: 1499,
    enrolledCount: 9800,
    views: 52000,
    trendingScore: 55,
    updatedAt: "2026-07-15T00:00:00Z",
    outcomes: [
      "Understand how PHP handles HTTP requests",
      "Process forms and validate input",
      "Connect to a database with PDO",
      "Apply basic web security practices",
    ],
    outline: [
      ["PHP Fundamentals", [["How PHP runs on the server", 760, true], ["Syntax and variables", 980]]],
      ["Requests and Forms", [["Handling GET and POST", 1150], ["Validating input", 1090]]],
      ["Databases and Security", [["PDO and prepared statements", 1380], ["Sessions and password hashing", 1270]]],
    ],
  },
  {
    id: "python-data-analysis-pandas",
    title: "Python for Data Analysis with Pandas",
    subtitle: "Load, clean, transform and summarise data with Python and the Pandas library.",
    categoryId: "python",
    level: "Intermediate",
    tutorId: "t-alan-smith",
    priceMinor: 2799,
    enrolledCount: 16700,
    views: 85000,
    trendingScore: 79,
    updatedAt: "2026-11-18T00:00:00Z",
    outcomes: [
      "Load CSV and JSON data into DataFrames",
      "Clean and transform messy data",
      "Group, aggregate and join datasets",
      "Produce clear summaries of results",
    ],
    outline: [
      ["Getting Started with Pandas", [["Series and DataFrames", 1040, true], ["Loading data", 1130]]],
      ["Cleaning and Transforming", [["Missing values", 1210], ["Filtering and sorting", 1090], ["Applying functions", 1170]]],
      ["Aggregation", [["Group-by operations", 1350], ["Merging datasets", 1280]]],
    ],
  },
  {
    id: "asynchronous-javascript",
    title: "Asynchronous JavaScript: Promises and Async/Await",
    subtitle: "Understand the event loop and write reliable asynchronous code with promises and async/await.",
    categoryId: "javascript",
    level: "Intermediate",
    tutorId: "t-sara-khan",
    priceMinor: 0,
    enrolledCount: 27300,
    views: 128000,
    trendingScore: 95,
    updatedAt: "2026-11-25T00:00:00Z",
    outcomes: [
      "Explain the event loop and the callback queue",
      "Create and chain promises",
      "Write readable code with async/await",
      "Handle errors and run tasks in parallel",
    ],
    outline: [
      ["The Event Loop", [["Synchronous vs asynchronous", 700, true], ["Callbacks and the event loop", 1150]]],
      ["Promises", [["Creating promises", 1040], ["Chaining and errors", 1160]]],
      ["Async/Await", [["async functions", 980], ["Parallel tasks with Promise.all", 1070]]],
    ],
  },
];

export const courses = rawCourses.map(({ outline, ...course }) => {
  const sections = buildSections(course.id, outline);
  const lessons = sections.flatMap((s) => s.lessons);
  return {
    ...course,
    currency: "USD",
    language: "English",
    status: "Published",
    sections,
    lessonCount: lessons.length,
    durationSec: lessons.reduce((sum, l) => sum + l.durationSec, 0),
  };
});
