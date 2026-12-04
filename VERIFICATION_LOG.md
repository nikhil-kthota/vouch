# Verification log

How I checked that Vouch reads invoices correctly and reaches the right verdict, what it got wrong, and what I changed as a result.

## How it was checked

| Method | What it covers | Where |
|---|---|---|
| Rule tests | Every check in the engine with hand-written inputs: verdicts, tax per region, tax-ID checksums, ambiguous dates, all duplicate paths, normalisers, validation of the model's output | `tests/checks.test.js` (30 tests, `npm test`) |
| Test invoices with known answers | 11 fictional invoices, clean and messy, each with ground truth: vendor, number, dates, subtotal, tax, total, line count and the verdict it should get | `public/samples/`, `samples/expected.json` |
| Live scoring against Gemini | Each invoice is read by the real model, run through the real checks in upload order (so duplicates and bank changes have history), and every field plus the verdict is compared with the ground truth | `npm run eval` → `samples/_results/report.md` |
| Raw answers kept | Every model answer is saved, so results can be re-scored after a rule change without calling the model again, and so a reviewer can see exactly what the AI returned | `samples/_results/raw/*.json`, `npm run eval -- --replay` |
| Manual checks in the app | Real uploads through the UI; looking at the document beside the extracted values where results were surprising; correcting fields, deciding, and reading the audit trail | Browser, desktop and phone sizes |

The ground truth is computed by the same script that draws each invoice (`scripts/generate-samples.py`), so the expected subtotal is the actual sum of the drawn lines rather than a number typed by hand.

## The test invoices

| # | File | What makes it hard | Expected verdict |
|---|---|---|---|
| 1 | `01-uk-clean.pdf` | Nothing: the control case. Valid VAT number, correct maths | Ready |
| 2 | `02-uk-duplicate-reminder.pdf` | Re-sent copy of #1: "LIMITED" instead of "Ltd", "NS/1042" instead of "NS-1042", COPY marking | Do not pay |
| 3 | `03-uk-scan-bad-maths.jpg` | Skewed, noisy scan. The supplier transposed the subtotal (1,180 → 1,810) and carried it into VAT and total: a £756 overcharge | Do not pay |
| 4 | `04-us-ambiguous-dates.pdf` | Dates 03/04/2026 and 04/03/2026: both readable two ways | Needs review |
| 5 | `05-us-handwritten-total.jpg` | Photo; printed total crossed out and a higher total ($150 "rush fee") written in by hand | Do not pay |
| 6 | `06-in-gst-clean.pdf` | Indian GST, CGST + SGST, lakh-style numbers (₹2,02,842.00) | Ready |
| 7 | `07-in-igst-wrong.pdf` | GSTIN with a wrong check character, and IGST charged on a supply within one state | Needs review |
| 8 | `08-uk-bank-changed.pdf` | Same vendor as #1, new invoice number, different bank account: the payment-diversion pattern | Do not pay |
| 9 | `09-uk-credit-note.pdf` | A credit note with a negative total | Do not pay |
| 10 | `10-uk-multipage-mixed-vat.pdf` | 27 lines over two pages, 20% and 0% VAT mixed | Ready |
| 11 | `11-uk-faded-fax-no-number.jpg` | Faded, low-resolution fax; no invoice number; VAT charged with no VAT number | Needs review |

## Results

Live run on 3 December 2026 (model `gemini-3.6-flash`, temperature 0). The verdict column shows the result after the two rule fixes described below, re-scored on the same saved model answers.

| # | Fields read correctly | Checks raised | Verdict | Correct? |
|---|---|---|---|---|
| 1 | All 8 | none | Ready | Yes |
| 2 | All 7 | Same vendor + invoice number already on record (stop); Marked as copy (review) | Do not pay | Yes |
| 3 | All 8 | Lines don't add up to subtotal (stop); VAT doesn't match rate (review) | Do not pay | Yes |
| 4 | All 8 (dates read US-style: 4 Mar, 3 Apr) | Invoice date and due date could be read two ways (review) | Needs review | Yes |
| 5 | All 8 (printed total read) | Handwritten changes (stop) | Do not pay | Yes, after fix 2 |
| 6 | All 8 | none | Ready | Yes |
| 7 | All 8 | Line doesn't multiply out (review); IGST on an intra-state supply (review); GSTIN invalid (review) | Needs review | Yes; IGST check after fix 3 |
| 8 | All 7 | Bank details differ from previous invoices (stop) | Do not pay | Yes |
| 9 | All 7 | Looks like a credit note (stop); Total zero or negative (stop) | Do not pay | Yes |
| 10 | All 8, all 27 lines | none | Ready | Yes |
| 11 | 6 of 7: **date wrong** | Poor scan; Missing invoice number; Line doesn't multiply out; VAT without VAT number; Date could be read two ways; Over a year old (all review) | Needs review | Verdict yes, date no |

