"""Sentence preprocessing for MindMirror journal prompts.

Splits each prompt answer into sentences while preserving punctuation and
negation tokens (e.g. "not", "n't", "never") for downstream emotion scoring.
"""

from __future__ import annotations

import re

# Common abbreviations whose trailing period should not trigger a sentence split.
_ABBREVIATIONS = (
    "Mr.",
    "Mrs.",
    "Ms.",
    "Dr.",
    "Prof.",
    "Sr.",
    "Jr.",
    "St.",
    "e.g.",
    "i.e.",
    "vs.",
    "etc.",
    "a.m.",
    "p.m.",
)

_ABBREV_PLACEHOLDER = "\u0001"
_DECIMAL_PLACEHOLDER = "\u0002"
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(\[])|(?<=[.!?])\s*\n+|\n+")


def _protect_tokens(text: str) -> tuple[str, dict[str, str]]:
    protected = text
    mapping: dict[str, str] = {}

    for idx, abbr in enumerate(_ABBREVIATIONS):
        token = f"{_ABBREV_PLACEHOLDER}ABBR{idx}{_ABBREV_PLACEHOLDER}"
        pattern = re.compile(re.escape(abbr), re.IGNORECASE)
        if pattern.search(protected):
            # Replace each exact match preserving original casing via function
            counter = 0

            def _repl(match: re.Match[str], base: str = token) -> str:
                nonlocal counter
                key = f"{base}_{counter}_"
                counter += 1
                mapping[key] = match.group(0)
                return key

            protected = pattern.sub(_repl, protected)

    decimal_counter = 0

    def _dec_repl(match: re.Match[str]) -> str:
        nonlocal decimal_counter
        key = f"{_DECIMAL_PLACEHOLDER}DEC{decimal_counter}{_DECIMAL_PLACEHOLDER}"
        decimal_counter += 1
        mapping[key] = match.group(0)
        return key

    protected = re.sub(r"\d+\.\d+", _dec_repl, protected)
    return protected, mapping


def _restore_tokens(text: str, mapping: dict[str, str]) -> str:
    restored = text
    for key, original in mapping.items():
        restored = restored.replace(key, original)
    return restored


def split_sentences(text: str) -> list[str]:
    """Split text into non-empty sentences, keeping punctuation and negation intact."""
    if not text or not text.strip():
        return []

    cleaned = re.sub(r"[ \t]+", " ", text.replace("\r\n", "\n").replace("\r", "\n")).strip()
    protected, mapping = _protect_tokens(cleaned)

    raw_parts = _SENTENCE_SPLIT_RE.split(protected)
    sentences: list[str] = []
    for part in raw_parts:
        restored = _restore_tokens(part, mapping).strip()
        if restored:
            sentences.append(restored)
    return sentences


def preprocess_prompts(
    day_text: str = "",
    upset_text: str = "",
    exciting_text: str = "",
) -> list[dict]:
    """Return ordered sentence records across day, upset, and exciting prompts."""
    prompts = (
        ("day", day_text or ""),
        ("upset", upset_text or ""),
        ("exciting", exciting_text or ""),
    )
    records: list[dict] = []
    for prompt_name, raw_text in prompts:
        for sentence_number, sentence in enumerate(split_sentences(raw_text), start=1):
            records.append(
                {
                    "prompt": prompt_name,
                    "sentenceNumber": sentence_number,
                    "text": sentence,
                }
            )
    return records
