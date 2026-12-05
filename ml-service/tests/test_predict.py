"""Unit tests for 28-label GoEmotions scoring, thresholds, and legacy predict_emotion."""

from __future__ import annotations

from app.labels import (
    GOEMOTIONS_LABELS,
    NEGATIVE_EMOTIONS,
    NEUTRAL_EMOTIONS,
    POSITIVE_EMOTIONS,
    TENSION_EMOTIONS,
    UNCLEAR_EMOTIONS,
)
from app.predict import (
    get_model_version,
    get_thresholds,
    predict_batch_scores,
    predict_emotion,
    predict_sentence_scores,
)


def test_28_goemotions_labels_and_valence_groups_complete():
    assert len(GOEMOTIONS_LABELS) == 28
    assert len(set(GOEMOTIONS_LABELS)) == 28

    pos_canonical = POSITIVE_EMOTIONS - {"happiness"}
    combined = pos_canonical | NEGATIVE_EMOTIONS | UNCLEAR_EMOTIONS | NEUTRAL_EMOTIONS
    assert combined == set(GOEMOTIONS_LABELS)
    assert len(pos_canonical) + len(NEGATIVE_EMOTIONS) + len(UNCLEAR_EMOTIONS) + len(NEUTRAL_EMOTIONS) == 28
    assert set(TENSION_EMOTIONS).issubset(NEGATIVE_EMOTIONS)


def test_thresholds_and_model_version_loaded():
    version = get_model_version()
    assert isinstance(version, str) and len(version) > 0

    thresholds = get_thresholds()
    assert list(thresholds.keys()) == GOEMOTIONS_LABELS
    assert len(thresholds) == 28
    assert all(isinstance(v, float) and 0.0 < v < 1.0 for v in thresholds.values())


def test_predict_sentence_and_batch_scores_return_all_28_labels():
    assert predict_batch_scores([]) == []

    texts = [
        "I am so grateful for my friends helping me today!",
        "I feel nervous and afraid about tomorrow's presentation.",
    ]
    batch = predict_batch_scores(texts)
    assert len(batch) == 2

    for text, row in zip(texts, batch):
        assert list(row.keys()) == GOEMOTIONS_LABELS
        assert len(row) == 28
        assert all(isinstance(score, float) and 0.0 <= score <= 1.0 for score in row.values())
        assert row == predict_sentence_scores(text)


def test_emotion_predictions_distinguish_clear_sentiments_and_negation():
    grateful = predict_sentence_scores("Thank you so much, I really appreciate your help!")
    assert grateful["gratitude"] > grateful["sadness"]
    assert grateful["gratitude"] > grateful["anger"]

    anxious = predict_sentence_scores("I am terrified and really scared about what will happen.")
    assert anxious["fear"] > anxious["joy"]

    positive = predict_sentence_scores("I am happy today.")
    negated = predict_sentence_scores("I am not happy today.")
    assert negated["joy"] < positive["joy"]


def test_legacy_predict_emotion_preserved():
    label = predict_emotion("I felt very happy after completing my project.")
    assert isinstance(label, str) and len(label) > 0