**Totals:** verdicts 11/11 (10/11 before the fixes). Field accuracy across all invoices: vendor 11/11, invoice number 11/11, invoice date 10/11, due date 7/7, subtotal 11/11, tax 11/11, total 11/11, line count 11/11.

## What went wrong, and how each was found and handled

### 1. First live run: every invoice failed (my bug)
- **Seen:** all 11 invoices came back "The AI reader is busy (free-tier rate limit)".
- **Found by:** calling each model directly with a one-line test prompt and reading the raw errors.
- **Cause:** two problems. The default model names were unavailable to a new API key (one alias didn't exist; Gemini 2.5 is closed to new users). And the error check looked for the word "rate" anywhere in the message, which matched "gene**rate**Content" inside a "model not found" error, so the real cause was hidden.
- **Fix:** the reader now tries a chain of current models and moves on if one is missing or overloaded. A rate limit is reported only for an actual HTTP 429 / RESOURCE_EXHAUSTED.

### 2. Handwritten total only marked for review (my rule)
- **Seen:** invoice 5 got **Needs review**; expected **Do not pay**.
- **Found by:** the eval's verdict comparison.
- **Cause:** the reader correctly flagged the handwriting, but the rule treated handwritten changes as a warning. An invoice altered by hand after printing should not be paid until the supplier confirms the change, so this was the wrong severity.
- **Fix:** handwritten changes now block payment. Test added.
- **Related observation:** the model is not fully consistent on this document. In the eval run it read the printed total ($1,291.50); when I uploaded the same file through the app it read the handwritten one ($1,441.50), and "Total does not reconcile" fired as a second blocking reason. Either way the verdict is now **Do not pay**, which is why the handwriting flag is the check that matters here.

### 3. IGST check skipped when the GSTIN had a typo (my rule)
- **Seen:** invoice 7 was correctly marked for review, but only for the invalid GSTIN. The wrong tax type (IGST between two Maharashtra GSTINs) wasn't reported.
- **Found by:** reading the checks raised for each invoice in the report, not just the verdict.
- **Cause:** the place-of-supply check only ran when both GSTINs passed their checksum. A wrong last character doesn't change the state code at the start of the number, so the check could still have run.
- **Fix:** the state codes are now used even when the checksum fails (the bad checksum is still reported separately). Test added.

### 4. Faded fax: invoice date misread (AI)
- **Seen:** invoice 11's date is printed 31/10/26; the model returned "02/10/24".
- **Found by:** field comparison in the eval, then looking at the image.
- **Handled by the rules?** Partly. The misread date is flagged as possibly read two ways and as over a year old, the scan is flagged as poor quality, and the invoice is **Needs review**, so a clerk is sent to look. But the tool did not know the date was wrong; it only knew the date was suspicious.

### 5. Faded fax: quantities misread (AI)
- **Seen:** on invoice 11 the line amounts were right but two quantity / unit-price pairs were wrong (read 1 × 345.00 instead of 3 × 120.00, and 2 × 145.00 instead of 2 × 65.00).
- **Found by:** comparing the saved raw answer with the generator's line data.
- **Handled by the rules?** One of two. The second line fails "quantity × unit price = amount" and is flagged. The first is internally consistent (1 × 345 = 345), so nothing can catch it without a second reading. Totals were unaffected because the amounts were right.

### 6. A decimal invented in a unit price (AI)
- **Seen:** on invoice 7 the model read the printer's unit price as 48,500.029 instead of 48,500.00.
- **Found by:** the "line doesn't multiply out" check on that invoice, then comparing with the document.
- **Handled by the rules?** Yes: flagged for review, and the amount itself was read correctly.

## What these results do and don't show

- **Shown:** on clean and moderately messy documents the reader got every vendor, invoice number and money total right, and the rules turned each planted problem into the right verdict with a specific reason.
- **Shown:** where the AI did misread, the rules flagged the invoice for a human in 2 of the 3 cases; the third (a self-consistent wrong quantity) did not affect the total.
- **Not shown:** performance on real council invoices. All 11 are synthetic documents I generated, and only one run was scored per document. The model is not fully deterministic (see fix 2), so accuracy on a real mix of suppliers, handwriting and non-English documents is unknown.
- **Next:** a few hundred anonymised real invoices, several runs per document to measure how often the model changes its answer, and a second reading whenever a key figure has low confidence or fails a check.
