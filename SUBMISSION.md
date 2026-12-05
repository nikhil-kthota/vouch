# Submission form answers

Ready to paste into the form. Fill in the bracketed items before submitting.

**GitHub repo:** https://github.com/nikhil-kthota/vouch
**Live link:** https://vouch412.vercel.app
**Demo video:** https://github.com/nikhil-kthota/vouch/blob/main/docs/vouch-demo.mp4 (2 min 21 s, no audio, captioned)

## Summary

Vouch is a web tool that reads a supplier invoice (PDF or scan) with Google Gemini and turns it into structured data: vendor, invoice number, dates, line items, tax and totals, each with the text it came from and a confidence score. The AI only reads. 27 rules in ordinary code then re-add every line, check tax against UK, US or Indian rules (including VAT, GSTIN and EIN checksums), and compare the invoice with every earlier one to catch duplicates, even when the number or vendor name is written differently, as well as changed bank details. Each invoice gets one of three verdicts, Ready, Needs review or Do not pay, with the reason shown beside the field. Clerks can correct any value (every check re-runs), then approve, reject or escalate. Overriding "Do not pay" needs a written reason, and everything goes into an audit trail. Files are never stored on the server.

## Assumptions

- UK, US and India, chosen per invoice; one invoice per file; mostly English.
- The tool advises and a named person decides; nothing is paid automatically.
- Invoice files can't be stored (personal and bank data), so only extracted fields, a file fingerprint and the audit trail are kept.
- No supplier master file is available, so duplicates and bank changes are checked against invoices Vouch has already seen.
- Approval limits (£10k / $10k / ₹5L), the duplicate window and the confidence threshold are starting points, editable in Settings.
- No login for the prototype; reviewers enter their name. A free-tier AI key is fine for a prototype but not for real council documents.

Full list with reasoning: QUESTIONS_AND_ASSUMPTIONS.md.

## How I used AI tools

I used Claude Code as a pair programmer. I set the scope and made the product and design decisions, including the core principle that the AI only reads and deterministic rules decide; Claude Code wrote most of the code to that spec, and I reviewed each step in the browser. I didn't take the AI-written code on trust: the rules have 30 unit tests, and the whole pipeline was scored against 11 test invoices with known answers, including messy scans, a handwritten change, a re-sent duplicate and Indian GST errors. That evaluation found three real bugs, which I fixed (details in VERIFICATION_LOG.md). Inside the product, Gemini reads documents under strict instructions (copy exactly, give the source text and a confidence, never calculate), and its output is schema-validated and re-checked by code.

## Time spent

[fill in]
