# Submission form answers

One section per field on the form, ready to paste.

## GitHub repo link

https://github.com/nikhil-kthota/vouch

## Demo video link

[upload docs/vouch-demo.mp4 to YouTube (unlisted) or Google Drive and paste the link]

Fallback: https://github.com/nikhil-kthota/vouch/blob/main/docs/vouch-demo.mp4 (2 min 21 s, no audio, captioned)

## Anything else

https://vouch412.vercel.app

## Summary: the key points of your README

**Problem:** A council's accounts team retypes hundreds of supplier invoices a week. Retyping causes errors, and nobody can remember every invoice already paid, so a re-sent copy was paid twice. The team needs the typing done for them, plus a clear, trustworthy answer on whether each invoice is safe to pay.

**What I built:** Vouch, a web app. Google Gemini reads a PDF or scan into structured data (vendor, number, dates, lines, tax, totals), with the source text and a confidence for every field. The AI only reads: 27 rules in plain code then re-add every line, check VAT, US sales tax or Indian GST (including tax-ID checksums), and compare against earlier invoices to catch duplicates (even with "NS-1042" vs "NS/1042" or "Ltd" vs "Limited") and changed bank details. Each invoice gets Ready, Needs review or Do not pay, with the reason beside the field. Clerks can correct any value (every check re-runs), then approve, reject or escalate; overriding Do not pay needs a written reason, and all of it goes into an audit trail. Invoice files are never stored on the server.

**How I checked it:** 30 unit tests on the rules, plus 11 deliberately messy test invoices with known answers (skewed scan with a transposed subtotal, handwritten total, faded fax, re-sent duplicate, bank change, credit note, Indian GST errors), scored live against Gemini. The first run got 10 of 11 verdicts right and found three bugs, which I fixed (11 of 11 on re-scoring). The AI's own misreads are logged in VERIFICATION_LOG.md.

**Next:** a paid AI tier with no training on council data and a DPIA; checking against the council's supplier master file; council login with a second approver; reading from the accounts inbox and matching purchase orders; testing on a few hundred real anonymised invoices.

## Assumptions you made

- UK, US and India invoices, region chosen per invoice; one invoice per file; mostly English.
- The tool advises and a named person decides; nothing is paid automatically. Overriding "Do not pay" needs a written reason.
- Invoice files can't be stored (bank and personal data), so only extracted fields, a file fingerprint and the audit trail are kept.
- No supplier master file, so duplicates and bank changes are checked against invoices Vouch has already seen.
- Dates like 03/04/2026 are never guessed silently: they're read by region and flagged when ambiguous.
- Approval limits (£10k / $10k / ₹5L), the duplicate window and the confidence threshold are starting points, editable in Settings.
- Small trusted team, so no login for the prototype; reviewers enter their name. A free-tier AI key is fine for a prototype but not for real council documents.

Full reasoning: QUESTIONS_AND_ASSUMPTIONS.md.

## How you used AI tools

Claude Code as a pair programmer: I set the scope and made the product and design decisions (including "the AI only reads, rules decide"), and it wrote most of the code, the test-invoice generator and the evaluation script. I checked its output with 30 unit tests, by scoring the whole pipeline against 11 invoices with known answers (which found three real bugs), and by reviewing every screen in the browser. Inside the product, Gemini reads the documents under strict instructions (copy exactly, give the source text and confidence, never calculate); its output is schema-validated and re-checked by code.

## Roughly how long did you spend?

[fill in, e.g. 12 hours]
