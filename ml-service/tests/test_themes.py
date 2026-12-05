"""Unit tests for keyword-based theme detection."""

from __future__ import annotations

import pytest

from app.themes import THEMES, detect_themes, detect_themes_for_prompts


@pytest.mark.parametrize(
    ("text", "expected_theme"),
    [
        ("I studied for my college exam and finished the assignment.", "studies"),
        ("Long meeting with my manager at the office about a deadline.", "work"),
        ("I felt exhausted after insomnia and needed a nap.", "sleep"),
        ("Visited the doctor for my headache, then went to the gym.", "health"),
        ("Had dinner at home with my mom, dad, and sister.", "family"),
        ("Hung out with my bestie and classmates after class.", "friends"),
        ("Took the metro and a train during my holiday trip.", "travel"),
        ("Watched the sunset in the park after the rain.", "nature"),
        ("Played guitar, tried cooking, and listened to music.", "hobbies"),
    ],
)
def test_detect_themes_covers_all_nine_categories(text, expected_theme):
    assert expected_theme in detect_themes(text)


def test_themes_dictionary_matches_documented_categories():
    assert set(THEMES.keys()) == {
        "studies",
        "work",
        "sleep",
        "health",
        "family",
        "friends",
        "travel",
        "nature",
        "hobbies",
    }


@pytest.mark.parametrize("raw", ["", "   \n ", "Went to a restaurant and bought groceries."])
def test_detect_themes_falls_back_to_other(raw):
    assert detect_themes(raw) == ["other"]


def test_word_boundaries_prevent_substring_false_positives():
    # "rest" must not match "restaurant"; "home" must not match "homework"
    assert detect_themes("Ate lunch at a restaurant.") == ["other"]
    assert detect_themes("Finished my homework early.") == ["studies"]


def test_detect_themes_for_prompts_handles_empty_mixed_and_deduplication():
    assert detect_themes_for_prompts(["", "   "]) == []
    assert detect_themes_for_prompts(["Ordinary quiet evening."]) == ["other"]
    assert detect_themes_for_prompts(
        [
            "Walked to the park in the rain.",
            "Nothing upset me today.",
            "Watched the sunset in the park.",
        ]
    ) == ["health", "nature"]
