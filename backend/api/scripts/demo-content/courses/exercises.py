"""A "Try it yourself" slide for every lesson and video, inserted just before its last slide (see content.py)."""

EXERCISES = {
    "aie-1-role": (["List three features in an app you use that could use an LLM", "For each, name the main risk: quality, cost or speed", "Decide which one a small, fast model could handle"], [
        "Time to practise. Pause the video, and think of an app you use every day.",
        "Write down three features in it that could use a language model, such as search, summaries or support replies.",
        "For each feature, name the biggest risk: wrong answers, high cost, or slow responses.",
        "Then decide which feature a small, fast model could handle well. There is no single right answer, the goal is to practise the trade offs.",
    ]),
    "aie-2-api": (["Store a key in an environment variable", "Send one request with a system prompt", "Print the answer and the stop reason", "Set max_tokens very low and see what changes"], [
        "Now try it yourself.",
        "Create an API key with a provider of your choice, and store it in an environment variable.",
        "Send one request that includes a system prompt, and print both the answer and the stop reason.",
        "Then set max tokens to a very small number, such as twenty, and run it again. Notice how the stop reason changes when the answer is cut off.",
    ]),
    "aie-3-prompts": (["Write a prompt that labels support emails as JSON", "Fields: category, urgency, needs_reply", "Validate it with a Pydantic model", "Test it on five emails, including one odd one"], [
        "Here is your exercise.",
        "Write a prompt that labels customer support emails and returns JSON with three fields: a category, an urgency level, and whether the email needs a reply.",
        "Validate the result with a Pydantic model, and add a safe fallback.",
        "Test it on five different emails, and include one strange email, such as an empty message or one that tries to change your instructions.",
    ]),
    "aie-4-rag": (["Split one of your own documents into chunks", "Embed the chunks and one question", "Print the three closest chunks", "Ask a question the document cannot answer"], [
        "For your final exercise, build a tiny RAG pipeline.",
        "Take one of your own documents, such as lecture notes, and split it into chunks of about two hundred words.",
        "Embed the chunks and a question, and print the three closest chunks. Do they really contain the answer?",
        "Finally, ask a question the document cannot answer, and check that your prompt makes the model say it does not know.",
    ]),
    "mle-1-workflow": (["Pick a public dataset, such as house prices", "Name the label and three features", "Split it 80 / 20 with a fixed random_state", "Compute the baseline: predict the mean"], [
        "Let us practise the workflow.",
        "Download a small public dataset, for example house prices or student grades.",
        "Choose the label you want to predict, and three features that might help.",
        "Split the data eighty, twenty with a fixed random state, and compute the baseline error by always predicting the average. Keep that number, you will beat it in the next lesson.",
    ]),
    "mle-2-train": (["Train LinearRegression on your split", "Wrap it in a pipeline with StandardScaler", "Train a RandomForest and compare scores", "Compare both with your baseline"], [
        "Your exercise for this lesson.",
        "Using the split from the last lesson, train a linear regression model inside a pipeline with a standard scaler.",
        "Then train a random forest and compare the two test scores.",
        "Finally, compare both with your baseline. If a model barely beats the baseline, think about which features you could add.",
    ]),
    "mle-3-evaluate": (["Train a classifier on an unbalanced dataset", "Print the confusion matrix", "Compare accuracy, precision and recall", "Run 5-fold cross-validation with F1"], [
        "Here is your practice task.",
        "Train a classifier on a dataset where one class is rare, such as fraud or disease detection.",
        "Print the confusion matrix, and compare accuracy with precision and recall. Which number tells the real story?",
        "Then run five fold cross validation with the F1 score, and note both the average and the spread.",
    ]),
    "mle-4-deploy": (["Save your best pipeline with joblib", "Serve it with a Flask /predict route", "Reject missing or impossible inputs", "Log each request's input and latency"], [
        "Your final exercise brings everything together.",
        "Save your best pipeline with joblib, and load it in a small Flask application with a predict route.",
        "Add input checks that reject missing fields and impossible values with a clear four hundred error.",
        "Then log every request's input, prediction and response time. Send a few requests with a tool such as curl, and read your logs.",
    ]),
    "da-1-load": (["Load any CSV file into pandas", "Run head(), info() and describe()", "Find the most common value in one column", "Filter rows with one condition"], [
        "Time to practise.",
        "Find any CSV file, for example from a public open data portal, and load it with read CSV.",
        "Run head, info and describe, and write down what one row represents.",
        "Then use value counts to find the most common value in one column, and filter the rows with one condition of your own.",
    ]),
    "da-2-clean": (["Count missing values in every column", "Decide: drop, fill or keep, and write down why", "Remove duplicates and fix one data type", "Standardise one text column"], [
        "Here is your cleaning exercise.",
        "Using your dataset, count the missing values in every column, and decide for each column whether to drop, fill or keep them. Write down why.",
        "Remove duplicate rows, and fix the type of at least one column, such as a date stored as text.",
        "Finally, standardise one text column with strip and title, and check the result with value counts.",
    ]),
    "da-3-analyse": (["Answer one question with groupby", "Build a summary with agg()", "Draw one bar chart and one line chart", "Write a one-sentence finding for each"], [
        "For your final exercise, answer a real question with your data.",
        "Use group by to compare categories, and build a summary table with agg.",
        "Draw one bar chart and one line chart, each with a clear title and labelled axes.",
        "Then write one sentence for each chart that states the finding, as if you were reporting to a manager.",
    ]),
    "uai-1-basics": (["Ask an AI tool to explain a topic you know well", "Mark anything wrong or vague", "Ask it for a source, then check that source", "Note one task where AI helped and one where it did not"], [
        "Now try this.",
        "Ask an AI assistant to explain a topic you already know well, and mark anything that is wrong or vague.",
        "Ask it for a source for one claim, and then check whether that source really exists and says the same thing.",
        "Finally, note one task where the tool clearly helped you, and one where it did not.",
    ]),
    "uai-2-prompts": (["Write a weak prompt and a strong prompt for the same task", "Compare the two answers", "Improve the answer with two follow-ups", "Ask the tool to quiz you on a topic"], [
        "Here is your exercise.",
        "Pick a topic you are studying, and write a weak prompt and a strong prompt for the same task, using goal, context, constraints and format.",
        "Compare the two answers side by side.",
        "Then improve the better answer with two follow up messages, and finish by asking the tool to quiz you on the topic.",
    ]),
    "uai-3-coding": (["Ask an AI tool for a small function", "Write tests, including edge cases", "Run them and fix any failure", "Check every library call in the docs"], [
        "For your final exercise, practise the safe workflow.",
        "Ask an AI tool to write a small function, such as one that checks whether a password is strong.",
        "Write tests for it yourself, including edge cases such as an empty string, and run them.",
        "Fix any failure, and check every library function it used in the official documentation.",
    ]),
    "php-1-intro": (["Install PHP and start the built-in server", "Print your name and age with variables", "Use strlen and strtoupper on your name", "Show a greeting based on the hour"], [
        "Time to practise.",
        "Install PHP, create a file in a new folder, and start the built in server.",
        "Store your name and age in variables, and print a sentence that uses both.",
        "Use string length and string to upper on your name, and then build a page that greets visitors differently in the morning and the afternoon.",
    ]),
    "php-2-control": (["Store five students and their scores", "Print each with a foreach loop", "Show a grade with if / elseif / else", "Count how many students passed"], [
        "Here is your exercise.",
        "Create an associative array of five students and their scores.",
        "Loop over it with foreach, and print each student's name, score and grade, using if, elseif and else.",
        "Finally, count how many students passed, and print the total at the end.",
    ]),
    "php-3-forms": (["Build a feedback form with name and message", "Validate both fields on the server", "Show all errors at once", "Escape the output with your e() helper"], [
        "Now build something yourself.",
        "Create a feedback form with a name and a message, sent with the post method.",
        "Validate both fields on the server, and show all the errors at once if anything is wrong.",
        "When the form is valid, print a thank you message, and escape every value with your e helper. Try typing a script tag to check that it is shown as text.",
    ]),
    "php-4-database": (["Create a messages table in MySQL or SQLite", "Save your feedback form with a prepared statement", "List the latest ten messages", "Try an injection string and see it stored as text"], [
        "For your final exercise, connect your feedback form to a database.",
        "Create a messages table in MySQL, or in SQLite, which needs no server.",
        "Save each valid submission with a prepared statement, and list the latest ten messages on the page.",
        "Then type a quote followed by, or one equals one, into the form. Thanks to prepared statements, it is simply stored as text.",
    ]),
    "vid-neural-networks": (["Compute one neuron by hand with NumPy", "Change one weight and watch the output", "Swap ReLU for sigmoid", "Train the Keras model on a small dataset"], [
        "Try it yourself.",
        "Copy the single neuron example, and change one weight at a time to see how the output moves.",
        "Swap the ReLU activation for a sigmoid, and compare the results.",
        "If you have TensorFlow installed, train the small Keras model on a public dataset, and watch the loss fall with each epoch.",
    ]),
    "vid-numpy": (["Rewrite a Python loop with vectorised NumPy", "Filter an array with a mask", "Sum a 2D array along each axis", "Standardise the columns with broadcasting"], [
        "Here is a short practice task.",
        "Take a Python loop that adds or multiplies numbers, and rewrite it with vectorised NumPy.",
        "Filter an array with a mask, and sum a two dimensional array along each axis.",
        "Finally, standardise every column of a small table with broadcasting, and check that each column now has a mean of zero.",
    ]),
    "vid-php-sessions": (["Count page visits with a session", "Hash and verify a password", "Regenerate the id after sign-in", "Inspect the cookie flags in the browser"], [
        "Try it yourself.",
        "Build a page that counts visits with a session.",
        "Then hash a password with password hash, and check it with password verify, once with the right password and once with a wrong one.",
        "Add session regenerate id after a successful sign in, and use your browser's developer tools to confirm the cookie is secure, HTTP only and same site.",
    ]),
}


def with_exercises(slides, key):
    """Inserts the lesson's exercise slide before its final summary slide."""
    if key not in EXERCISES:
        return slides
    bullets, say = EXERCISES[key]
    return slides[:-1] + [{"h": "Try it yourself", "bullets": bullets, "say": say}] + slides[-1:]
