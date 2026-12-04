"""Canonical GoEmotions (simplified) 28-label definitions and valence groupings."""

GOEMOTIONS_LABELS = [
    "admiration",
    "amusement",
    "anger",
    "annoyance",
    "approval",
    "caring",
    "confusion",
    "curiosity",
    "desire",
    "disappointment",
    "disapproval",
    "disgust",
    "embarrassment",
    "excitement",
    "fear",
    "gratitude",
    "grief",
    "joy",
    "love",
    "nervousness",
    "optimism",
    "pride",
    "realization",
    "relief",
    "remorse",
    "sadness",
    "surprise",
    "neutral",
]

POSITIVE_EMOTIONS = frozenset({
    "admiration",
    "amusement",
    "approval",
    "caring",
    "desire",
    "excitement",
    "gratitude",
    "joy",
    "happiness",  # alias preserved for backward compatibility
    "love",
    "optimism",
    "pride",
    "relief",
})

NEGATIVE_EMOTIONS = frozenset({
    "anger",
    "annoyance",
    "disappointment",
    "disapproval",
    "disgust",
    "embarrassment",
    "fear",
    "grief",
    "nervousness",
    "remorse",
    "sadness",
})

UNCLEAR_EMOTIONS = frozenset({
    "confusion",
    "curiosity",
    "realization",
    "surprise",
})

NEUTRAL_EMOTIONS = frozenset({"neutral"})

TENSION_EMOTIONS = ("nervousness", "fear", "annoyance", "anger")
