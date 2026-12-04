import pandas as pd

# =====================================================
# 1. EMOTION DATASET
# =====================================================

print("\n========== EMOTION DATASET ==========")

df = pd.read_csv("data/mindmirror_journal_sentence_labels.csv")

print("Shape:", df.shape)

print("\nColumns:")
print(df.columns.tolist())

print("\nFirst 5 rows:")
print(df.head())

print("\nMissing values:")
print(df.isnull().sum())

print("\nEmotion distribution:")
print(df["emotion_labels"].value_counts())

print("\nReview status:")
print(df["review_status"].value_counts())

print("\nDuplicate texts:")
print(df["text"].duplicated().sum())


# =====================================================
# 2. JOURNAL DATASET
# =====================================================

print("\n========== JOURNAL DATASET ==========")

journals = pd.read_csv("data/mindmirror_journals_5000.csv")

print("Shape:", journals.shape)

print("\nColumns:")
print(journals.columns.tolist())

print("\nFirst 5 rows:")
print(journals.head())

print("\nMissing values:")
print(journals.isnull().sum())

print("\nThemes:")
print(journals["day_themes"].value_counts())

print("\nEmotions present:")
print(journals["emotions_present"].value_counts())

print("\nPersonas:")
print(journals["persona"].value_counts())

print("\nWord count statistics:")
print(journals["word_count"].describe())


# =====================================================
# 3. WHO-5 QUESTIONS
# =====================================================

print("\n========== WHO-5 QUESTIONS ==========")

who5_questions = pd.read_csv("data/who5_questions.csv")

print("Shape:", who5_questions.shape)

print("\nColumns:")
print(who5_questions.columns.tolist())

print("\nQuestions:")
print(who5_questions)


# =====================================================
# 4. WHO-5 RESPONSES
# =====================================================

print("\n========== WHO-5 RESPONSES ==========")

who5 = pd.read_csv("data/who5_synthetic_responses_5000.csv")

print("Shape:", who5.shape)

print("\nColumns:")
print(who5.columns.tolist())

print("\nFirst 5 rows:")
print(who5.head())

print("\nMissing values:")
print(who5.isnull().sum())

print("\nPercentage score statistics:")
print(who5["percentage_score"].describe())

print("\nBelow 50 distribution:")
print(who5["below_50"].value_counts())


print("\n========== ANALYSIS COMPLETE ==========")