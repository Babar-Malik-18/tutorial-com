"""Four short beginner courses (free): JavaScript, Java, C++ and C#. Three lessons each."""

EXERCISES = {}


def lesson(key, title, slides, task, task_say):
    """A lesson whose last slide is its summary; the exercise goes in just before it (exercises.with_exercises)."""
    EXERCISES[key] = (task, task_say)
    return {"key": key, "title": title, "slides": slides}


JAVASCRIPT = {
    "key": "javascript-essentials",
    "title": "JavaScript Essentials: Make Web Pages Interactive",
    "description": (
        "A short beginner course in modern JavaScript. Store values, make decisions, write functions, work with arrays and objects, "
        "and respond to clicks on a real web page. Three narrated lessons with code on screen, English captions and a small exercise in each."
    ),
    "category": "javascript",
    "lang": "javascript",
    "level": "Beginner",
    "priceMinor": 0,
    "accent": "#eab308",
    "sections": [
        {"title": "Language basics", "lessons": [
            lesson("js-1-basics", "Variables, Conditions and Functions", [
                {"h": "Variables, Conditions and Functions", "sub": "Lesson 1 of JavaScript Essentials", "say": [
                    "Welcome to JavaScript Essentials on Tutorial dot com.",
                    "JavaScript is the language that runs inside every web browser.",
                    "In this lesson, you will store values, make decisions, and write your first functions.",
                ]},
                {"h": "Variables", "code": [
                    'const name = "Sara";   // cannot be reassigned',
                    "let score = 10;        // can change later",
                    "",
                    "score = score + 5;",
                    "console.log(name, score);   // Sara 15",
                ], "say": [
                    "Use const for a value that you will not reassign, and let for a value that changes.",
                    "Here the name stays the same, while the score grows from ten to fifteen.",
                    "Console dot log prints values. Open the developer tools in your browser, choose the console tab, and you can type this code there.",
                ]},
                {"h": "Text with values inside", "code": [
                    'const name = "Sara";',
                    "const score = 15;",
                    "",
                    "const message = `${name} has ${score} points`;",
                    "console.log(message);   // Sara has 15 points",
                ], "say": [
                    "Text between back ticks is called a template literal.",
                    "Inside it, a dollar sign with curly brackets places a value into the text.",
                    "This is easier to read than joining many small strings with plus signs.",
                ]},
                {"h": "Making decisions", "code": [
                    "const score = 72;",
                    "",
                    "if (score >= 80) {",
                    '  console.log("Excellent");',
                    "} else if (score >= 50) {",
                    '  console.log("Passed");   // this one runs',
                    "} else {",
                    '  console.log("Try again");',
                    "}",
                ], "say": [
                    "An if statement runs code only when its condition is true.",
                    "JavaScript checks each condition from top to bottom, and stops at the first one that is true.",
                    "Seventy two is not at least eighty, but it is at least fifty, so this prints, passed.",
                    "When you compare two values for equality, use three equals signs. It compares without converting the types.",
                ]},
                {"h": "Functions", "code": [
                    "function average(a, b) {",
                    "  return (a + b) / 2;",
                    "}",
                    "",
                    "const double = (n) => n * 2;",
                    "",
                    "console.log(average(10, 20));   // 15",
                    "console.log(double(7));         // 14",
                ], "say": [
                    "A function is a named block of code that you can use again.",
                    "It receives values, called parameters, and gives back a result with return.",
                    "The second form is an arrow function. For a short calculation, it returns the result without the word return.",
                ]},
                {"h": "Summary", "bullets": [
                    "const by default, let when it changes",
                    "Template literals put values into text",
                    "if, else if and else choose a path",
                    "Functions take values and return a result",
                ], "say": [
                    "Let us review. Use const by default, and let when a value must change.",
                    "Template literals put values into text, and if statements choose which code runs.",
                    "Functions take values and return a result. In the next lesson, you will work with lists of data.",
                ]},
            ], ["Store your name and birth year in variables", "Print a sentence with a template literal", "Write a function that returns pass or fail", "Test it with 49, 50 and 90"], [
                "Now try it yourself. Pause the video and open the browser console.",
                "Store your name and your birth year, and print one sentence with a template literal.",
                "Then write a function that receives a mark and returns the word pass or the word fail. Fifty or more is a pass.",
                "Test it with forty nine, fifty and ninety. Testing the values next to the limit is how you find mistakes.",
            ]),
            lesson("js-2-data", "Arrays and Objects", [
                {"h": "Arrays and Objects", "sub": "Lesson 2 of JavaScript Essentials", "say": [
                    "In this lesson, you will store many values together.",
                    "Arrays hold lists, and objects hold the details of one thing.",
                    "Together they describe almost all the data that a web page uses.",
                ]},
                {"h": "Arrays", "code": [
                    'const fruits = ["apple", "mango", "banana"];',
                    "",
                    "console.log(fruits[0]);        // apple",
                    "console.log(fruits.length);    // 3",
                    "",
                    'fruits.push("orange");         // add at the end',
                    "console.log(fruits.length);    // 4",
                ], "say": [
                    "An array is an ordered list, written in square brackets.",
                    "Counting starts at zero, so the first fruit is at index zero.",
                    "Length tells you how many items there are, and push adds one at the end.",
                    "The array is a const, but its content can still change. Const only stops you from assigning a different array.",
                ]},
                {"h": "Going through a list", "code": [
                    "const marks = [45, 80, 62];",
                    "let total = 0;",
                    "",
                    "for (const mark of marks) {",
                    "  total += mark;",
                    "}",
                    "console.log(total);   // 187",
                ], "say": [
                    "A for of loop visits every item in the array, one after another.",
                    "Each time around, the variable mark holds the next value.",
                    "We add every mark to the total, and the result is one hundred and eighty seven.",
                ]},
                {"h": "map and filter", "code": [
                    "const marks = [45, 80, 62];",
                    "",
                    "const passed = marks.filter((m) => m >= 50);",
                    "console.log(passed);   // [80, 62]",
                    "",
                    "const bonus = marks.map((m) => m + 5);",
                    "console.log(bonus);    // [50, 85, 67]",
                ], "say": [
                    "Filter makes a new array with only the items that pass a test.",
                    "Map makes a new array by changing every item in the same way.",
                    "The original marks array stays exactly as it was, which makes your code easier to follow.",
                ]},
                {"h": "Objects", "code": [
                    "const student = {",
                    '  name: "Sara",',
                    '  city: "Lahore",',
                    "  marks: [45, 80, 62],",
                    "};",
                    "",
                    "console.log(student.name);       // Sara",
                    "console.log(student.marks[1]);   // 80",
                    'student.city = "Karachi";        // change a value',
                ], "say": [
                    "An object groups related values under names, called properties.",
                    "This student has a name, a city, and an array of marks.",
                    "Use a dot to read a property or to change it.",
                    "An array of objects like this one is how a page usually receives a list of students, products or courses.",
                ]},
                {"h": "Summary", "bullets": [
                    "Arrays are ordered lists that start at index 0",
                    "for...of visits every item",
                    "filter selects, map transforms",
                    "Objects group values under names",
                ], "say": [
                    "To review, arrays are ordered lists, and the first index is zero.",
                    "For of visits every item, filter selects items, and map transforms them.",
                    "Objects group related values under names. Next, you will use all of this on a real page.",
                ]},
            ], ["Make an array of three student objects", "Give each one a name and a mark", "filter the students who passed", "map them to an array of names"], [
                "Here is your exercise.",
                "Make an array with three student objects. Give each student a name and a mark.",
                "Use filter to keep only the students who passed.",
                "Then use map on that result to make an array that contains only their names, and print it.",
            ]),
        ]},
        {"title": "In the browser", "lessons": [
            lesson("js-3-dom", "Respond to Clicks on a Page", [
                {"h": "Respond to Clicks on a Page", "sub": "Lesson 3 of JavaScript Essentials", "say": [
                    "In this lesson, you will connect JavaScript to a web page.",
                    "You will find an element, change its text, and respond when someone clicks a button.",
                ]},
                {"h": "What is the DOM?", "bullets": [
                    "The browser reads your HTML",
                    "It builds a tree of elements, called the DOM",
                    "JavaScript can find and change any element",
                    "The page updates at once",
                ], "say": [
                    "When a page opens, the browser reads the HTML.",
                    "From it, the browser builds a tree of elements in memory. This tree is the document object model, or DOM.",
                    "JavaScript can find any element in the tree and change it.",
                    "The visitor sees the change immediately, without loading the page again.",
                ]},
                {"h": "A small page", "code": [
                    "<!-- index.html -->",
                    '<p id="count">0</p>',
                    '<button id="add">Add one</button>',
                    "",
                    '<script src="app.js"></script>',
                ], "say": [
                    "This page has a paragraph that shows zero, and a button.",
                    "Each one has an id, so that JavaScript can find it.",
                    "The script tag is at the end of the page. By the time it runs, the paragraph and the button already exist.",
                ]},
                {"h": "Listen for clicks", "code": [
                    "// app.js",
                    'const count = document.querySelector("#count");',
                    'const button = document.querySelector("#add");',
                    "let clicks = 0;",
                    "",
                    'button.addEventListener("click", () => {',
                    "  clicks += 1;",
                    "  count.textContent = clicks;",
                    "});",
                ], "say": [
                    "Query selector finds an element. The hash sign means, look for this id.",
                    "Add event listener runs our function every time the button is clicked.",
                    "The function adds one to the number, and then writes the new number into the paragraph.",
                ]},
                {"h": "Show text safely", "bullets": [
                    "textContent shows text exactly as typed",
                    "innerHTML reads the text as HTML",
                    "Never put a visitor's text into innerHTML",
                    "Otherwise someone could run a script on your page",
                ], "say": [
                    "Text content shows a value as plain text, exactly as it was typed.",
                    "There is another property called inner HTML, which reads the value as HTML.",
                    "Never put text that a visitor typed into inner HTML.",
                    "Someone could type a script and make it run on your page. This attack is called cross site scripting.",
                ]},
                {"h": "Summary", "bullets": [
                    "querySelector finds an element",
                    "addEventListener responds to the visitor",
                    "textContent changes the text safely",
                    "Next: build a to-do list on your own",
                ], "say": [
                    "You can now find an element, listen for a click, and change the page.",
                    "Use text content whenever you show something that a person typed.",
                    "A good next project is a small to do list, with a text box, a button and a list. Thank you for learning JavaScript with Tutorial dot com.",
                ]},
            ], ["Build the counter page from this lesson", "Add a second button that subtracts one", "Do not let the number go below zero", "Add a reset button"], [
                "Time to build. Create the two files from this lesson and check that the counter works.",
                "Add a second button that subtracts one from the number.",
                "Use an if statement so that the number never goes below zero.",
                "Finally, add a reset button that sets the counter back to zero.",
            ]),
        ]},
    ],
}

