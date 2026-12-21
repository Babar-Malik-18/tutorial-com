"""Machine Learning Engineering (paid course): from data to a served model, with scikit-learn and Flask."""

COURSE = {
    "key": "ml-engineering",
    "title": "Machine Learning Engineering: From Data to a Deployed Model",
    "description": (
        "A practical path through the machine learning workflow in Python. You will prepare data and split it correctly, train "
        "models with scikit-learn pipelines, evaluate them with the right metrics and cross-validation, and save the trained model "
        "and serve it behind a small Flask API with input checks and monitoring. Narrated lessons with worked code and English "
        "captions. Best for learners comfortable with Python and basic pandas."
    ),
    "category": "python",
    "level": "Intermediate",
    "priceMinor": 3499,
    "accent": "#0ea5e9",
    "sections": [
        {
            "title": "Building Models",
            "lessons": [
                {
                    "key": "mle-1-workflow",
                    "title": "The Machine Learning Workflow",
                    "slides": [
                        {"h": "The Machine Learning Workflow", "sub": "Lesson 1 of ML Engineering", "say": [
                            "Welcome to Machine Learning Engineering on Tutorial dot com.",
                            "In this lesson, we walk through the whole workflow, from a business question to a model that runs in production.",
                            "Knowing the full path first makes every later lesson easier to place.",
                        ]},
                        {"h": "What is machine learning?", "bullets": [
                            "Learn a pattern from examples, not hand-written rules",
                            "Supervised: examples come with the right answer",
                            "Regression predicts a number",
                            "Classification predicts a category",
                        ], "say": [
                            "Machine learning means learning a pattern from examples, instead of writing every rule by hand.",
                            "In supervised learning, each example comes with the correct answer, which we call the label.",
                            "When the answer is a number, such as a house price, the task is called regression.",
                            "When the answer is a category, such as spam or not spam, the task is called classification.",
                        ]},
                        {"h": "The workflow", "bullets": [
                            "Frame the problem and the success metric",
                            "Collect and clean the data",
                            "Split, train and evaluate",
                            "Deploy, then monitor and retrain",
                        ], "say": [
                            "Every project follows roughly the same loop.",
                            "First, frame the problem. What exactly are we predicting, and how will we know the model is good enough?",
                            "Then collect and clean the data. In practice, this step takes most of the time.",
                            "Next, split the data, train candidate models and evaluate them fairly.",
                            "Finally, deploy the best model, monitor it, and retrain it when the world changes.",
                        ]},
                        {"h": "Features and labels", "code": [
                            "import pandas as pd",
                            "",
                            'df = pd.read_csv("houses.csv")',
                            'X = df[["area_m2", "rooms", "age_years"]]  # features',
                            'y = df["price"]                             # label',
                            "print(X.shape, y.shape)",
                        ], "say": [
                            "In code, we separate the inputs from the answer.",
                            "The inputs are called features. Here they are the area, the number of rooms and the age of each house.",
                            "The answer we want to predict, the price, is the label.",
                            "By convention, the features are stored in a table called capital X, and the labels in a column called small y.",
                        ]},
                        {"h": "Train and test split", "code": [
                            "from sklearn.model_selection import train_test_split",
                            "",
                            "X_train, X_test, y_train, y_test = train_test_split(",
                            "    X, y, test_size=0.2, random_state=42",
                            ")",
                            "# 80% to learn from, 20% kept for the final check",
                        ], "say": [
                            "Before training, we hide part of the data.",
                            "Train test split keeps twenty percent of the rows aside as a test set, and gives the other eighty percent to the model.",
                            "The random state makes the split repeatable, so you get the same result every time you run it.",
                            "The test set is only used once, at the end, to estimate how the model will do on data it has never seen.",
                        ]},
                        {"h": "Data leakage", "bullets": [
                            "Information from the test set leaks into training",
                            "Example: scaling with statistics of all rows",
                            "Example: a feature that is only known later",
                            "Result: great scores, poor real performance",
                        ], "say": [
                            "The most common serious mistake is data leakage.",
                            "Leakage happens when information from the test set, or from the future, sneaks into training.",
                            "For example, scaling the data using the average of all rows, including the test rows, leaks a little information.",
                            "Another example is a feature that is only known after the event you are predicting.",
                            "Leaky models show excellent scores in the notebook, and then disappoint in production.",
                        ]},
                        {"h": "Start with a baseline", "bullets": [
                            "Predict the average, or the most common class",
                            "Every real model must beat it",
                            "Shows whether the problem is learnable",
                        ], "say": [
                            "Before any clever model, build a baseline.",
                            "For regression, always predict the average price. For classification, always predict the most common class.",
                            "Your real model must beat this baseline clearly. If it cannot, the features may not contain enough signal.",
                            "In the next lesson, we will train real models with scikit learn and compare them with this baseline.",
                        ]},
                    ],
                },
                {
                    "key": "mle-2-train",
                    "title": "Training Models with scikit-learn",
                    "slides": [
                        {"h": "Training Models with scikit-learn", "sub": "Lesson 2 of ML Engineering", "say": [
                            "Scikit learn is the standard Python library for classical machine learning.",
                            "In this lesson, you will train your first model, combine preparation and training in a pipeline, and compare two algorithms.",
                        ]},
                        {"h": "The fit and predict pattern", "code": [
                            "from sklearn.linear_model import LinearRegression",
                            "",
                            "model = LinearRegression()",
                            "model.fit(X_train, y_train)        # learn",
                            "predictions = model.predict(X_test)  # use",
                            "print(predictions[:3])",
                        ], "say": [
                            "Every scikit learn model follows the same pattern.",
                            "You create the model, call fit with the training features and labels, and then call predict on new data.",
                            "Here, linear regression learns one weight for each feature, plus an intercept, to predict the price.",
                            "Because every model shares this interface, you can swap algorithms by changing a single line.",
                        ]},
                        {"h": "Preparing features", "bullets": [
                            "Scale numbers to similar ranges",
                            "Encode categories as numbers",
                            "Fill in missing values",
                            "Learn these steps from training data only",
                        ], "say": [
                            "Most models need the data prepared first.",
                            "Numeric features are often scaled to similar ranges, so that a large number such as area does not dominate.",
                            "Text categories, such as a city name, must be encoded as numbers, for example with one hot encoding.",
                            "Missing values must be filled in or removed.",
                            "And every one of these steps must learn its settings from the training data only, to avoid leakage.",
                        ]},
                        {"h": "Pipelines prevent leakage", "code": [
                            "from sklearn.pipeline import make_pipeline",
                            "from sklearn.preprocessing import StandardScaler",
                            "from sklearn.linear_model import LogisticRegression",
                            "",
                            "clf = make_pipeline(",
                            "    StandardScaler(),",
                            "    LogisticRegression(max_iter=1000),",
                            ")",
                            "clf.fit(X_train, y_train)",
                            "print(clf.score(X_test, y_test))  # accuracy",
                        ], "say": [
                            "A pipeline joins the preparation steps and the model into one object.",
                            "Here the standard scaler and a logistic regression classifier are chained together.",
                            "When we call fit, the scaler learns its averages from the training data only, and the model trains on the scaled values.",
                            "When we score on the test set, the same learned scaling is applied. Leakage from scaling becomes impossible.",
                        ]},
                        {"h": "Trying a tree-based model", "code": [
                            "from sklearn.ensemble import RandomForestClassifier",
                            "",
                            "forest = RandomForestClassifier(",
                            "    n_estimators=200, max_depth=8, random_state=42",
                            ")",
                            "forest.fit(X_train, y_train)",
                            "print(forest.score(X_test, y_test))",
                        ], "say": [
                            "Let us compare a very different algorithm, a random forest.",
                            "A random forest trains many decision trees on random samples of the data, and lets them vote.",
                            "It handles non linear patterns well and does not need scaled features.",
                            "Settings such as the number of trees and the maximum depth are called hyperparameters. We choose them, the model does not learn them.",
                        ]},
                        {"h": "Underfitting and overfitting", "bullets": [
                            "Underfitting: too simple, poor on training and test",
                            "Overfitting: memorises training data, poor on test",
                            "Aim for the simplest model that generalises",
                        ], "say": [
                            "Two problems appear again and again.",
                            "An underfitting model is too simple. It scores badly even on the training data.",
                            "An overfitting model memorises the training data, including its noise. It scores very well in training, and badly on new data.",
                            "The goal is the simplest model that performs well on data it has not seen. In the next lesson, we will measure that properly.",
                        ]},
                    ],
                },
            ],
        },
        {
            "title": "From Notebook to Production",
            "lessons": [
                {
                    "key": "mle-3-evaluate",
                    "title": "Evaluating Models Properly",
                    "slides": [
                        {"h": "Evaluating Models Properly", "sub": "Lesson 3 of ML Engineering", "say": [
                            "A model is only as good as the way you measure it.",
                            "In this lesson, you will choose metrics that match the problem, read a confusion matrix, and use cross validation for fair comparisons.",
                        ]},
                        {"h": "Why accuracy can mislead", "bullets": [
                            "Fraud is 1% of transactions",
                            "\"Never fraud\" scores 99% accuracy",
                            "Yet it catches no fraud at all",
                        ], "say": [
                            "Accuracy is the share of predictions that are correct. It sounds perfect, but it can mislead.",
                            "Imagine that only one percent of transactions are fraud.",
                            "A model that always answers, not fraud, is ninety nine percent accurate, and completely useless.",
                            "When classes are unbalanced, we need better metrics.",
                        ]},
                        {"h": "The confusion matrix", "code": [
                            "from sklearn.metrics import confusion_matrix",
                            "",
                            "print(confusion_matrix(y_test, y_pred))",
                            "# [[TN  FP]",
                            "#  [FN  TP]]",
                            "# TP: fraud caught     FN: fraud missed",
                            "# FP: false alarm      TN: correctly ignored",
                        ], "say": [
                            "The confusion matrix counts the four possible outcomes.",
                            "True positives are fraud cases we caught. False negatives are fraud cases we missed.",
                            "False positives are false alarms, and true negatives are normal transactions we correctly ignored.",
                            "Every classification metric is built from these four numbers.",
                        ]},
                        {"h": "Precision and recall", "bullets": [
                            "Precision = TP / (TP + FP): how many alarms were real",
                            "Recall = TP / (TP + FN): how much fraud we caught",
                            "F1 balances the two",
                        ], "say": [
                            "Precision asks: of all the cases we flagged, how many were really fraud?",
                            "Recall asks: of all the real fraud, how much did we catch?",
                            "Usually you trade one for the other. A medical screening test wants high recall, while a spam filter wants high precision, so real emails are not lost.",
                            "The F1 score combines both into a single number when you need one.",
                        ]},
                        {"h": "Regression metrics", "bullets": [
                            "MAE: average size of the error",
                            "RMSE: punishes large errors more",
                            "R squared: share of variation explained",
                        ], "say": [
                            "For regression, we measure how far the predictions are from the truth.",
                            "Mean absolute error is the average size of the error, in the same unit as the label. It is easy to explain to anyone.",
                            "Root mean squared error punishes large mistakes more heavily.",
                            "And R squared tells you what share of the variation in the label the model explains.",
                        ]},
                        {"h": "Cross-validation", "code": [
                            "from sklearn.model_selection import cross_val_score",
                            "",
                            "scores = cross_val_score(clf, X_train, y_train,",
                            '                         cv=5, scoring="f1")',
                            'print(f"F1: {scores.mean():.3f} +/- {scores.std():.3f}")',
                        ], "say": [
                            "A single split can be lucky or unlucky.",
                            "Five fold cross validation splits the training data into five parts. It trains five times, each time holding out a different part.",
                            "The average score is more reliable, and the standard deviation shows how stable the model is.",
                            "Use cross validation to choose between models and settings, and keep the test set for the final, single check.",
                        ]},
                        {"h": "Tuning hyperparameters", "code": [
                            "from sklearn.model_selection import GridSearchCV",
                            "",
                            "grid = GridSearchCV(forest,",
                            '    {"max_depth": [4, 8, 12], "n_estimators": [100, 300]},',
                            '    cv=5, scoring="f1")',
                            "grid.fit(X_train, y_train)",
                            "print(grid.best_params_)",
                        ], "say": [
                            "Grid search tries every combination of the settings you list, and scores each with cross validation.",
                            "Here it tries three depths and two forest sizes, which is six combinations, each trained five times.",
                            "Best params shows the winning combination. In the next lesson, we will save that model and serve it to real users.",
                        ]},
                    ],
                },
                {
                    "key": "mle-4-deploy",
                    "title": "Saving and Serving a Model",
                    "slides": [
                        {"h": "Saving and Serving a Model", "sub": "Lesson 4 of ML Engineering", "say": [
                            "A model in a notebook helps nobody. In this final lesson, we save the trained pipeline and serve it behind a small web API.",
                            "We also look at what to monitor once real users depend on it.",
                        ]},
                        {"h": "Save the whole pipeline", "code": [
                            "import joblib",
                            "",
                            'joblib.dump(grid.best_estimator_, "model-v1.joblib")',
                            "",
                            "# later, in the API process:",
                            'model = joblib.load("model-v1.joblib")',
                        ], "say": [
                            "Joblib saves a trained scikit learn object to a file.",
                            "Save the whole pipeline, not just the model, so the exact same preparation steps run in production.",
                            "Put a version in the file name, such as v1, so you always know which model produced a prediction.",
                            "One warning: only load model files that you created yourself, because loading a file can run code.",
                        ]},
                        {"h": "A prediction API with Flask", "code": [
                            "from flask import Flask, jsonify, request",
                            "",
                            "app = Flask(__name__)",
                            "",
                            '@app.post("/predict")',
                            "def predict():",
                            "    data = request.get_json()",
                            '    row = [[data["area_m2"], data["rooms"], data["age_years"]]]',
                            '    return jsonify(price=float(model.predict(row)[0]),',
                            '                   model="v1")',
                        ], "say": [
                            "Here is a minimal prediction service using Flask.",
                            "The predict route reads JSON from the request, builds one row of features in the same order used for training, and calls the model.",
                            "It returns the prediction as JSON, together with the model version.",
                            "Any web or mobile app can now get predictions with a single HTTP request.",
                        ]},
                        {"h": "Validate every input", "bullets": [
                            "Check required fields and types",
                            "Reject impossible values, such as negative area",
                            "Return a clear 400 error, never a crash",
                        ], "say": [
                            "Production inputs are messy, so validate them before they reach the model.",
                            "Check that every required field is present and has the right type.",
                            "Reject impossible values, such as a negative area or a house with five hundred rooms.",
                            "When something is wrong, return a clear four hundred error that explains the problem, instead of crashing or guessing.",
                        ]},
                        {"h": "Monitoring in production", "bullets": [
                            "Log inputs, predictions and latency",
                            "Watch for data drift: inputs change over time",
                            "Compare predictions with real outcomes",
                            "Retrain on fresh data, then re-evaluate",
                        ], "say": [
                            "Deployment is the start, not the end.",
                            "Log the inputs, the predictions and how long each request takes.",
                            "Watch for data drift. If house sizes or prices in new requests look different from the training data, the model may become less accurate.",
                            "When the real outcomes arrive, compare them with your predictions.",
                            "Then retrain on fresh data, evaluate again with the same metrics, and release the new version.",
                        ]},
                        {"h": "Course summary", "bullets": [
                            "Frame, split and avoid leakage",
                            "Train with pipelines and compare models",
                            "Measure with the right metrics and cross-validation",
                            "Save, serve, validate and monitor",
                        ], "say": [
                            "Congratulations, you have completed Machine Learning Engineering.",
                            "You learned to frame a problem, split data correctly and avoid leakage.",
                            "You trained models with pipelines, measured them with the right metrics, and tuned them with cross validation.",
                            "Finally, you saved, served and monitored a model like a professional. Try the full loop on a public dataset of your choice.",
                        ]},
                    ],
                },
            ],
        },
    ],
}
