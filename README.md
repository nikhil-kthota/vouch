# The Invoice That Almost Got Paid: Nikhil Karthikeya Thota

**Vouch** reads a supplier invoice with AI, re-checks everything it read with plain rules, and tells a clerk in one word whether it is safe to pay: **Ready**, **Needs review** or **Do not pay**, with the reasons beside the fields.

- Live app: https://vouch412.vercel.app
- Demo video: [docs/vouch-demo.mp4](docs/vouch-demo.mp4) (2 min 21 s, no audio, captioned)
- Supporting docs: [Questions & Assumptions](QUESTIONS_AND_ASSUMPTIONS.md) · [Verification log](VERIFICATION_LOG.md) · [Submission form answers](SUBMISSION.md)

---

## Problem in my words

A council's accounts team receives hundreds of invoices a week as PDFs and scans. Staff retype each one into the payment system. Retyping causes errors (a transposed digit, a missed line), and nobody can remember every invoice they have already paid, so a re-sent copy of an invoice was paid twice.

The team does not need a robot that pays invoices. It needs something that does the typing, then helps a person decide quickly and safely:

1. **Read** the invoice into structured data (vendor, number, dates, line items, tax, totals), however messy the document.
2. **Show what can be trusted.** Every value is shown with where it came from and how sure the reader was, and every figure is checked again by rules that do not depend on the AI.
3. **Catch the expensive mistakes** before payment: duplicates (even when the number is formatted differently), totals that don't add up, wrong tax, changed bank details, credit notes, altered documents.
4. **Leave a record.** Who corrected what, who approved, and why any warning was overridden.

The key design decision: **the AI only reads; it never decides.** A language model will sometimes misread a blurred 8 as a 3. So the verdict comes from deterministic code (`lib/checks.js`) that re-adds every line and compares against history. The AI's output is treated as a claim to be checked, not a fact.

## Questions asked / answers, and questions still to ask

There was no one from the accounts team to ask, so I wrote down the questions I would have asked, the answer I assumed, and how the tool copes if the assumption is wrong. The full list is in [QUESTIONS_AND_ASSUMPTIONS.md](QUESTIONS_AND_ASSUMPTIONS.md). The ones that shaped the build most:

| Question | Answer used | Effect on the build |
|---|---|---|
| Which countries' tax rules apply? | UK, US and India, chosen per invoice | Three rule sets: VAT, sales tax, GST (incl. CGST/SGST/IGST), each with its own tax-ID checksum and date order |
| How did the double payment happen? | Unknown, so assume both "same file twice" and "re-sent copy with the number formatted differently" | File fingerprint **and** normalised vendor + number matching ("NS-1042" = "NS/1042", "Ltd" = "Limited"), plus a one-character-off check |
| Can the tool pay or approve on its own? | No. A named person decides | Verdicts are advice. Overriding "Do not pay" needs a written reason, stored in the audit trail |
| Can we keep the documents? | Assume not (personal and bank data) | Only extracted fields and a SHA-256 fingerprint are stored. Previews stay in the clerk's own browser |
| Where does approved data go? | Unknown payment system | CSV export of the register (with spreadsheet formula-injection guarded) |

**Still to ask** (would change the build): Is there a vendor master file with approved bank details? Is PO / goods-received matching required? What are the real approval limits and two-person rules? What is the retention policy? Is sending invoices to an external AI service allowed under the council's data-protection rules (and on which terms)? Who should be able to log in?

## Assumptions

Summarised here; reasoning for each is in [QUESTIONS_AND_ASSUMPTIONS.md](QUESTIONS_AND_ASSUMPTIONS.md).

- One invoice per file; PDF, JPG, PNG or WebP up to about 3 MB (large photos are compressed in the browser first).
- Invoices are mostly in English. Others are read but flagged.
- The amount to pay is the printed total (or balance due if part-paid).
- The region is chosen by the clerk per invoice and decides tax rules and how "03/04" is read. Dates that could be read either way are flagged, never guessed silently.
- The council's own data (earlier invoices) is the only history available. There is no vendor master file, so "bank details changed" means "different from every earlier invoice from this vendor in Vouch".
- Approval limits default to £10,000 / $10,000 / ₹5,00,000 and are flagged, not enforced. All thresholds are editable in Settings.
- A small trusted team uses it. Reviewers type their name (kept on the device); there is no login. Production would need council SSO.
- Gemini's free tier is acceptable for a prototype. It is **not** acceptable for real council documents (see "What I'd do next").