JAVA = {
    "key": "java-fundamentals",
    "title": "Java Fundamentals: Write Your First Programs",
    "description": (
        "A short beginner course in Java. Write and run your first program, choose the right types, make decisions, repeat work with loops, "
        "and keep data in arrays and lists. Three narrated lessons with code on screen, English captions and a small exercise in each."
    ),
    "category": "java",
    "lang": "java",
    "level": "Beginner",
    "priceMinor": 0,
    "accent": "#ef4444",
    "sections": [
        {"title": "First steps", "lessons": [
            lesson("java-1-start", "Your First Java Program", [
                {"h": "Your First Java Program", "sub": "Lesson 1 of Java Fundamentals", "say": [
                    "Welcome to Java Fundamentals on Tutorial dot com.",
                    "Java is used for Android apps, business systems and large websites.",
                    "In this lesson, you will write a program, run it, and store values in variables.",
                ]},
                {"h": "Hello, Java", "code": [
                    "// Hello.java",
                    "public class Hello {",
                    "    public static void main(String[] args) {",
                    '        System.out.println("Hello, Java!");',
                    "    }",
                    "}",
                ], "say": [
                    "Java code lives inside a class. The file name matches the class name, so this file is Hello dot java.",
                    "The program starts in the method called main.",
                    "System dot out dot print line prints one line of text. Every statement ends with a semicolon.",
                ]},
                {"h": "How Java runs", "bullets": [
                    "You write Hello.java",
                    "javac turns it into bytecode: Hello.class",
                    "The Java Virtual Machine runs the bytecode",
                    "The same bytecode runs on Windows, Linux and Mac",
                ], "say": [
                    "First, you write the source file.",
                    "The compiler, called java c, checks your code and turns it into bytecode.",
                    "Then the Java Virtual Machine runs that bytecode.",
                    "Every system has its own virtual machine, so the same compiled program runs on all of them.",
                ]},
                {"h": "Variables have a type", "code": [
                    "int age = 21;",
                    "double price = 19.99;",
                    "boolean passed = true;",
                    'String name = "Ali";',
                    "",
                    'System.out.println(name + " is " + age);',
                    "// Ali is 21",
                ], "say": [
                    "In Java, every variable has a type that never changes.",
                    "Int holds whole numbers, double holds decimal numbers, and boolean is true or false.",
                    "String holds text. It starts with a capital S, because it is a class.",
                    "The plus sign joins text and values together.",
                ]},
                {"h": "A common surprise", "code": [
                    "int a = 7;",
                    "int b = 2;",
                    "",
                    "System.out.println(a / b);            // 3",
                    "System.out.println((double) a / b);   // 3.5",
                    "System.out.println(a % b);            // 1",
                ], "say": [
                    "Dividing two whole numbers gives a whole number, so seven divided by two is three.",
                    "To get three point five, convert one of the numbers to a double first.",
                    "The percent sign gives the remainder, which is one.",
                ]},
                {"h": "Summary", "bullets": [
                    "A program starts in main",
                    "javac compiles, java runs",
                    "Every variable has a fixed type",
                    "Dividing two ints drops the decimals",
                ], "say": [
                    "To review, a Java program starts in main.",
                    "The compiler makes bytecode, and the virtual machine runs it.",
                    "Every variable has a type, and dividing two whole numbers drops the decimals. Next, your programs will make decisions.",
                ]},
            ], ["Install a JDK and run Hello.java", "Store two marks as int", "Print their average with the decimals", "Print whether a number is even"], [
                "Now it is your turn. Install a Java development kit, and run the hello program.",
                "Store two marks as whole numbers, such as seventy and seventy five.",
                "Print their average, and make sure it shows seventy two point five and not seventy two.",
                "Then use the remainder sign to find out whether a number is even.",
            ]),
            lesson("java-2-control", "Decisions, Loops and Methods", [
                {"h": "Decisions, Loops and Methods", "sub": "Lesson 2 of Java Fundamentals", "say": [
                    "In this lesson, your programs will choose what to do and repeat work.",
                    "You will also write your own methods, so that you do not repeat code.",
                ]},
                {"h": "if and else", "code": [
                    "int marks = 72;",
                    "",
                    "if (marks >= 80) {",
                    '    System.out.println("Grade A");',
                    "} else if (marks >= 60) {",
                    '    System.out.println("Grade B");   // this one runs',
                    "} else {",
                    '    System.out.println("Keep going");',
                    "}",
                ], "say": [
                    "If runs its block only when the condition is true.",
                    "Java checks the conditions in order. Seventy two is at least sixty, so this prints grade B.",
                    "Else runs when no condition above it was true.",
                ]},
                {"h": "Comparing text", "code": [
                    'String answer = "yes";',
                    "",
                    'if (answer.equals("yes")) {',
                    '    System.out.println("Continue");',
                    "}",
                    "",
                    'if (answer.equalsIgnoreCase("YES")) {',
                    '    System.out.println("Also true");',
                    "}",
                ], "say": [
                    "Compare strings with the equals method, not with two equals signs.",
                    "Two equals signs ask whether both variables point to the same object, and that can be false even when the text is the same.",
                    "Equals ignore case does the same comparison without caring about capital letters.",
                ]},
                {"h": "Loops", "code": [
                    "for (int i = 1; i <= 3; i++) {",
                    '    System.out.println("Line " + i);',
                    "}",
                    "",
                    "int n = 100;",
                    "while (n > 10) {",
                    "    n = n / 2;       // 50, 25, 12, 6",
                    "}",
                    "System.out.println(n);   // 6",
                ], "say": [
                    "Use a for loop when you know how many times to repeat. This one prints three lines.",
                    "Use a while loop when you only know the condition for stopping.",
                    "Here, n is divided by two until it is no longer greater than ten. It ends at six.",
                ]},
                {"h": "Methods", "code": [
                    "static int max(int a, int b) {",
                    "    if (a > b) {",
                    "        return a;",
                    "    }",
                    "    return b;",
                    "}",
                    "",
                    "// inside main:",
                    "System.out.println(max(8, 15));   // 15",
                ], "say": [
                    "A method has a return type, a name and parameters.",
                    "This method receives two whole numbers and returns the larger one.",
                    "We write static here, so that main can call the method without creating an object first.",
                ]},
                {"h": "Summary", "bullets": [
                    "if, else if and else choose a path",
                    "Compare strings with equals",
                    "for counts, while waits for a condition",
                    "Methods give a name to reusable code",
                ], "say": [
                    "Let us review. If statements choose a path, and strings are compared with equals.",
                    "For loops count, and while loops run until their condition is false.",
                    "Methods give a name to code that you use again. In the last lesson, you will store many values.",
                ]},
            ], ["Print the multiplication table of 7", "Write a method isEven that returns a boolean", "Print the even numbers from 1 to 20", "Print the sum of 1 to 100"], [
                "Here is your practice task.",
                "Use a for loop to print the multiplication table of seven.",
                "Write a method called is even that returns true or false, and use it to print the even numbers from one to twenty.",
                "Then add all the numbers from one to one hundred. The answer should be five thousand and fifty.",
            ]),
        ]},
        {"title": "Working with data", "lessons": [
            lesson("java-3-lists", "Arrays and ArrayList", [
                {"h": "Arrays and ArrayList", "sub": "Lesson 3 of Java Fundamentals", "say": [
                    "Programs usually work with many values, not one.",
                    "In this lesson, you will use arrays, and lists that can grow.",
                ]},
                {"h": "Arrays", "code": [
                    "int[] marks = {70, 85, 90};",
                    "",
                    "System.out.println(marks[0]);       // 70",
                    "System.out.println(marks.length);   // 3",
                    "",
                    "marks[1] = 88;      // change a value",
                    "// marks[3] = 60;   // error: there is no index 3",
                ], "say": [
                    "An array holds a fixed number of values of one type.",
                    "Counting starts at zero, so three values have the indexes zero, one and two.",
                    "Using index three stops the program with an array index out of bounds exception.",
                ]},
                {"h": "Going through an array", "code": [
                    "int[] marks = {70, 85, 90};",
                    "int total = 0;",
                    "",
                    "for (int mark : marks) {",
                    "    total += mark;",
                    "}",
                    "double average = (double) total / marks.length;",
                    "System.out.println(average);   // 81.66666666666667",
                ], "say": [
                    "This form of the for loop visits every value. Read the colon as the word in.",
                    "We add the marks, and then divide by the number of marks.",
                    "Again, we convert the total to a double first, so that the decimals are not lost.",
                ]},
                {"h": "ArrayList", "code": [
                    "import java.util.ArrayList;",
                    "",
                    "ArrayList<String> names = new ArrayList<>();",
                    'names.add("Sara");',
                    'names.add("Ali");',
                    "",
                    "System.out.println(names.size());   // 2",
                    "System.out.println(names.get(0));   // Sara",
                    'names.remove("Sara");',
                    "System.out.println(names);          // [Ali]",
                ], "say": [
                    "An array can not grow. An array list can.",
                    "The type between the angle brackets says what the list holds. This one holds strings.",
                    "Add puts a value at the end, get reads a value by its index, and size tells you how many there are.",
                    "Remove takes a value out, and the values after it move up.",
                ]},
                {"h": "Which one should I use?", "bullets": [
                    "Array: the number of values is known and fixed",
                    "ArrayList: values are added and removed",
                    "ArrayList holds objects: Integer, not int",
                    "When unsure, start with ArrayList",
                ], "say": [
                    "Use an array when the number of values is known and will not change, such as the days of the week.",
                    "Use an array list when values come and go, such as the items in a shopping cart.",
                    "A list holds objects, so for numbers you write Integer, with a capital I, and Java converts the values for you.",
                    "If you are not sure, start with an array list.",
                ]},
                {"h": "Summary", "bullets": [
                    "Arrays have a fixed length",
                    "for (int m : marks) visits every value",
                    "ArrayList grows: add, get, remove, size",
                    "Next: Java Classes and Objects",
                ], "say": [
                    "To review, arrays have a fixed length, and an array list can grow.",
                    "The short for loop visits every value in both of them.",
                    "To continue, watch our video Java Classes and Objects, where you create your own types. Thank you for learning Java with Tutorial dot com.",
                ]},
            ], ["Make an ArrayList of five marks", "Print the highest and the lowest", "Remove every mark below 50", "Print the average of the rest"], [
                "Your final exercise for this course.",
                "Make an array list of Integer with five marks, and print the highest and the lowest.",
                "Remove every mark below fifty. The remove if method can do this in one line.",
                "Then print the average of the marks that are left, and check it by hand.",
            ]),
        ]},
    ],
}

