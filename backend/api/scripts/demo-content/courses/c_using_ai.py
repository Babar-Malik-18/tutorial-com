"""Using AI Tools Effectively (free course): practical, responsible use of generative AI, with Python examples."""

COURSE = {
    "key": "using-ai",
    "title": "Using AI Tools Effectively: A Practical Guide for Programmers",
    "description": (
        "Learn to use generative AI tools well and responsibly. Understand what assistants such as chatbots and coding helpers "
        "can and cannot do, write prompts that get useful answers, and use AI to write, explain and test code without trusting it "
        "blindly. Includes privacy, academic honesty and a simple checklist for verifying AI output. Free, beginner friendly, "
        "narrated with English captions."
    ),
    "category": "python",
    "level": "Beginner",
    "priceMinor": 0,
    "accent": "#f59e0b",
    "sections": [
        {
            "title": "Getting Good Results from AI",
            "lessons": [
                {
                    "key": "uai-1-basics",
                    "title": "What Generative AI Can and Cannot Do",
                    "slides": [
                        {"h": "What Generative AI Can and Cannot Do", "sub": "Lesson 1 of Using AI Tools Effectively", "say": [
                            "Welcome to Using AI Tools Effectively on Tutorial dot com.",
                            "AI assistants are now part of everyday study and programming work.",
                            "In this lesson, you will learn how they work, where they help, and where you must be careful.",
                        ]},
                        {"h": "How a chatbot answers", "bullets": [
                            "Trained on a very large amount of text",
                            "Predicts the next piece of text, again and again",
                            "Fluent does not mean correct",
                        ], "say": [
                            "A chatbot is built on a large language model, which was trained on a very large amount of text.",
                            "When you ask a question, it writes the answer one small piece at a time, each time predicting what should come next.",
                            "This makes it fluent and fast. But fluent is not the same as correct. The model has no built in way to know whether a sentence is true.",
                        ]},
                        {"h": "Where AI helps", "bullets": [
                            "Explaining a concept in simpler words",
                            "Drafting text and code to edit",
                            "Summarising long documents",
                            "Brainstorming ideas and test cases",
                        ], "say": [
                            "AI tools are excellent at explaining a concept in simpler words, or in another language.",
                            "They are good at drafting, whether that is an email, a function or a plan, which you then review and improve.",
                            "They can summarise long documents and pull out key points.",
                            "And they are very useful for brainstorming, for example listing edge cases you should test.",
                        ]},
                        {"h": "Where to be careful", "bullets": [
                            "Invented facts, references and library functions",
                            "Out-of-date knowledge",
                            "Maths and precise counting",
                            "Advice on health, law or money",
                        ], "say": [
                            "Now the risks.",
                            "AI tools sometimes invent facts, book references, or even library functions that do not exist.",
                            "Their knowledge stops at a training date, so recent changes may be missing.",
                            "They can make mistakes with maths and precise counting.",
                            "And for health, legal or financial decisions, always check with a qualified person.",
                        ]},
                        {"h": "Protect private data", "bullets": [
                            "Never paste passwords or API keys",
                            "Avoid personal data about other people",
                            "Follow your university or company policy",
                        ], "say": [
                            "Treat anything you type into an online AI tool as if you were sending it to another company, because you are.",
                            "Never paste passwords, API keys or private keys.",
                            "Avoid sharing personal information about other people, such as student records.",
                            "And follow the rules of your university or employer about which tools you may use.",
                        ]},
                        {"h": "Honest use in study", "bullets": [
                            "Use AI to learn, not to replace your learning",
                            "Follow your course's rules on AI",
                            "Say when and how you used it",
                        ], "say": [
                            "In study, the goal is to learn, so use AI as a tutor, not as a ghost writer.",
                            "Ask it to explain, to quiz you, or to review your answer, instead of writing the assignment for you.",
                            "Always follow your course rules on AI, and be open about when and how you used it.",
                            "In the next lesson, you will learn how to write prompts that get much better answers.",
                        ]},
                    ],
                },
                {
                    "key": "uai-2-prompts",
                    "title": "Writing Prompts That Work",
                    "slides": [
                        {"h": "Writing Prompts That Work", "sub": "Lesson 2 of Using AI Tools Effectively", "say": [
                            "The quality of an answer depends heavily on the quality of the question.",
                            "In this lesson, you will learn a simple structure for prompts, and see how a weak prompt becomes a strong one.",
                        ]},
                        {"h": "A simple structure", "bullets": [
                            "Goal: what you want to achieve",
                            "Context: who you are, what you have",
                            "Constraints: length, level, language, tools",
                            "Format: list, table, code, steps",
                        ], "say": [
                            "A useful prompt usually has four parts.",
                            "The goal says what you want to achieve.",
                            "The context explains your situation, such as, I am a first year student, and here is my code.",
                            "Constraints set the limits: the length, the level of detail, the programming language or the tools you may use.",
                            "And the format says how the answer should look, for example a numbered list or a table.",
                        ]},
                        {"h": "Weak prompt, strong prompt", "code": [
                            "Weak:",
                            "  Explain loops.",
                            "",
                            "Strong:",
                            "  I am learning Python for the first time.",
                            "  Explain the difference between for and while loops",
                            "  in under 150 words, with one short example of each,",
                            "  and say when I should choose each one.",
                        ], "say": [
                            "Compare these two prompts.",
                            "The weak prompt, explain loops, could produce an answer for any language, at any level, of any length.",
                            "The strong prompt says who you are, names the language, limits the length, asks for examples, and asks for advice on when to use each loop.",
                            "The second answer will be shorter, clearer and far more useful.",
                        ]},
                        {"h": "Iterate like a conversation", "bullets": [
                            "Ask a follow-up instead of starting again",
                            "\"Simpler, please\" or \"show another example\"",
                            "Point out mistakes and ask for a fix",
                        ], "say": [
                            "You rarely get the perfect answer on the first try, and that is normal.",
                            "Treat it as a conversation. Ask follow up questions, such as, make it simpler, or, show me another example.",
                            "If you spot a mistake, say exactly what is wrong and ask for a correction.",
                        ]},
                        {"h": "Ask it to quiz you", "code": [
                            "Prompt:",
                            "  Give me 5 multiple-choice questions on Python",
                            "  dictionaries for a beginner. Ask one at a time,",
                            "  wait for my answer, then explain if I was wrong.",
                        ], "say": [
                            "One of the best study techniques is to let the AI test you.",
                            "This prompt asks for five beginner questions about Python dictionaries, one at a time, with an explanation after each answer.",
                            "Answering questions from memory is much better for learning than re-reading notes.",
                        ]},
                        {"h": "Prompt checklist", "bullets": [
                            "Did I state the goal and my level?",
                            "Did I give the needed context?",
                            "Did I set limits and a format?",
                            "Did I remove private data?",
                        ], "say": [
                            "Before you press enter, run through this checklist.",
                            "Did I state my goal and my level? Did I give the context the tool needs?",
                            "Did I set limits and a clear format? And did I remove any private data?",
                            "In the final lesson, we will use these skills for programming.",
                        ]},
                    ],
                },
            ],
        },
        {
            "title": "AI for Programming",
            "lessons": [
                {
                    "key": "uai-3-coding",
                    "title": "Using AI to Write, Explain and Test Code",
                    "slides": [
                        {"h": "Using AI to Write, Explain and Test Code", "sub": "Lesson 3 of Using AI Tools Effectively", "say": [
                            "Coding assistants can make you much faster, or they can fill your project with bugs you do not understand.",
                            "In this lesson, you will learn a safe way to work with them: understand, verify and test.",
                        ]},
                        {"h": "Ask for an explanation first", "code": [
                            "Prompt:",
                            "  Explain this line by line, for a beginner:",
                            "",
                            "  squares = [n * n for n in range(10) if n % 2 == 0]",
                        ], "say": [
                            "Start by using AI to understand code, not only to produce it.",
                            "Paste a line you do not understand and ask for a line by line explanation at your level.",
                            "Here it would explain that this list comprehension takes the even numbers below ten and squares each one.",
                        ]},
                        {"h": "Generated code must be checked", "code": [
                            "def average(numbers):",
                            "    return sum(numbers) / len(numbers)",
                            "",
                            "average([4, 8, 6])   # 6.0",
                            "average([])          # ZeroDivisionError!",
                        ], "say": [
                            "Suppose an assistant writes this average function. It looks correct, and it works for a normal list.",
                            "But with an empty list, it crashes with a division by zero error.",
                            "AI generated code often handles the happy path and forgets the edge cases. That is why you must check it.",
                        ]},
                        {"h": "Let tests decide", "code": [
                            "import pytest",
                            "",
                            "def test_average():",
                            "    assert average([4, 8, 6]) == 6",
                            "",
                            "def test_empty_list_raises():",
                            "    with pytest.raises(ValueError):",
                            "        average([])",
                        ], "say": [
                            "The best judge of code is a test.",
                            "The first test checks a normal case. The second says that an empty list should raise a clear value error.",
                            "Running these tests shows the bug immediately. You can then fix the function yourself, or ask the assistant to fix it and run the tests again.",
                            "You can even ask the AI to suggest test cases, and then read them carefully.",
                        ]},
                        {"h": "Check the details", "bullets": [
                            "Does every function and library really exist?",
                            "Is the version current?",
                            "Any security problems, such as hard-coded keys?",
                            "Do I understand every line?",
                        ], "say": [
                            "Before you keep any generated code, check the details.",
                            "Make sure every function and library really exists, by looking at the official documentation.",
                            "Check that it uses the current version of the library.",
                            "Look for security problems, such as hard coded passwords or unchecked user input.",
                            "And make sure you understand every line, because you are responsible for it.",
                        ]},
                        {"h": "Debugging with AI", "bullets": [
                            "Share the full error message and the code",
                            "Say what you expected and what happened",
                            "Ask for the cause, not only a fix",
                        ], "say": [
                            "AI tools are also good debugging partners.",
                            "Share the full error message and the smallest piece of code that causes it.",
                            "Say what you expected and what actually happened.",
                            "And ask for the cause of the bug, not just a patch, so you learn to recognise it next time.",
                        ]},
                        {"h": "Course summary", "bullets": [
                            "Know what AI does well and badly",
                            "Write clear, structured prompts",
                            "Understand, verify and test every answer",
                            "Protect private data, stay honest",
                        ], "say": [
                            "Congratulations, you have completed Using AI Tools Effectively.",
                            "You learned what generative AI does well and where it fails, and how to write prompts that get useful answers.",
                            "Most importantly, you learned to understand, verify and test everything it gives you, and to protect private data.",
                            "Use AI as a powerful assistant, and keep your own judgement in charge.",
                        ]},
                    ],
                },
            ],
        },
    ],
}
