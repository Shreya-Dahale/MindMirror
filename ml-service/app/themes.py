"""Keyword-based theme tagging for MindMirror journal entries.

Themes: studies, work, sleep, health, family, friends, travel, nature, hobbies, other.
GoEmotions has no theme labels, so deterministic word-boundary keyword matching is used.
"""

from __future__ import annotations

import re

THEMES = {
    "studies": [
        "exam", "exams", "study", "studies", "studying", "studied", "college",
        "university", "class", "classes", "assignment", "assignments", "project",
        "projects", "test", "tests", "lecture", "lectures", "marks", "grade",
        "grades", "homework", "syllabus", "semester",
    ],
    "work": [
        "job", "jobs", "work", "working", "worked", "office", "career",
        "meeting", "meetings", "manager", "colleague", "colleagues", "boss",
        "company", "internship", "deadline", "deadlines", "client", "clients",
        "team", "salary",
    ],
    "sleep": [
        "sleep", "slept", "sleeping", "tired", "insomnia", "rest", "rested",
        "nap", "napped", "exhausted", "fatigue", "bedtime", "awake",
    ],
    "health": [
        "health", "healthy", "exercise", "exercised", "gym", "workout", "pain",
        "doctor", "medicine", "sick", "ill", "headache", "fever", "walk",
        "walked", "walking", "diet", "therapy",
    ],
    "family": [
        "mother", "father", "mom", "dad", "parents", "parent", "family",
        "brother", "sister", "sibling", "grandmother", "grandfather", "home",
    ],
    "friends": [
        "friend", "friends", "buddy", "classmate", "classmates", "roommate",
        "bestie", "hangout",
    ],
    "travel": [
        "travel", "traveled", "travelled", "trip", "trips", "journey",
        "vacation", "holiday", "holidays", "flight", "train", "metro",
        "bus", "traffic", "commute", "airport",
    ],
    "nature": [
        "nature", "rain", "rained", "raining", "forest", "mountain",
        "mountains", "beach", "sunset", "sunrise", "garden", "park",
        "trees", "sky", "weather", "breeze",
    ],
    "hobbies": [
        "music", "movie", "movies", "game", "games", "gaming", "painting",
        "reading", "book", "books", "dance", "dancing", "drawing", "football",
        "cricket", "cooking", "baked", "baking", "guitar", "photography",
    ],
}

_THEME_PATTERNS = {
    theme: re.compile(
        r"\b(?:" + "|".join(re.escape(kw) for kw in keywords) + r")\b",
        re.IGNORECASE,
    )
    for theme, keywords in THEMES.items()
}


def detect_themes(text: str) -> list[str]:
    """Detect themes in a single text; returns ['other'] if no theme matches."""
    if not text or not text.strip():
        return ["other"]

    detected = [
        theme
        for theme, pattern in _THEME_PATTERNS.items()
        if pattern.search(text)
    ]

    if not detected:
        detected.append("other")

    return detected


def detect_themes_for_prompts(texts: list[str]) -> list[str]:
    """Detect deduplicated themes across multiple prompt answers."""
    non_empty = [t for t in texts if t and t.strip()]
    if not non_empty:
        return []

    found: list[str] = []
    for text in non_empty:
        for theme in detect_themes(text):
            if theme != "other" and theme not in found:
                found.append(theme)

    return found if found else ["other"]