CPP = {
    "key": "cpp-basics",
    "title": "C++ Basics: From Hello World to Functions",
    "description": (
        "A short beginner course in modern C++. Compile your first program, read input, use conditions and loops, write functions, "
        "and store values in a vector. Three narrated lessons with code on screen, English captions and a small exercise in each."
    ),
    "category": "cpp",
    "lang": "cpp",
    "level": "Beginner",
    "priceMinor": 0,
    "accent": "#3b82f6",
    "sections": [
        {"title": "First steps", "lessons": [
            lesson("cpp-1-start", "Hello World, Variables and Input", [
                {"h": "Hello World, Variables and Input", "sub": "Lesson 1 of C++ Basics", "say": [
                    "Welcome to C plus plus Basics on Tutorial dot com.",
                    "C plus plus is used where speed matters, such as games, browsers and operating systems.",
                    "In this lesson, you will compile a program, store values, and read what the user types.",
                ]},
                {"h": "Hello, C++", "code": [
                    "#include <iostream>",
                    "",
                    "int main() {",
                    '    std::cout << "Hello, C++!\\n";',
                    "    return 0;",
                    "}",
                ], "say": [
                    "Include brings in a library. The I O stream library lets us print and read text.",
                    "Every program starts in the function called main.",
                    "S t d, colon colon, c out sends text to the screen. The backslash n moves to the next line.",
                    "Returning zero tells the operating system that the program finished without a problem.",
                ]},
                {"h": "Compile and run", "code": [
                    "g++ -std=c++20 -Wall hello.cpp -o hello",
                    "./hello",
                    "",
                    "Hello, C++!",
                ], "say": [
                    "C plus plus is a compiled language. The compiler turns your code into a program that the processor runs directly.",
                    "This command uses the G plus plus compiler with the C plus plus twenty standard.",
                    "The option W all shows warnings. Read them, because they often point to a real mistake.",
                ]},
                {"h": "Variables", "code": [
                    "int age = 21;",
                    "double price = 19.99;",
                    "bool passed = true;",
                    "char grade = 'A';",
                    'std::string name = "Ali";   // needs #include <string>',
                    "",
                    'std::cout << name << " is " << age << "\\n";',
                ], "say": [
                    "Every variable has a type. Int is a whole number, double has decimals, and bool is true or false.",
                    "Char holds one character in single quotes, and string holds text in double quotes.",
                    "Always give a variable a starting value. Reading a local number that was never set is a serious error in C plus plus, and the result can be anything.",
                ]},
                {"h": "Reading input", "code": [
                    "int year = 0;",
                    'std::cout << "Birth year: ";',
                    "",
                    "if (std::cin >> year) {",
                    '    std::cout << "In 2030 you turn " << 2030 - year << "\\n";',
                    "} else {",
                    '    std::cout << "Please type a number\\n";',
                    "}",
                ], "say": [
                    "S t d, colon colon, c in reads what the user types into a variable.",
                    "The arrows show the direction. For output they point to c out, and for input they point to the variable.",
                    "Reading can fail when the user types a word instead of a number, so we check it with an if statement.",
                ]},
                {"h": "Summary", "bullets": [
                    "Programs start in main",
                    "Compile with warnings switched on",
                    "Give every variable a starting value",
                    "cout prints, cin reads",
                ], "say": [
                    "To review, a program starts in main, and you compile it before you run it.",
                    "Switch on warnings, and give every variable a starting value.",
                    "C out prints, and c in reads. In the next lesson, your program will make decisions and repeat work.",
                ]},
            ], ["Compile and run hello.cpp", "Ask the user for two numbers", "Print the sum and the average", "Type a word instead and see what happens"], [
                "Now try it yourself. Compile and run the hello program.",
                "Then write a program that asks for two numbers, and prints their sum and their average.",
                "Use double for the numbers, so that the average keeps its decimals.",
                "Finally, type a word instead of a number, and make your program show a friendly message.",
            ]),
            lesson("cpp-2-control", "Conditions and Loops", [
                {"h": "Conditions and Loops", "sub": "Lesson 2 of C++ Basics", "say": [
                    "In this lesson, you will choose between paths in your code, and repeat steps.",
                    "These two ideas are inside every program that you will ever write.",
                ]},
                {"h": "if and else", "code": [
                    "int marks = 72;",
                    "",
                    "if (marks >= 80) {",
                    '    std::cout << "Grade A\\n";',
                    "} else if (marks >= 60) {",
                    '    std::cout << "Grade B\\n";   // this one runs',
                    "} else {",
                    '    std::cout << "Keep going\\n";',
                    "}",
                ], "say": [
                    "The conditions are checked from top to bottom, and the first true one runs.",
                    "Seventy two is at least sixty, so this prints grade B.",
                    "Use two equals signs to compare. One equals sign assigns a value, and mixing them up is a very common mistake.",
                ]},
                {"h": "Combining conditions", "code": [
                    "int age = 20;",
                    "bool hasTicket = true;",
                    "",
                    "if (age >= 18 && hasTicket) {",
                    '    std::cout << "Welcome\\n";       // both are true',
                    "}",
                    "if (age < 12 || age > 60) {",
                    '    std::cout << "Discount\\n";      // neither is true',
                    "}",
                ], "say": [
                    "Two ampersands mean and. Both sides must be true.",
                    "Two vertical bars mean or. One true side is enough.",
                    "An exclamation mark means not, and it turns true into false.",
                ]},
                {"h": "for loops", "code": [
                    "int total = 0;",
                    "",
                    "for (int i = 1; i <= 5; ++i) {",
                    "    total += i;",
                    "}",
                    'std::cout << total << "\\n";   // 15',
                ], "say": [
                    "A for loop has three parts, the start, the condition, and the step.",
                    "This loop starts at one, runs while i is at most five, and adds one each time.",
                    "The total of one to five is fifteen.",
                ]},
                {"h": "while loops", "code": [
                    "int secret = 7;",
                    "int guess = 0;",
                    "",
                    "while (guess != secret) {",
                    '    std::cout << "Guess (1-10): ";',
                    "    if (!(std::cin >> guess)) break;",
                    "}",
                    'if (guess == secret) std::cout << "Correct!\\n";',
                ], "say": [
                    "A while loop repeats as long as its condition is true. We use it when we do not know the number of rounds.",
                    "This small game keeps asking until the guess is seven.",
                    "If reading fails, break leaves the loop. Without it, a wrong input would make the loop run forever.",
                ]},
                {"h": "Summary", "bullets": [
                    "== compares, = assigns",
                    "&& is and, || is or, ! is not",
                    "for: a known number of rounds",
                    "while: until something happens",
                ], "say": [
                    "Let us review. Two equals signs compare, and one assigns.",
                    "Combine conditions with and, or, and not.",
                    "Use for when you know the number of rounds, and while when you do not. Next, you will organise code into functions.",
                ]},
            ], ["Print the numbers 1 to 20", "Print Fizz for multiples of 3", "Print Buzz for multiples of 5", "Print FizzBuzz for multiples of both"], [
                "Your exercise is a famous one, called Fizz Buzz.",
                "Print the numbers from one to twenty. For multiples of three, print the word fizz instead.",
                "For multiples of five, print buzz. For numbers that are multiples of both, such as fifteen, print fizz buzz.",
                "Hint. Think about which condition you must check first.",
            ]),
        ]},
        {"title": "Organising code", "lessons": [
            lesson("cpp-3-functions", "Functions and Vectors", [
                {"h": "Functions and Vectors", "sub": "Lesson 3 of C++ Basics", "say": [
                    "In this lesson, you will split a program into functions, and store many values in a vector.",
                    "At the end, you will use both together.",
                ]},
                {"h": "Functions", "code": [
                    "#include <iostream>",
                    "",
                    "double average(double a, double b) {",
                    "    return (a + b) / 2;",
                    "}",
                    "",
                    "int main() {",
                    '    std::cout << average(10, 15) << "\\n";   // 12.5',
                    "}",
                ], "say": [
                    "A function has a return type, a name, and parameters.",
                    "This function receives two numbers and returns their average.",
                    "Write the function above main, because the compiler reads the file from top to bottom and must know the function before it is used.",
                ]},
                {"h": "Vectors", "code": [
                    "#include <vector>",
                    "",
                    "std::vector<int> marks = {70, 85, 90};",
                    "",
                    "marks.push_back(60);                  // add at the end",
                    'std::cout << marks.size() << "\\n";    // 4',
                    'std::cout << marks[0] << "\\n";        // 70',
                    'std::cout << marks.at(1) << "\\n";     // 85',
                ], "say": [
                    "A vector is a list that can grow. The type between the angle brackets says what it holds.",
                    "Push back adds a value at the end, and size tells you how many there are.",
                    "Square brackets do not check the index. The at function does, and it reports an error when the index does not exist.",
                ]},
                {"h": "Going through a vector", "code": [
                    "int total = 0;",
                    "",
                    "for (int mark : marks) {",
                    "    total += mark;",
                    "}",
                    'std::cout << total << "\\n";   // 305',
                ], "say": [
                    "This loop visits every value in the vector. Read the colon as the word in.",
                    "There is no index, so there is no index to get wrong.",
                    "The four marks add up to three hundred and five.",
                ]},
                {"h": "Vectors and functions", "code": [
                    "double averageOf(const std::vector<int>& marks) {",
                    "    if (marks.empty()) return 0;",
                    "    int total = 0;",
                    "    for (int mark : marks) total += mark;",
                    "    return static_cast<double>(total) / marks.size();",
                    "}",
                    "",
                    'std::cout << averageOf(marks) << "\\n";   // 76.25',
                ], "say": [
                    "The ampersand passes the vector by reference, so it is not copied. Const promises that the function will not change it.",
                    "We check for an empty vector first, because dividing by zero must never happen.",
                    "Static cast turns the total into a double, so that the decimals are kept.",
                ]},
                {"h": "Summary", "bullets": [
                    "Functions give code a name and a result",
                    "A vector is a list that grows",
                    "const & passes a vector without copying",
                    "Next: C++ References vs Pointers",
                ], "say": [
                    "To review, functions give code a name and a result.",
                    "A vector is a list that grows, and a const reference passes it without a copy.",
                    "To continue, watch our video C plus plus References versus Pointers. Thank you for learning with Tutorial dot com.",
                ]},
            ], ["Write a function that returns the largest mark", "Write one that counts the marks above 50", "Pass the vector as const &", "Test both with an empty vector"], [
                "Here is your final exercise.",
                "Write a function that returns the largest value in a vector of marks.",
                "Then write a second function that counts how many marks are above fifty. Pass the vector as a const reference in both.",
                "Finally, test both functions with an empty vector, and decide what they should return.",
            ]),
        ]},
    ],
}

