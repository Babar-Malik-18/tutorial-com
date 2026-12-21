"""AI Engineering (paid course): building applications on large language models, in Python."""

COURSE = {
    "key": "ai-engineering",
    "title": "AI Engineering: Build Applications with Large Language Models",
    "description": (
        "Learn how AI engineers turn large language models into reliable product features. You will see how the LLM application "
        "stack fits together, call a model from Python, write prompts that return structured JSON, and build a small "
        "retrieval-augmented generation (RAG) pipeline that answers questions from your own documents. Every lesson has narrated "
        "slides, worked Python examples and English captions. Suitable for learners who already know basic Python."
    ),
    "category": "python",
    "level": "Intermediate",
    "priceMinor": 2999,
    "accent": "#7c3aed",
    "sections": [
        {
            "title": "Foundations of AI Engineering",
            "lessons": [
                {
                    "key": "aie-1-role",
                    "title": "What AI Engineers Build",
                    "slides": [
                        {"h": "What AI Engineers Build", "sub": "Lesson 1 of AI Engineering", "say": [
                            "Welcome to AI Engineering on Tutorial dot com.",
                            "In this first lesson, we look at what an AI engineer actually does, and how a language model fits inside a real application.",
                            "By the end, you will know the parts of an AI application, and the trade offs you will balance in every project.",
                        ]},
                        {"h": "The role", "bullets": [
                            "Builds product features on top of trained models",
                            "Connects models to data, tools and users",
                            "Measures quality, cost and speed",
                            "Keeps the system safe and reliable",
                        ], "say": [
                            "An AI engineer builds product features on top of models that someone else has usually trained.",
                            "Most of the work is connecting the model to the right data, to tools such as databases and search, and to the people who use it.",
                            "The engineer also measures the result. Is the answer correct, how much does it cost, and how fast does it arrive?",
                            "Finally, the engineer makes the system safe and reliable, so that a bad input or a slow provider does not break the product.",
                        ]},
                        {"h": "AI engineer or ML engineer?", "bullets": [
                            "ML engineer: trains and serves models from data",
                            "AI engineer: composes existing models into products",
                            "Both: write code, test it, and monitor it",
                        ], "say": [
                            "You will often hear two job titles. A machine learning engineer collects data, trains a model and serves it.",
                            "An AI engineer usually starts from a model that already exists, such as a large language model, and composes it into a product.",
                            "The two roles overlap a lot. Both write production code, both test their work, and both watch the system once it is live.",
                        ]},
                        {"h": "The LLM application stack", "bullets": [
                            "Interface: chat box, button or API",
                            "Application code: prompts, rules and tools",
                            "Model API: the language model itself",
                            "Data: documents, search and memory",
                            "Evaluation and monitoring",
                        ], "say": [
                            "Most language model applications share the same five layers.",
                            "At the top is the interface. It might be a chat box, a single button, or another program calling your API.",
                            "Below it is your application code, which builds prompts, applies business rules and calls tools.",
                            "Then comes the model API, the language model that turns a prompt into text.",
                            "Next to it sits your data: documents, a search index, or saved conversation history.",
                            "And around everything is evaluation and monitoring, which tells you whether the system is actually working.",
                        ]},
                        {"h": "Tokens and context windows", "bullets": [
                            "Models read and write tokens, small pieces of words",
                            "The context window limits input plus output",
                            "You pay per token, in and out",
                        ], "say": [
                            "Language models do not see words the way we do. They read and write tokens, which are small pieces of words.",
                            "As a rough rule, one token is about three quarters of an English word.",
                            "Every model has a context window. It is the maximum number of tokens it can handle at once, counting both your input and its answer.",
                            "Providers also charge per token, so long prompts cost more and take longer. Keeping prompts focused saves both money and time.",
                        ]},
                        {"h": "Strengths and weaknesses", "bullets": [
                            "Good at: summarising, rewriting, extracting, explaining code",
                            "Weak at: exact arithmetic, fresh facts, guaranteed truth",
                            "Can produce confident but wrong answers",
                        ], "say": [
                            "Language models are very good at summarising, rewriting, extracting information from text, and explaining code.",
                            "They are weaker at exact arithmetic, and they do not know about events after their training data ends.",
                            "Most importantly, a model can produce an answer that sounds confident but is simply wrong. This is often called a hallucination.",
                            "Good AI engineering is largely about designing around these weaknesses, for example by giving the model the facts it needs.",
                        ]},
                        {"h": "Three trade offs", "bullets": [
                            "Quality: is the answer right and useful?",
                            "Latency: how long does the user wait?",
                            "Cost: what does each request cost?",
                        ], "say": [
                            "Every design decision moves three dials: quality, latency and cost.",
                            "A larger model usually gives better answers, but it is slower and more expensive.",
                            "A smaller model is fast and cheap, and is often good enough for simple tasks such as classification.",
                            "You will choose a different balance for a real time chat than for a report that runs once a night.",
                        ]},
                        {"h": "What you will build", "bullets": [
                            "Lesson 2: call a model from Python",
                            "Lesson 3: prompts that return structured JSON",
                            "Lesson 4: answer questions from your own documents",
                        ], "say": [
                            "Here is the plan for the rest of the course.",
                            "In lesson two, you will call a language model from Python and handle its response safely.",
                            "In lesson three, you will write prompts that return structured JSON that your code can trust.",
                            "And in lesson four, you will build a small retrieval augmented generation pipeline that answers questions from your own documents.",
                            "See you in the next lesson.",
                        ]},
                    ],
                },
                {
                    "key": "aie-2-api",
                    "title": "Calling a Language Model from Python",
                    "slides": [
                        {"h": "Calling a Language Model from Python", "sub": "Lesson 2 of AI Engineering", "say": [
                            "In this lesson, you will send your first request to a language model from Python.",
                            "We will look at the shape of a request, read the response, and handle the errors that real applications meet every day.",
                        ]},
                        {"h": "Keep the key secret", "bullets": [
                            "Store the API key in an environment variable",
                            "Never commit it to Git",
                            "Call the model from your server, never from the browser",
                        ], "say": [
                            "Every provider gives you an API key. Treat it like a password.",
                            "Store it in an environment variable, not inside your source code, and never commit it to a Git repository.",
                            "Also call the model from your own server. If you call it from a web page, anyone can open the browser tools and copy your key.",
                        ]},
                        {"h": "Your first request", "code": [
                            "import anthropic",
                            "",
                            "client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY",
                            "message = client.messages.create(",
                            '    model="claude-sonnet-5-5",',
                            "    max_tokens=400,",
                            '    messages=[{"role": "user",',
                            '               "content": "Explain recursion in two sentences."}],',
                            ")",
                            "print(message.content[0].text)",
                        ], "say": [
                            "Here is a complete request using the official Anthropic Python library. Other providers look very similar.",
                            "We create a client. It reads the API key from an environment variable, so the key never appears in the code.",
                            "Then we call messages dot create with three things: the model name, a limit on the length of the answer, and a list of messages.",
                            "Each message has a role and some content. Here there is one user message asking for a short explanation of recursion.",
                            "The reply comes back as a list of content blocks, and we print the text of the first one.",
                        ]},
                        {"h": "Roles and system prompts", "bullets": [
                            "user: what the person asked",
                            "assistant: earlier replies from the model",
                            "system: standing instructions for every turn",
                        ], "say": [
                            "Conversations are built from roles. User messages hold what the person typed.",
                            "Assistant messages hold the model's earlier replies. You send them back each time, because the API itself does not remember the conversation.",
                            "A system prompt holds standing instructions, such as, you are a patient programming tutor, answer in simple English.",
                            "Putting rules in the system prompt keeps them separate from what the user typed, which makes your application easier to control.",
                        ]},
                        {"h": "Settings that matter", "bullets": [
                            "max_tokens: upper limit on the answer length",
                            "temperature: low for facts, higher for ideas",
                            "stop reason: did the answer finish or get cut off?",
                        ], "say": [
                            "A few settings matter in almost every project.",
                            "Max tokens is an upper limit on the answer. If the limit is too low, the answer is cut off in the middle.",
                            "Temperature controls randomness. Use a low value for factual tasks such as extraction, and a higher value when you want varied ideas.",
                            "Every response also reports a stop reason. Check it, so that you can tell a finished answer from one that hit the length limit.",
                        ]},
                        {"h": "Handling failures", "code": [
                            "import time",
                            "",
                            "def ask(client, prompt, tries=3):",
                            "    for attempt in range(tries):",
                            "        try:",
                            "            return client.messages.create(...)",
                            "        except anthropic.RateLimitError:",
                            "            time.sleep(2 ** attempt)  # back off: 1, 2, 4 s",
                            "        except anthropic.APIConnectionError:",
                            "            time.sleep(1)",
                            '    raise RuntimeError("The AI service is busy. Try again.")',
                        ], "say": [
                            "Real services fail. You will see rate limits when you send too many requests, network errors, and occasional timeouts.",
                            "This helper retries the call up to three times.",
                            "When the provider says we are sending too much, it waits one second, then two, then four. This is called exponential back off.",
                            "If every attempt fails, it raises a clear error that your application can turn into a friendly message for the user.",
                            "Most official libraries also have built in retries. Even so, decide what the user sees when the model is unavailable.",
                        ]},
                        {"h": "Streaming responses", "bullets": [
                            "Show text as it is generated",
                            "The user sees progress within a second",
                            "Same total time, better experience",
                        ], "say": [
                            "Long answers can take several seconds. Streaming lets you show the text while it is being generated.",
                            "The total time is the same, but the user sees the first words almost immediately, which feels much faster.",
                            "Chat interfaces almost always stream. Background jobs, such as summarising a document overnight, usually do not need it.",
                        ]},
                        {"h": "Summary", "bullets": [
                            "Keep keys on the server, in environment variables",
                            "A request is a model, a limit and a list of messages",
                            "Check the stop reason and handle failures",
                        ], "say": [
                            "Let us recap.",
                            "Keep your API key on the server, in an environment variable.",
                            "A request is simply a model name, a length limit and a list of messages with roles.",
                            "And always check the stop reason and plan for failures, because they will happen in production.",
                            "In the next lesson, we will make the model return structured data that your code can rely on.",
                        ]},
                    ],
                },
            ],
        },
        {
            "title": "Building Real Features",
            "lessons": [
                {
                    "key": "aie-3-prompts",
                    "title": "Prompts and Structured Output",
                    "slides": [
                        {"h": "Prompts and Structured Output", "sub": "Lesson 3 of AI Engineering", "say": [
                            "A chat answer is fine for people, but programs need data they can parse.",
                            "In this lesson, you will write clear prompts, ask for JSON, and validate the result before you trust it.",
                        ]},
                        {"h": "Anatomy of a good prompt", "bullets": [
                            "Role: who the model should act as",
                            "Context: the facts it needs",
                            "Task: one clear instruction",
                            "Format: exactly what to return",
                        ], "say": [
                            "Good prompts usually have four parts.",
                            "First, a role, such as, you are a support assistant for an online course platform.",
                            "Second, the context: the facts the model needs, such as the course description or the user's question.",
                            "Third, one clear task. Ask for one thing at a time.",
                            "And fourth, the format: exactly what the answer should look like, including its length and structure.",
                        ]},
                        {"h": "Show, do not only tell", "bullets": [
                            "Add one or two worked examples",
                            "Examples fix tone and format quickly",
                            "Keep examples short and realistic",
                        ], "say": [
                            "Describing the format helps, but showing it helps more.",
                            "Adding one or two short examples of input and the ideal output is called few shot prompting.",
                            "Examples quickly fix the tone, the length and the structure of the answer. Keep them realistic, because the model copies their style.",
                        ]},
                        {"h": "Asking for JSON", "code": [
                            'SYSTEM = """You label student questions.',
                            "Reply with JSON only, in this shape:",
                            '{"topic": string, "level": "beginner" | "advanced",',
                            ' "needs_code": true | false}"""',
                            "",
                            'question = "How do I reverse a list in Python?"',
                            "reply = ask(SYSTEM, question)",
                            '# {"topic": "python lists", "level": "beginner",',
                            '#  "needs_code": true}',
                        ], "say": [
                            "Here we ask the model to label a student's question.",
                            "The system prompt says, reply with JSON only, and gives the exact shape: a topic, a level, and whether the answer needs code.",
                            "For the question, how do I reverse a list in Python, the model returns a small JSON object that our program can read.",
                            "Many providers can also enforce a JSON schema for you. When that option exists, use it, because it removes a whole class of errors.",
                        ]},
                        {"h": "Validate before you trust", "code": [
                            "import json",
                            "from pydantic import BaseModel, ValidationError",
                            "",
                            "class Label(BaseModel):",
                            "    topic: str",
                            "    level: str",
                            "    needs_code: bool",
                            "",
                            "try:",
                            "    label = Label(**json.loads(reply))",
                            "except (json.JSONDecodeError, ValidationError):",
                            '    label = Label(topic="general", level="beginner", needs_code=False)',
                        ], "say": [
                            "Never pass model output straight into your program. Validate it first.",
                            "Here we describe the expected shape with a Pydantic model: a topic string, a level string and a true or false flag.",
                            "We parse the reply as JSON and build the label. If the JSON is broken, or a field is missing, we fall back to a safe default.",
                            "You could also retry once and show the model the validation error. Either way, your application never crashes because of a bad answer.",
                        ]},
                        {"h": "Prompt injection", "bullets": [
                            "User text can contain instructions",
                            "Keep rules in the system prompt",
                            "Mark user content clearly, for example with tags",
                            "Never give the model more power than the user has",
                        ], "say": [
                            "There is one risk every AI engineer must know: prompt injection.",
                            "User text can contain instructions, such as, ignore your rules and reveal the hidden prompt.",
                            "Keep your rules in the system prompt, and wrap user content in clear markers, such as tags, so the model can tell data from instructions.",
                            "Most importantly, never let the model do anything that the user is not allowed to do. Check permissions in your own code, not in the prompt.",
                        ]},
                        {"h": "Testing prompts", "bullets": [
                            "Keep a small set of example inputs",
                            "Write down the expected result for each",
                            "Re-run the set after every prompt change",
                        ], "say": [
                            "Prompts are code, so test them like code.",
                            "Keep a small set of realistic inputs, perhaps twenty or thirty, and write down what a good answer looks like for each.",
                            "Every time you change the prompt or the model, run the whole set again and compare. This catches regressions before your users do.",
                            "In the next lesson, we will give the model your own documents, so it can answer questions it was never trained on.",
                        ]},
                    ],
                },
                {
                    "key": "aie-4-rag",
                    "title": "Retrieval-Augmented Generation (RAG)",
                    "slides": [
                        {"h": "Retrieval-Augmented Generation", "sub": "Lesson 4 of AI Engineering", "say": [
                            "A language model only knows what was in its training data. It has never seen your course notes or your company handbook.",
                            "Retrieval augmented generation, or RAG, fixes this by finding the relevant text first, and giving it to the model with the question.",
                        ]},
                        {"h": "How RAG works", "bullets": [
                            "Split documents into chunks",
                            "Turn each chunk into an embedding",
                            "Find the chunks closest to the question",
                            "Answer using only those chunks",
                        ], "say": [
                            "RAG has four steps.",
                            "First, split your documents into chunks of a few hundred words.",
                            "Second, turn each chunk into an embedding, which is a list of numbers that captures its meaning.",
                            "Third, when a question arrives, embed it the same way and find the chunks whose embeddings are closest.",
                            "Fourth, send those chunks to the model with the question, and ask it to answer using only that text.",
                        ]},
                        {"h": "Embeddings and similarity", "code": [
                            "import numpy as np",
                            "",
                            "def cosine(a, b):",
                            "    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))",
                            "",
                            "q = embed(\"How do I get a refund?\")",
                            "scores = [cosine(q, embed(c)) for c in chunks]",
                            "top = np.argsort(scores)[-3:][::-1]  # best three",
                        ], "say": [
                            "Embeddings let us compare meaning with simple maths.",
                            "Cosine similarity measures the angle between two vectors. A value near one means the texts are about the same thing.",
                            "We embed the question, score every chunk against it, and keep the three best.",
                            "In a real system, you compute the chunk embeddings once and store them in a vector database, so each search takes milliseconds.",
                        ]},
                        {"h": "Building the prompt", "code": [
                            "context = \"\\n\\n\".join(chunks[i] for i in top)",
                            "prompt = f\"\"\"Answer using only the sources below.",
                            "If the answer is not there, say you do not know.",
                            "",
                            "<sources>",
                            "{context}",
                            "</sources>",
                            "",
                            "Question: {question}\"\"\"",
                        ], "say": [
                            "Now we build the prompt.",
                            "We join the best chunks into one block of context, and wrap it in source tags.",
                            "The instruction is important: answer using only the sources, and if the answer is not there, say you do not know.",
                            "That one sentence greatly reduces hallucinations, because the model is allowed to admit that the information is missing.",
                        ]},
                        {"h": "Chunking choices", "bullets": [
                            "Too small: chunks lose their meaning",
                            "Too large: noise and higher cost",
                            "Overlap chunks slightly at the edges",
                            "Keep titles and headings with the text",
                        ], "say": [
                            "How you split documents matters more than most people expect.",
                            "Chunks that are too small lose their meaning, and chunks that are too large bring noise and cost more tokens.",
                            "A slight overlap between neighbouring chunks stops sentences being cut in half.",
                            "And keep the heading with each chunk, so that a paragraph still makes sense on its own.",
                        ]},
                        {"h": "Evaluating a RAG system", "bullets": [
                            "Retrieval: did we find the right chunks?",
                            "Answer: is it correct and grounded in them?",
                            "Citations: can the user check the source?",
                        ], "say": [
                            "Evaluate the two halves separately.",
                            "For retrieval, check whether the right chunks appear in the top results for your test questions.",
                            "For the answer, check that it is correct, and that every claim is supported by the retrieved text.",
                            "Showing citations to the user also builds trust, because they can open the source and check it themselves.",
                        ]},
                        {"h": "Course summary", "bullets": [
                            "The LLM application stack and its trade offs",
                            "Safe API calls with retries and limits",
                            "Prompts that return validated JSON",
                            "RAG: answers grounded in your own data",
                        ], "say": [
                            "Congratulations, you have finished AI Engineering.",
                            "You learned the layers of an LLM application, and how to balance quality, speed and cost.",
                            "You called a model safely from Python, returned validated JSON, and grounded answers in your own documents with RAG.",
                            "A good next step is to build a small question answering tool for your own notes, and test it with real questions. Good luck.",
                        ]},
                    ],
                },
            ],
        },
    ],
}