## What I built / how to run

### The product

| Page | What it does |
|---|---|
| Home (`/`) | Explains the tool: the problem, how it works, the 27 checks, the three verdicts, the regional rules, and what is and isn't stored |
| Overview (`/app`) | What is waiting, what was blocked, duplicates and fraud caught, a 7-day chart, recent decisions |
| Upload (`/app/upload`) | Pick the region, drop up to 10 files (or try one of 11 built-in test invoices), watch each one being read and checked |
| Invoices (`/app/invoices`) | The register: filter by verdict or decision, search, export CSV |
| Invoice review (`/app/invoices/:id`) | The document beside the extracted fields. Each check names the field and the figures. Click any value to correct it; every check re-runs. Approve, reject or escalate, with an audit trail |
| Vendors (`/app/vendors`) | Every supplier seen, with name variants grouped, totals and bank-detail history |
| Settings (`/app/settings`) | Confidence threshold, duplicate window, stale-invoice age, approval limits; storage and reader status |

### How it works

```
Browser                        Vercel functions (/api)                 Storage
───────                        ───────────────────────                 ───────
file → SHA-256, compress ──▶  /api/extract
preview kept in IndexedDB        ├─ Gemini reads the document          libSQL / Turso
                                 │   (JSON schema; each field has         invoices
                                 │    value, confidence, source text;     events (audit)
                                 │    told to copy, never calculate)      settings
                                 ├─ zod validates + normalises
                                 ├─ lib/checks.js: 27 rules + history ◀── earlier invoices
                                 └─ verdict + reasons ─────────────────▶ saved (no file)
review page ◀─────────────────  /api/invoices (GET, PATCH, POST decide, DELETE)
```

