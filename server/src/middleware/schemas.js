// strictObject rejects unknown fields, so a client cannot slip in userId, rawScore, etc.
const { z } = require('zod');
const { isValidDate, isValidTimezone } = require('../utils/dates');
const { MAX_JOURNAL_CHARS } = require('../config/constants');

const date = z
  .string()
  .refine(isValidDate, 'Use a real date in YYYY-MM-DD format.')
  .refine((v) => v >= '2000-01-01', 'Date is too far in the past.');
const timezone = z.string().max(64).refine(isValidTimezone, 'Use a valid time zone, such as Asia/Kolkata.');
// NUL and other control characters are rejected. New lines and tabs are allowed.
const noControl = (v) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v);
const text = () => z.string().trim().refine(noControl, 'Contains characters that are not allowed.');
const displayName = text().pipe(z.string().min(1).max(80));
const requiredText = text().pipe(z.string().min(1, 'This answer is required.').max(MAX_JOURNAL_CHARS));
const optionalText = text().pipe(z.string().max(MAX_JOURNAL_CHARS));
const MAX_RANGE_DAYS = 366;
const shortRange = (v) => (Date.parse(v.to) - Date.parse(v.from)) / 86400000 < MAX_RANGE_DAYS;
const rangeOrder = (v) => !v.from || !v.to || v.from <= v.to;

module.exports = {
  createProfile: z.strictObject({
    displayName: displayName.optional(),
    timezone: timezone.default('Asia/Kolkata'),
    isAdultConfirmed: z.boolean(),
    analysisConsent: z.boolean(),
  }),
  updateProfile: z
    .strictObject({
      displayName: displayName.optional(),
      timezone: timezone.optional(),
      isAdultConfirmed: z.boolean().optional(),
      analysisConsent: z.boolean().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, 'Send at least one field to change.'),
  createJournal: z.strictObject({
    localDate: date.optional(),
    dayText: requiredText,
    upsetText: optionalText.default(''),
    excitingText: optionalText.default(''),
  }),
  // PUT replaces all three answers. The journal keeps its original date.
  updateJournal: z.strictObject({
    dayText: requiredText,
    upsetText: optionalText.default(''),
    excitingText: optionalText.default(''),
  }),
  listJournals: z
    .strictObject({
      date: date.optional(),
      from: date.optional(),
      to: date.optional(),
      page: z.coerce.number().int().min(1).max(10000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    })
    .refine((v) => !(v.date && (v.from || v.to)), 'Use either date, or from and to.')
    .refine(rangeOrder, 'from must be on or before to.'),
  // For routes that accept no query string or no body.
  empty: z.strictObject({}),
  idParam: z.strictObject({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id.') }),
  createQuiz: z.strictObject({
    answers: z.array(z.number().int().min(0).max(5)).length(5, 'Answer all five questions.'),
  }),
  listQuizzes: z.strictObject({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
  insights: z
    .strictObject({ from: date, to: date })
    .refine(rangeOrder, 'from must be on or before to.')
    .refine(shortRange, 'Choose a range of 366 days or fewer.'),
  calendar: z.strictObject({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM.'),
  }),
};