CSHARP = {
    "key": "csharp-basics",
    "title": "C# Basics: Build Your First Console App",
    "description": (
        "A short beginner course in C# and .NET. Create a console app, read and check input, use conditions and loops, and describe your data "
        "with a class and a list. Three narrated lessons with code on screen, English captions and a small exercise in each."
    ),
    "category": "csharp",
    "lang": "csharp",
    "level": "Beginner",
    "priceMinor": 0,
    "accent": "#8b5cf6",
    "sections": [
        {"title": "First steps", "lessons": [
            lesson("cs-1-start", "Create and Run a C# App", [
                {"h": "Create and Run a C# App", "sub": "Lesson 1 of C# Basics", "say": [
                    "Welcome to C sharp Basics on Tutorial dot com.",
                    "C sharp is used for Windows apps, web services, and games made with Unity.",
                    "In this lesson, you will create an app, run it, and work with variables.",
                ]},
                {"h": "Create a project", "code": [
                    "// in a terminal, after installing the .NET SDK",
                    "dotnet new console -o HelloApp",
                    "cd HelloApp",
                    "dotnet run",
                    "",
                    "Hello, World!",
                ], "say": [
                    "Install the dot net S D K. It is free, and it works on Windows, Linux and Mac.",
                    "The command dot net new console creates a small project in a new folder.",
                    "Go into the folder, and dot net run builds the project and starts it.",
                ]},
                {"h": "Program.cs", "code": [
                    "// Program.cs",
                    'Console.WriteLine("Hello, C#!");',
                    "",
                    'Console.Write("Same ");',
                    'Console.WriteLine("line");',
                ], "say": [
                    "Your code goes into the file Program dot c s.",
                    "In modern C sharp, a small program can start directly with its first statement. You do not have to write a main method yourself.",
                    "Write line prints text and moves to the next line. Write stays on the same line.",
                ]},
                {"h": "Variables", "code": [
                    'string name = "Hina";',
                    "int age = 22;",
                    "decimal price = 19.99m;",
                    "bool passed = true;",
                    "var city = \"Multan\";    // the compiler works out: string",
                    "",
                    'Console.WriteLine($"{name} is {age} years old");',
                    "// Hina is 22 years old",
                ], "say": [
                    "Every variable has a type. For money, use decimal, and write the letter m after the number.",
                    "With var, the compiler works out the type from the value. The type is still fixed after that.",
                    "A dollar sign before the text lets you place values inside curly brackets. This is called string interpolation.",
                ]},
                {"h": "Reading a number safely", "code": [
                    'Console.Write("Your age: ");',
                    "string? text = Console.ReadLine();",
                    "",
                    "if (int.TryParse(text, out int years))",
                    '    Console.WriteLine($"Next year: {years + 1}");',
                    "else",
                    '    Console.WriteLine("Please type a number");',
                ], "say": [
                    "Read line always gives you text, even when the user types digits.",
                    "Try parse turns the text into a number. It returns false when the text is not a number, instead of stopping the program.",
                    "So we can show a friendly message, and the app keeps working.",
                ]},
                {"h": "Summary", "bullets": [
                    "dotnet new creates, dotnet run starts",
                    "Use decimal for money",
                    "$\"...{value}...\" puts values into text",
                    "TryParse reads numbers safely",
                ], "say": [
                    "To review, dot net new creates a project, and dot net run starts it.",
                    "Use decimal for money, and interpolation to put values into text.",
                    "Try parse reads numbers safely. In the next lesson, your app will make decisions.",
                ]},
            ], ["Create a project and run it", "Ask for a price and a quantity", "Print the total with decimal", "Handle an input that is not a number"], [
                "Your turn. Create a new console project and run it.",
                "Ask the user for a price and a quantity.",
                "Print the total. Use decimal for the price, because it stores money exactly.",
                "Then type a word instead of a number, and make sure your app shows a message and does not crash.",
            ]),
            lesson("cs-2-control", "Conditions, Switch and Loops", [
                {"h": "Conditions, Switch and Loops", "sub": "Lesson 2 of C# Basics", "say": [
                    "In this lesson, your app will choose between options and repeat work.",
                    "You will also see the switch expression, a short way to choose one value.",
                ]},
                {"h": "if and else", "code": [
                    "int marks = 72;",
                    "",
                    "if (marks >= 80)",
                    "{",
                    '    Console.WriteLine("Grade A");',
                    "}",
                    "else if (marks >= 60)",
                    "{",
                    '    Console.WriteLine("Grade B");   // this one runs',
                    "}",
                ], "say": [
                    "The first condition that is true decides which block runs.",
                    "Seventy two is at least sixty, so the app prints grade B.",
                    "In C sharp, it is common to put the curly brackets on their own lines.",
                ]},
                {"h": "switch expression", "code": [
                    "int day = 6;",
                    "",
                    "string kind = day switch",
                    "{",
                    '    6 or 7 => "weekend",',
                    '    >= 1 and <= 5 => "working day",',
                    '    _ => "not a day",',
                    "};",
                    "Console.WriteLine(kind);   // weekend",
                ], "say": [
                    "A switch expression compares one value with several patterns, and gives back a result.",
                    "Six or seven gives weekend, and one to five gives working day.",
                    "The underscore matches everything else. It protects you when the value is unexpected.",
                ]},
                {"h": "Loops", "code": [
                    "for (int i = 1; i <= 3; i++)",
                    "{",
                    '    Console.WriteLine($"Round {i}");',
                    "}",
                    "",
                    'string[] names = { "Ali", "Sara", "Hina" };',
                    "foreach (string name in names)",
                    "{",
                    "    Console.WriteLine(name);",
                    "}",
                ], "say": [
                    "A for loop counts. This one prints three rounds.",
                    "A for each loop visits every item in a collection, and it does not need an index.",
                    "Prefer for each when you only want to read the items.",
                ]},
                {"h": "Methods", "code": [
                    "Console.WriteLine(IsEven(8));   // True",
                    "Console.WriteLine(IsEven(7));   // False",
                    "",
                    "static bool IsEven(int number)",
                    "{",
                    "    return number % 2 == 0;",
                    "}",
                ], "say": [
                    "A method gives a name to a piece of work.",
                    "This one returns true when the remainder after dividing by two is zero.",
                    "Method names in C sharp start with a capital letter.",
                ]},
                {"h": "Summary", "bullets": [
                    "if and else choose a path",
                    "switch returns a value for a pattern",
                    "foreach visits every item",
                    "Methods start with a capital letter",
                ], "say": [
                    "Let us review. If and else choose a path, and a switch expression returns a value.",
                    "For each visits every item in a collection.",
                    "Methods give a name to work that you repeat. In the last lesson, you will create your own type.",
                ]},
            ], ["Write a method that returns a grade", "Use a switch expression inside it", "Print the grades of five marks with foreach", "Test the marks 59, 60 and 100"], [
                "Here is your practice task.",
                "Write a method that receives a mark and returns a grade as text. Use a switch expression inside it.",
                "Put five marks into an array, and print the grade of each one with a for each loop.",
                "Test the limits as well, such as fifty nine, sixty and one hundred.",
            ]),
        ]},
        {"title": "Working with data", "lessons": [
            lesson("cs-3-classes", "Classes and Lists", [
                {"h": "Classes and Lists", "sub": "Lesson 3 of C# Basics", "say": [
                    "In this lesson, you will describe a student with a class, and keep many students in a list.",
                    "Then you will find the students you need with one line of code.",
                ]},
                {"h": "A class", "code": [
                    "class Student",
                    "{",
                    '    public string Name { get; set; } = "";',
                    "    public int Marks { get; set; }",
                    "",
                    "    public bool HasPassed() => Marks >= 50;",
                    "}",
                ], "say": [
                    "A class is a plan for objects. It says what every student has, and what a student can do.",
                    "Name and marks are properties. Get lets you read them, and set lets you change them.",
                    "Has passed is a method. The arrow is a short form for a method that returns one expression.",
                    "In a small program, put your classes at the end of the file, after the statements.",
                ]},
                {"h": "Creating objects", "code": [
                    'var sara = new Student { Name = "Sara", Marks = 82 };',
                    'var ali = new Student { Name = "Ali", Marks = 45 };',
                    "",
                    "Console.WriteLine(sara.Name);          // Sara",
                    "Console.WriteLine(sara.HasPassed());   // True",
                    "Console.WriteLine(ali.HasPassed());    // False",
                ], "say": [
                    "New creates an object from the class. In the curly brackets, we set its properties.",
                    "Sara and Ali come from the same class, but each one has its own values.",
                    "Calling has passed on Sara uses the marks of Sara.",
                ]},
                {"h": "Lists", "code": [
                    "var students = new List<Student> { sara, ali };",
                    "",
                    'students.Add(new Student { Name = "Hina", Marks = 67 });',
                    "Console.WriteLine(students.Count);     // 3",
                    "",
                    "foreach (var s in students)",
                    '    Console.WriteLine($"{s.Name}: {s.Marks}");',
                ], "say": [
                    "A list can grow, unlike an array. Here it holds student objects.",
                    "Add puts a new student at the end, and count tells you how many there are.",
                    "For each works with lists in the same way as with arrays.",
                ]},
                {"h": "Finding what you need with LINQ", "code": [
                    "var passed = students.Where(s => s.Marks >= 50);",
                    "foreach (var s in passed)",
                    "    Console.WriteLine(s.Name);         // Sara, Hina",
                    "",
                    "double average = students.Average(s => s.Marks);",
                    'Console.WriteLine($"{average:F1}");   // 64.7',
                ], "say": [
                    "Link, written L I N Q, lets you ask questions about a collection.",
                    "Where keeps only the students with fifty marks or more, so we get Sara and Hina.",
                    "Average works out the average of the marks. F one shows it with one decimal, sixty four point seven.",
                ]},
                {"h": "Summary", "bullets": [
                    "A class describes data and behaviour",
                    "new creates an object",
                    "List<T> grows with Add",
                    "LINQ: Where, Average and many more",
                ], "say": [
                    "To review, a class describes data and behaviour, and new creates an object from it.",
                    "A list grows with add, and link answers questions about it.",
                    "You now know enough to build a small console app of your own. Thank you for learning C sharp with Tutorial dot com.",
                ]},
            ], ["Write a Book class: Title, Pages, IsRead", "Put four books in a list", "Print only the unread ones with Where", "Print the total number of pages with Sum"], [
                "Your final exercise is a small reading list.",
                "Write a class called book, with a title, a number of pages, and whether it has been read.",
                "Put four books into a list, and print only the unread ones. Use where.",
                "Then print the total number of pages. Link has a sum method that works just like average.",
            ]),
        ]},
    ],
}

COURSES = [JAVASCRIPT, JAVA, CPP, CSHARP]
