"""Data Analyst Fundamentals (free course): pandas and matplotlib."""

COURSE = {
    "key": "data-analyst",
    "title": "Data Analyst Fundamentals with Python and pandas",
    "description": (
        "Start your data analyst journey with Python. Load real data into pandas, inspect and clean it, answer business questions "
        "with filtering, grouping and aggregation, and present the results with clear matplotlib charts. Each narrated lesson "
        "builds on a small sales dataset and ends with a practical takeaway. Free, beginner friendly, with English captions."
    ),
    "category": "python",
    "level": "Beginner",
    "priceMinor": 0,
    "accent": "#10b981",
    "sections": [
        {
            "title": "Working with Data",
            "lessons": [
                {
                    "key": "da-1-load",
                    "title": "Loading and Exploring Data with pandas",
                    "slides": [
                        {"h": "Loading and Exploring Data", "sub": "Lesson 1 of Data Analyst Fundamentals", "say": [
                            "Welcome to Data Analyst Fundamentals on Tutorial dot com.",
                            "In this lesson, you will learn what a data analyst does, load a dataset with pandas, and explore it before you analyse anything.",
                        ]},
                        {"h": "What a data analyst does", "bullets": [
                            "Turns questions into data tasks",
                            "Collects, cleans and checks data",
                            "Finds patterns and explains them",
                            "Communicates with charts and short reports",
                        ], "say": [
                            "A data analyst helps people make decisions with data.",
                            "The work starts with a question, such as, which product sells best in each region?",
                            "The analyst collects the data, cleans it, and checks that it can be trusted.",
                            "Then they find the patterns, and explain them clearly with charts and short reports.",
                        ]},
                        {"h": "Meet pandas", "bullets": [
                            "A DataFrame is a table: rows and named columns",
                            "A Series is one column",
                            "Reads CSV, Excel, JSON and SQL",
                        ], "say": [
                            "Pandas is the most popular Python library for working with tables.",
                            "Its main object is the data frame, a table with rows and named columns, a little like a spreadsheet.",
                            "A single column is called a series.",
                            "Pandas can read data from CSV files, Excel workbooks, JSON and SQL databases.",
                        ]},
                        {"h": "Load a CSV file", "code": [
                            "import pandas as pd",
                            "",
                            'sales = pd.read_csv("sales.csv", parse_dates=["date"])',
                            "",
                            "sales.head()     # first five rows",
                            "sales.shape      # (rows, columns)",
                        ], "say": [
                            "We import pandas with the short name p d, which is the usual convention.",
                            "Read CSV loads the file into a data frame. Parse dates tells pandas to treat the date column as real dates.",
                            "Head shows the first five rows, which is always the first thing to look at.",
                            "Shape tells you how many rows and columns there are.",
                        ]},
                        {"h": "Inspect the structure", "code": [
                            "sales.info()        # column types and missing values",
                            "sales.describe()    # count, mean, min, max ...",
                            'sales["region"].value_counts()',
                            'sales["product"].nunique()',
                        ], "say": [
                            "Next, inspect the structure.",
                            "Info lists every column with its type and the number of values that are not missing.",
                            "Describe gives summary statistics for the numeric columns, such as the mean, the minimum and the maximum.",
                            "Value counts shows how often each value appears, and n unique counts the distinct products.",
                        ]},
                        {"h": "Selecting data", "code": [
                            'sales["revenue"]                      # one column',
                            'sales[["date", "region", "revenue"]]  # several columns',
                            'sales[sales["region"] == "North"]     # filter rows',
                            'sales.loc[sales["revenue"] > 500, ["product", "revenue"]]',
                        ], "say": [
                            "To select one column, use square brackets with its name. For several columns, pass a list of names.",
                            "To filter rows, put a condition inside the brackets. Here we keep only the rows for the North region.",
                            "Loc lets you filter rows and pick columns in one step. Here we see the product and revenue of every sale above five hundred.",
                        ]},
                        {"h": "Ask before you analyse", "bullets": [
                            "What does one row represent?",
                            "Which period does the data cover?",
                            "Are any values missing or strange?",
                        ], "say": [
                            "Before any analysis, answer three questions.",
                            "What does one row represent? A single sale, a day, or a customer?",
                            "Which period does the data cover?",
                            "And are any values missing or strange? In the next lesson, we will fix those problems.",
                        ]},
                    ],
                },
                {
                    "key": "da-2-clean",
                    "title": "Cleaning and Preparing Data",
                    "slides": [
                        {"h": "Cleaning and Preparing Data", "sub": "Lesson 2 of Data Analyst Fundamentals", "say": [
                            "Real data is messy. Analysts often say that cleaning takes most of the time, and it is worth it.",
                            "In this lesson, you will handle missing values, duplicates, wrong types and inconsistent text.",
                        ]},
                        {"h": "Missing values", "code": [
                            "sales.isna().sum()                  # missing per column",
                            "",
                            'sales = sales.dropna(subset=["revenue"])',
                            'sales["discount"] = sales["discount"].fillna(0)',
                        ], "say": [
                            "Is n a, followed by sum, counts the missing values in each column.",
                            "Then decide, column by column, what missing means.",
                            "A sale without revenue cannot be analysed, so we drop those rows.",
                            "A missing discount probably means no discount, so we fill it with zero. Always write down the choices you make.",
                        ]},
                        {"h": "Duplicates", "code": [
                            "sales.duplicated().sum()     # fully repeated rows",
                            "sales = sales.drop_duplicates()",
                            "",
                            '# repeated order ids are suspicious too',
                            'sales["order_id"].duplicated().sum()',
                        ], "say": [
                            "Duplicated rows often appear when files are combined or exported twice.",
                            "Duplicated, followed by sum, counts them, and drop duplicates removes them.",
                            "Also check the columns that should be unique, such as an order id. A repeated order id may mean the same sale was recorded twice.",
                        ]},
                        {"h": "Fix data types", "code": [
                            'sales["revenue"] = pd.to_numeric(sales["revenue"], errors="coerce")',
                            'sales["date"] = pd.to_datetime(sales["date"])',
                            'sales["month"] = sales["date"].dt.to_period("M")',
                        ], "say": [
                            "Numbers are sometimes stored as text, for example with a currency sign.",
                            "To numeric converts a column to numbers, and errors equals coerce turns values it cannot read into missing values, so you can find them.",
                            "To datetime converts text to dates, and the d t accessor then gives you parts of the date, such as the month.",
                        ]},
                        {"h": "Consistent text", "code": [
                            'sales["region"] = sales["region"].str.strip().str.title()',
                            '# " north", "NORTH", "North " -> "North"',
                            "",
                            'sales["region"] = sales["region"].replace({"N.": "North"})',
                        ], "say": [
                            "Text categories are a common trap. North with a space, north in capitals, and north with a full stop look different to the computer.",
                            "Strip removes extra spaces, and title gives every value the same capitalisation.",
                            "Replace maps any remaining variants to one standard name.",
                            "After this step, grouping by region gives one row per real region.",
                        ]},
                        {"h": "Check, then save", "bullets": [
                            "Re-run info() and describe()",
                            "Look for impossible values, such as negative prices",
                            "Save the clean file and keep the raw one",
                        ], "say": [
                            "After cleaning, check your work.",
                            "Run info and describe again, and confirm that the types and counts look right.",
                            "Look for impossible values, such as negative prices or dates in the future.",
                            "Then save the clean data to a new file, and keep the raw file untouched, so you can always start again.",
                        ]},
                    ],
                },
            ],
        },
        {
            "title": "Analysis and Visualisation",
            "lessons": [
                {
                    "key": "da-3-analyse",
                    "title": "Analysing and Visualising Data",
                    "slides": [
                        {"h": "Analysing and Visualising Data", "sub": "Lesson 3 of Data Analyst Fundamentals", "say": [
                            "Now the data is clean, we can answer real questions.",
                            "In this lesson, you will group and summarise data with pandas, and present the answers with clear charts.",
                        ]},
                        {"h": "Group and summarise", "code": [
                            'by_region = (sales.groupby("region")["revenue"]',
                            "                  .sum()",
                            "                  .sort_values(ascending=False))",
                            "print(by_region)",
                        ], "say": [
                            "Group by is the most useful tool in data analysis.",
                            "It splits the rows into groups, here one group per region, applies a calculation, and combines the results.",
                            "We add up the revenue in each region and sort the result from highest to lowest.",
                            "In three lines, we have answered the question: which region earns the most?",
                        ]},
                        {"h": "Several measures at once", "code": [
                            'summary = sales.groupby("product").agg(',
                            '    orders=("order_id", "count"),',
                            '    revenue=("revenue", "sum"),',
                            '    avg_order=("revenue", "mean"),',
                            ").round(2)",
                        ], "say": [
                            "Agg calculates several measures in one step.",
                            "For each product, we count the orders, add up the revenue, and work out the average order value.",
                            "Naming each result, such as orders and revenue, gives the summary table clear column names.",
                        ]},
                        {"h": "Trends over time", "code": [
                            'monthly = sales.groupby("month")["revenue"].sum()',
                            "growth = monthly.pct_change() * 100",
                            "print(growth.round(1))   # % change month to month",
                        ], "say": [
                            "Many business questions are about change over time.",
                            "Grouping by month gives total revenue for each month.",
                            "Percent change then shows how much revenue grew or fell compared with the previous month.",
                        ]},
                        {"h": "Charts with matplotlib", "code": [
                            "import matplotlib.pyplot as plt",
                            "",
                            "fig, ax = plt.subplots(figsize=(8, 4))",
                            'monthly.plot(ax=ax, marker="o")',
                            'ax.set_title("Monthly revenue (USD)")',
                            'ax.set_xlabel("Month"); ax.set_ylabel("Revenue")',
                            'fig.savefig("monthly_revenue.png", dpi=150)',
                        ], "say": [
                            "Matplotlib turns these results into charts.",
                            "We create a figure, draw the monthly revenue as a line with a marker on each point, and add a title and axis labels.",
                            "Save fig writes the chart to an image file that you can put in a report or a slide.",
                        ]},
                        {"h": "Choose the right chart", "bullets": [
                            "Line: change over time",
                            "Bar: compare categories",
                            "Histogram: distribution of one number",
                            "Scatter: relationship between two numbers",
                        ], "say": [
                            "Choosing the right chart matters as much as the numbers.",
                            "Use a line chart for change over time, and a bar chart to compare categories, such as regions.",
                            "Use a histogram to see how one number is distributed, such as order sizes.",
                            "And use a scatter plot to see whether two numbers move together, such as discount and revenue.",
                        ]},
                        {"h": "Tell the story", "bullets": [
                            "Lead with the answer, not the method",
                            "One message per chart, in the title",
                            "Mention limits of the data",
                        ], "say": [
                            "Finally, communicate clearly.",
                            "Lead with the answer, such as, the North region grew twelve percent in March, and then show the evidence.",
                            "Give each chart one message, and put that message in its title.",
                            "And be honest about the limits of the data. Congratulations, you have completed Data Analyst Fundamentals.",
                        ]},
                    ],
                },
            ],
        },
    ],
}
