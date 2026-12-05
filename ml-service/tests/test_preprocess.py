"""Unit tests for sentence preprocessing and prompt splitting."""

from __future__ import annotations

import pytest

from app.preprocess import preprocess_prompts, split_sentences


@pytest.mark.parametrize("raw", ["", "   ", "\n\t\r\n", None])
def test_split_sentences_empty_or_whitespace_returns_empty(raw):
    assert split_sentences(raw) == []


def test_split_sentences_handles_punctuation_and_newlines():
    text = "Morning walk was calm. Did I finish early? Yes!\nNext line without period"
    assert split_sentences(text) == [
        "Morning walk was calm.",
        "Did I finish early?",
        "Yes!",
        "Next line without period",
    ]


def test_split_sentences_preserves_abbreviations_and_decimals():
    text = (
        "Dr. Patel and Ms. Rao met at 9.30 a.m. to discuss e.g. sleep vs. work. "
        "I scored 98.6% on the quiz!"
    )
    assert split_sentences(text) == [
        "Dr. Patel and Ms. Rao met at 9.30 a.m. to discuss e.g. sleep vs. work.",
        "I scored 98.6% on the quiz!",
    ]


def test_split_sentences_preserves_negation_and_punctuation():
    text = "I was not happy today! I don't feel ready yet."
    parts = split_sentences(text)
    assert parts == [
        "I was not happy today!",
        "I don't feel ready yet.",
    ]
    assert "not" in parts[0]
    assert "don't" in parts[1]


def test_preprocess_prompts_numbers_sentences_per_prompt_and_skips_empty():
    records = preprocess_prompts(
        day_text="First sentence. Second sentence!",
        upset_text="   \n  ",
        exciting_text="Great evening.\nMet friends.",
    )
    assert records == [
        {"prompt": "day", "sentenceNumber": 1, "text": "First sentence."},
        {"prompt": "day", "sentenceNumber": 2, "text": "Second sentence!"},
        {"prompt": "exciting", "sentenceNumber": 1, "text": "Great evening."},
        {"prompt": "exciting", "sentenceNumber": 2, "text": "Met friends."},
    ]


def test_preprocess_prompts_all_empty_returns_empty():
    assert preprocess_prompts("", "   ", "\n") == []