- **Front end:** React 18, Vite, Tailwind, Radix UI primitives, Framer Motion, pdf.js for the document viewer.
- **API:** Vercel serverless functions in `api/`; business logic in `lib/server/service.js`.
- **AI reader:** Google Gemini via `@google/genai` (`lib/server/gemini.js`). It tries `gemini-3.6-flash`, then `gemini-3.5-flash`, then `gemini-3.5-flash-lite`, so a retired or overloaded model falls through to the next. The API key stays on the server.
- **Rules:** `lib/checks.js`, `lib/regions.js` (VAT / GST / sales tax, VAT mod-97, GSTIN checksum, EIN prefix), `lib/normalize.js` (vendor and invoice-number normalising, date parsing with ambiguity detection).
- **Storage:** libSQL. Turso in the live deployment (free tier, connected through Vercel's Turso integration); a local SQLite file in development.

### Run it locally

Requires Node 20+ and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
npm install
cp .env.example .env        # then put your key in GEMINI_API_KEY
npm run dev                 # http://localhost:5173 (front end and /api together)
```

Other commands:

```bash
npm test                    # 30 rule tests (vitest)
npm run eval                # read all 11 test invoices with Gemini and score them against ground truth
npm run eval -- --replay    # re-score the saved model answers without calling Gemini
npm run build               # production build
```

Environment variables (see `.env.example`):

| Variable | Needed | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Reads the invoices |
| `GEMINI_MODEL` | No | Model to try first |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | For any deployment | Without them, each Vercel instance keeps its own temporary database, so the review page can miss an invoice just uploaded and duplicate detection resets (the app shows a banner saying so) |

The test invoices in `public/samples/` are fictional and were generated by `scripts/generate-samples.py` (Python with reportlab, Pillow and PyMuPDF); regenerating them is optional.

### Deploy

1. Push to GitHub and import the repo in Vercel (framework preset: Vite).
2. Add `GEMINI_API_KEY` in Project → Settings → Environment Variables, and add a database: `vercel integration add turso` creates one and sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for you.
3. Deploy. `vercel.json` routes `/api/*` to the functions and everything else to the app.

### Project layout

```
api/            Vercel functions: extract, invoices, vendors, settings, stats, health
lib/            Shared logic: checks, regions, normalize, extraction schema
lib/server/     Gemini client, database, service layer, HTTP helpers
src/            React app (pages/, components/, lib/, hooks/)
tests/          Rule tests
scripts/        Test-invoice generator and evaluation runner
samples/        Ground truth (expected.json) and evaluation results (_results/)
public/samples/ The 11 test invoices
```

## How I checked it works

Full detail, including every mistake found, is in [VERIFICATION_LOG.md](VERIFICATION_LOG.md).

1. **Rule tests:** 30 unit tests over the check engine (verdicts, tax per region, tax-ID checksums, ambiguous dates, every duplicate path, normalisers, model-output validation). All pass.
2. **11 test invoices with known answers**, deliberately messy: a skewed scan with a transposed subtotal, a faded fax with no invoice number, a handwritten change to the total, a 27-line two-page invoice with mixed VAT, ambiguous US dates, a re-sent duplicate formatted differently, changed bank details, a credit note, and Indian GST with a mistyped GSTIN and the wrong tax type. Ground truth is in `samples/expected.json`.
3. **Live run against Gemini** with `npm run eval`, scoring every field and the verdict. First live run: **10 of 11 verdicts correct**; every vendor, number, subtotal, tax, total and line count read correctly; one date misread. Two rule problems found and fixed; re-scoring the same model answers gives **11 of 11**.
4. **In the app:** uploaded test invoices through the real UI; corrected fields and watched verdicts change; approved, rejected and overrode with notes and checked the audit trail; checked the register, CSV export, vendor grouping, mobile layouts and the error shown when no API key is set.

What it got wrong, briefly: the AI misread a faded date (31/10/26 as 02/10/24) and two quantities on the fax, and invented a decimal in one unit price. The rules caught the date (flagged as ambiguous and over a year old) and the decimal (line doesn't multiply out), but one quantity misread on the fax passed unnoticed because its line still added up. On my side, a handwritten change was only marked for review instead of blocked, and an Indian place-of-supply check was skipped whenever the GSTIN had a typo. Both are fixed.

## How I used AI tools

- **Building it:** I used Claude Code (Anthropic's coding assistant) as a pair programmer. I wrote the brief and made the product decisions (scope, the three regions, the "AI reads, rules decide" principle, the verdict model, the visual design and every layout change) and Claude Code wrote most of the code to that spec. I reviewed the output in the browser at each step and asked for changes when something was wrong or didn't look right.
- **Checking it:** AI-written code was not taken on trust. The rules have unit tests; the whole pipeline was scored against invoices with known answers; I looked at the documents myself where results were surprising. The evaluation found real bugs (listed above) that looked fine on reading the code.
- **Test data:** the generator script that draws the 11 test invoices was AI-written. I checked the arithmetic and the intended errors in each one, and the ground-truth file is produced by the same script so the "right answer" is computed, not typed.
- **Inside the product:** Google Gemini reads the documents. It is instructed to copy text exactly, return the source text and a confidence for every field, and never calculate or correct. Everything it returns is validated with a schema and re-checked by code.

## What I'd do next

1. **Data protection first:** move to a paid or enterprise AI tier whose terms exclude training on council documents (or a UK/EU-hosted model), and complete a DPIA before any real invoice goes through.
2. **Vendor master data:** check bank details and VAT numbers against the council's approved supplier list instead of only Vouch's own history; confirm bank changes by phone, not by email.
3. **Login and roles:** council SSO, a second approver above the limit (currently only flagged), and segregation between the person who uploads and the person who approves.
4. **Connect to the real flow:** read from the accounts inbox, match against purchase orders and goods received, and push approved invoices to the finance system instead of a CSV.
5. **A bigger, real test set:** a few hundred anonymised real invoices, multiple runs per document to measure how often the model changes its answer, and accuracy reported per field and per document type.
6. **Read twice on disagreement:** when a key figure has low confidence or fails a check, read it again with a second model or prompt and show both readings.

## Demo link

- Live: https://vouch412.vercel.app
- Video walkthrough: [docs/vouch-demo.mp4](docs/vouch-demo.mp4) (2 min 21 s, no audio, captioned)
