"""All narrated demo courses and standalone videos (see make_courses.py)."""
from c_ai_engineering import COURSE as AI_ENGINEERING
from c_data_analyst import COURSE as DATA_ANALYST
from c_languages import COURSES as LANGUAGE_COURSES
from c_languages import EXERCISES as LANGUAGE_EXERCISES
from c_ml_engineering import COURSE as ML_ENGINEERING
from c_php import COURSE as LEARN_PHP
from c_using_ai import COURSE as USING_AI
from c_videos import VIDEOS

# Two paid courses; the others are free.
COURSES = [AI_ENGINEERING, ML_ENGINEERING, DATA_ANALYST, USING_AI, LEARN_PHP, *LANGUAGE_COURSES]

# Every lesson and video gets a practice slide before its summary (exercises.py).
from exercises import EXERCISES, with_exercises  # noqa: E402

EXERCISES.update(LANGUAGE_EXERCISES)

for _course in COURSES:
    for _section in _course["sections"]:
        for _lesson in _section["lessons"]:
            _lesson["slides"] = with_exercises(_lesson["slides"], _lesson["key"])
for _video in VIDEOS:
    _video["slides"] = with_exercises(_video["slides"], _video["key"])
