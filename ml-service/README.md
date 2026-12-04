# MindMirror ML Service (FastAPI)

Private NLP/ML service for MindMirror sentence-level emotion scoring (28 GoEmotions labels), sentence preprocessing, theme tagging, and journal indicators.

## Preserved & New Models
- **Preserved baseline (`app/emotion_model.pkl`, `app/tfidf_vectorizer.pkl`)**: Shreya D's trained LogisticRegression baseline on `data/mindmirror_journal_sentence_labels.csv`, kept intact and accessible via `app.predict.predict_emotion()`.
- **28-label GoEmotions OvR model (`app/goemotions_ovr_model.joblib`, `app/goemotions_vectorizer.joblib`, `app/goemotions_thresholds.json`)**: Multi-label TF-IDF + One-vs-Rest Logistic Regression trained on official simplified GoEmotions (`train.tsv` 43,410 rows, thresholds tuned on `dev.tsv` 5,426 rows, evaluated on `test.tsv` 5,427 rows: Macro-F1 = 0.4459, Micro-F1 = 0.5464).

## Setup & Run
```bash
pip install -r requirements.txt
# Set ML_SERVICE_KEY (must be non-empty; service refuses to start if unset)
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## Training & Evaluation
```bash
python training/train.py
python training/evaluate.py
```

## Tests
```bash
python -m pytest -v
```
