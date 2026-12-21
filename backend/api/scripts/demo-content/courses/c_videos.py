"""Standalone narrated videos (not part of a course)."""

VIDEOS = [
    {
        "key": "vid-neural-networks",
        "title": "Neural Networks Explained Simply",
        "label": "Python · Machine Learning",
        "tagline": "Neurons, layers, loss and training in plain English",
        "category": "python",
        "accent": "#ec4899",
        "description": (
            "A clear, narrated introduction to neural networks for programmers. Learn what a neuron computes, how layers are "
            "stacked, what a loss function measures, and how gradient descent and backpropagation train a network. Ends with a "
            "small Keras-style example in Python. English captions included."
        ),
        "slides": [
            {"h": "Neural Networks Explained Simply", "sub": "Neurons, layers, loss and training", "say": [
                "Neural networks power image recognition, speech recognition and large language models.",
                "In this video, we will build up the idea step by step, with no heavy maths.",
            ]},
            {"h": "One artificial neuron", "bullets": [
                "Takes several numbers as input",
                "Multiplies each by a weight and adds a bias",
                "Passes the total through an activation function",
            ], "say": [
                "Everything starts with a single artificial neuron.",
                "It receives several numbers, for example the pixels of an image or the features of a house.",
                "It multiplies each input by a weight, adds them up, and adds one more number called the bias.",
                "Then it passes the total through an activation function, which decides how strongly the neuron fires.",
            ]},
            {"h": "In code", "code": [
                "import numpy as np",
                "",
                "def relu(z):",
                "    return np.maximum(0, z)",
                "",
                "x = np.array([0.5, 1.2, -0.3])   # inputs",
                "w = np.array([0.8, -0.4, 0.6])   # weights",
                "b = 0.1                          # bias",
                "print(relu(np.dot(w, x) + b))",
            ], "say": [
                "Here is one neuron in a few lines of Python.",
                "We take the dot product of the inputs and the weights, which multiplies each pair and adds them up, and then add the bias.",
                "The ReLU activation keeps positive values and turns negative values into zero.",
                "That is all one neuron does. The power comes from connecting many of them.",
            ]},
            {"h": "Layers", "bullets": [
                "Input layer: the raw features",
                "Hidden layers: learn useful patterns",
                "Output layer: the prediction",
            ], "say": [
                "Neurons are arranged in layers.",
                "The input layer simply holds the features.",
                "Hidden layers combine them into more and more useful patterns. In an image network, early layers detect edges, and later layers detect shapes and objects.",
                "The output layer produces the prediction, such as a price, or a probability for each class.",
            ]},
            {"h": "Why activation functions matter", "bullets": [
                "Without them, many layers act like one",
                "They let the network learn curves, not just lines",
                "Common choices: ReLU, sigmoid, softmax",
            ], "say": [
                "Why do we need activation functions?",
                "Without them, stacking layers would still only produce a straight line relationship, no matter how many layers you add.",
                "Activations add bends, so the network can learn complex, curved patterns.",
                "ReLU is common in hidden layers. Sigmoid and softmax are used at the output to produce probabilities.",
            ]},
            {"h": "Measuring mistakes: the loss", "bullets": [
                "Loss = how wrong the predictions are",
                "Regression: mean squared error",
                "Classification: cross-entropy",
            ], "say": [
                "To learn, the network needs to know how wrong it is.",
                "The loss function turns all its mistakes into one number. Lower is better.",
                "For predicting numbers, we often use mean squared error. For classification, we use cross entropy.",
            ]},
            {"h": "Learning: gradient descent", "bullets": [
                "Find which way each weight should move",
                "Take a small step downhill",
                "Backpropagation computes the directions",
                "Repeat over many batches and epochs",
            ], "say": [
                "Training is like walking down a hill in fog.",
                "For every weight, we work out whether increasing it would raise or lower the loss. This direction is called the gradient.",
                "Then we move every weight a small step downhill. The size of the step is the learning rate.",
                "Backpropagation is the efficient method that computes all these gradients, layer by layer, from the output back to the input.",
                "We repeat this over many small batches of data. One pass over the whole dataset is called an epoch.",
            ]},
            {"h": "A small network in Keras", "code": [
                "from tensorflow import keras",
                "",
                "model = keras.Sequential([",
                "    keras.Input(shape=(20,)),",
                '    keras.layers.Dense(64, activation="relu"),',
                '    keras.layers.Dense(1, activation="sigmoid"),',
                "])",
                'model.compile(optimizer="adam", loss="binary_crossentropy",',
                '              metrics=["accuracy"])',
                "model.fit(X_train, y_train, epochs=10, validation_split=0.2)",
            ], "say": [
                "Libraries do all of this for you.",
                "This Keras model has twenty inputs, one hidden layer of sixty four ReLU neurons, and one sigmoid output for a yes or no prediction.",
                "Compile chooses the Adam optimiser, which is a smarter form of gradient descent, and the binary cross entropy loss.",
                "Fit trains for ten epochs, and keeps twenty percent of the data aside to check for overfitting.",
            ]},
            {"h": "Key takeaways", "bullets": [
                "A neuron: weighted sum, bias, activation",
                "Layers build complex patterns from simple ones",
                "Training: reduce the loss with gradient descent",
            ], "say": [
                "Let us recap.",
                "A neuron computes a weighted sum, adds a bias and applies an activation.",
                "Layers of neurons build complex patterns out of simple ones.",
                "And training repeatedly nudges every weight to reduce the loss. Thanks for watching.",
            ]},
        ],
    },
    {
        "key": "vid-numpy",
        "title": "NumPy Essentials for Data and AI",
        "label": "Python · Data",
        "tagline": "Arrays, vectorised maths, indexing and broadcasting",
        "category": "python",
        "accent": "#14b8a6",
        "description": (
            "NumPy is the foundation of data analysis and machine learning in Python. This narrated video covers creating arrays, "
            "shapes, vectorised arithmetic, indexing and boolean masks, aggregation along axes, and broadcasting, with short code "
            "examples and English captions."
        ),
        "slides": [
            {"h": "NumPy Essentials for Data and AI", "sub": "The array library behind pandas and scikit-learn", "say": [
                "NumPy is the library underneath pandas, scikit learn and most of the Python data world.",
                "In this video, you will learn the essentials: arrays, fast maths, indexing and broadcasting.",
            ]},
            {"h": "Why NumPy?", "bullets": [
                "Arrays of one type, stored compactly",
                "Maths runs in fast compiled code",
                "Often 10 to 100 times faster than loops",
            ], "say": [
                "A NumPy array stores many values of the same type in one compact block of memory.",
                "Operations on the whole array run in fast compiled code, instead of a Python loop.",
                "For numeric work, this is often ten to a hundred times faster, and the code is shorter too.",
            ]},
            {"h": "Creating arrays", "code": [
                "import numpy as np",
                "",
                "a = np.array([3, 1, 4, 1, 5])",
                "zeros = np.zeros((2, 3))        # 2 rows, 3 columns",
                "steps = np.arange(0, 10, 2)     # [0 2 4 6 8]",
                "grid = np.linspace(0, 1, 5)     # 5 evenly spaced values",
                "print(a.shape, zeros.shape, a.dtype)",
            ], "say": [
                "You can create an array from a Python list with n p dot array.",
                "Zeros makes an array filled with zeros, here with two rows and three columns.",
                "A range gives evenly stepped values, and lin space gives a fixed number of evenly spaced values between two ends.",
                "Every array has a shape, which lists the size of each dimension, and a d type, which is the type of its values.",
            ]},
            {"h": "Vectorised arithmetic", "code": [
                "prices = np.array([120.0, 80.0, 45.5])",
                "qty = np.array([2, 5, 10])",
                "",
                "revenue = prices * qty        # element by element",
                "print(revenue)                # [240. 400. 455.]",
                "print(revenue.sum())          # 1095.0",
            ], "say": [
                "Arithmetic works element by element, with no loop.",
                "Multiplying the prices array by the quantity array multiplies each pair, giving the revenue for every product.",
                "Sum then adds them up. This style is called vectorised code, and it is both faster and easier to read.",
            ]},
            {"h": "Indexing and masks", "code": [
                "m = np.arange(12).reshape(3, 4)",
                "print(m[1, 2])        # row 1, column 2 -> 6",
                "print(m[:, 0])        # first column",
                "",
                "scores = np.array([45, 82, 67, 91])",
                "print(scores[scores >= 60])   # [82 67 91]",
            ], "say": [
                "Reshape turns twelve numbers into a grid of three rows and four columns.",
                "You index with a row and a column, separated by a comma. A colon means all, so colon comma zero selects the first column.",
                "A condition such as scores greater than or equal to sixty produces a true and false mask.",
                "Using that mask as an index keeps only the passing scores.",
            ]},
            {"h": "Aggregating along an axis", "code": [
                "sales = np.array([[10, 20, 30],",
                "                  [15, 25, 35]])   # 2 stores x 3 days",
                "",
                "print(sales.sum(axis=0))   # per day:   [25 45 65]",
                "print(sales.sum(axis=1))   # per store: [60 75]",
                "print(sales.mean())        # overall:   22.5",
            ], "say": [
                "Here each row is a store and each column is a day.",
                "Axis zero works down the rows, so sum with axis zero gives the total for each day.",
                "Axis one works across the columns, giving the total for each store.",
                "Without an axis, the function uses every value, so mean gives the overall average.",
            ]},
            {"h": "Broadcasting", "code": [
                "data = np.array([[1.0, 200.0],",
                "                 [2.0, 400.0],",
                "                 [3.0, 600.0]])",
                "",
                "scaled = (data - data.mean(axis=0)) / data.std(axis=0)",
                "print(scaled.round(2))",
            ], "say": [
                "Broadcasting lets NumPy combine arrays of different shapes.",
                "Here we subtract the mean of each column from every row, and divide by each column's standard deviation.",
                "NumPy stretches the small row of means across all the rows automatically.",
                "This is exactly how features are standardised before training a machine learning model.",
            ]},
            {"h": "Key takeaways", "bullets": [
                "Arrays: one type, a shape, fast maths",
                "Vectorise instead of looping",
                "Masks filter, axes aggregate",
                "Broadcasting combines different shapes",
            ], "say": [
                "To recap, NumPy arrays hold values of one type, have a shape, and support fast maths.",
                "Write vectorised code instead of loops, use masks to filter, and axes to aggregate.",
                "And broadcasting lets you combine arrays of different shapes. Thanks for watching.",
            ]},
        ],
    },
    {
        "key": "vid-php-sessions",
        "title": "PHP Sessions and Secure Login Basics",
        "label": "PHP · Web Security",
        "tagline": "Sessions, password hashing and safe sign-in",
        "category": "php",
        "lang": "php",
        "accent": "#6366f1",
        "description": (
            "Learn how PHP remembers a signed-in user between requests. This narrated video explains cookies and sessions, "
            "storing passwords safely with password_hash and password_verify, building a simple login check with PDO, and "
            "protecting sessions with secure cookie settings and session_regenerate_id. English captions included."
        ),
        "slides": [
            {"h": "PHP Sessions and Secure Login Basics", "sub": "Remembering users safely", "say": [
                "The web forgets you between requests. Every page load is a new, separate request.",
                "In this video, you will learn how PHP sessions remember a signed in user, and how to build a login that is safe.",
            ]},
            {"h": "Cookies and sessions", "bullets": [
                "A cookie is stored by the browser",
                "A session is stored on the server",
                "The browser keeps only a random session id",
            ], "say": [
                "A cookie is a small piece of data that the browser stores and sends back with every request to the same site.",
                "A session keeps the real data on the server instead.",
                "The browser only holds a long random session id in a cookie, and PHP uses it to find the right session data.",
            ]},
            {"h": "Using a session", "code": [
                "<?php",
                "session_start();",
                "",
                '$_SESSION["visits"] = ($_SESSION["visits"] ?? 0) + 1;',
                'echo "Visits this session: " . $_SESSION["visits"];',
            ], "say": [
                "Session start must run before any output. It creates a new session, or loads the existing one.",
                "Then the special dollar underscore SESSION array works like a normal array that survives between requests.",
                "Here we count how many pages this visitor has opened.",
            ]},
            {"h": "Never store plain passwords", "code": [
                "<?php",
                "// when the account is created",
                "$hash = password_hash($password, PASSWORD_DEFAULT);",
                "",
                "// when the user signs in",
                "if (password_verify($password, $hash)) {",
                '    echo "Correct password";',
                "}",
            ], "say": [
                "Never store passwords as plain text, and never invent your own encryption.",
                "Password hash creates a slow, salted hash, using a strong algorithm chosen by PHP.",
                "When the user signs in, password verify checks the typed password against the stored hash.",
                "Even if your database leaks, the original passwords are very hard to recover.",
            ]},
            {"h": "A login check", "code": [
                "<?php",
                '$stmt = $pdo->prepare("SELECT id, password_hash FROM users WHERE email = ?");',
                "$stmt->execute([$email]);",
                "$user = $stmt->fetch(PDO::FETCH_ASSOC);",
                "",
                'if ($user && password_verify($password, $user["password_hash"])) {',
                "    session_regenerate_id(true);",
                '    $_SESSION["user_id"] = $user["id"];',
                "} else {",
                '    $error = "Email or password is incorrect.";',
                "}",
            ], "say": [
                "Here is a complete login check.",
                "We find the user by email with a prepared statement, which prevents SQL injection.",
                "If the user exists and the password matches, we regenerate the session id, and store the user id in the session.",
                "Otherwise, we show one general message. Do not say whether the email or the password was wrong, because that helps attackers.",
            ]},
            {"h": "Why regenerate the id?", "bullets": [
                "Stops session fixation attacks",
                "Do it on sign-in and when privileges change",
                "Destroy the session on sign-out",
            ], "say": [
                "Session regenerate id gives the user a new session id at the moment they sign in.",
                "This stops an attack called session fixation, where an attacker tricks a victim into using a session id the attacker already knows.",
                "Do the same whenever privileges change, and destroy the session completely when the user signs out.",
            ]},
            {"h": "Secure cookie settings", "code": [
                "<?php",
                "session_set_cookie_params([",
                '    "secure" => true,     // HTTPS only',
                '    "httponly" => true,   // hidden from JavaScript',
                '    "samesite" => "Lax",  // limits cross-site requests',
                "]);",
                "session_start();",
            ], "say": [
                "Finally, protect the session cookie itself.",
                "Secure means the cookie is only sent over HTTPS.",
                "HTTP only hides it from JavaScript, so a cross site scripting bug cannot read it.",
                "And same site lax stops most requests from other websites from carrying the cookie.",
            ]},
            {"h": "Key takeaways", "bullets": [
                "Sessions keep data on the server",
                "password_hash and password_verify",
                "Regenerate the id on sign-in",
                "Secure, HttpOnly, SameSite cookies",
            ], "say": [
                "To recap: sessions keep user data on the server, identified by a random id.",
                "Store passwords only with password hash, and check them with password verify.",
                "Regenerate the session id on sign in, and use secure, HTTP only, same site cookies. Thanks for watching.",
            ]},
        ],
    },
]
