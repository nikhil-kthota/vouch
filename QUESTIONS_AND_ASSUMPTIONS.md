# Questions & Assumptions

The brief came without anyone from the accounts team to talk to. This note lists the questions I would have asked them, the answer I worked with, and what the tool does if that answer turns out to be wrong. The region question was settled with the brief's owner; for the others I made an assumption and built so it can be changed.

## Questions asked, and the answers I used

### 1. Which countries' invoices does the team handle?
**Answer:** UK, US and India, chosen per invoice.
**Effect:** Three rule sets in `lib/regions.js`:
- **UK:** VAT at 0, 5 or 20%; VAT number checked with the mod-97 checksum; dates read day-first.
- **US:** sales tax up to 11.5% (no single national rate); EIN checked against IRS-assigned prefixes; dates read month-first.
- **India:** GST slabs (and their halves for CGST/SGST); GSTIN checked with its base-36 checksum; CGST must equal SGST; IGST never alongside them; IGST vs CGST+SGST checked against the two GSTIN state codes.

### 2. How exactly did the invoice get paid twice?
**Answer used:** Not known, so I assumed the two common ways: the same file processed twice, and a re-sent copy or reminder where the number or vendor name is written differently.
**Effect:** Four duplicate checks, from strict to loose:
- same file (SHA-256 fingerprint) → **Do not pay**
- same vendor and invoice number after normalising ("Northgate Stationery Ltd" = "NORTHGATE STATIONERY LIMITED", "NS-1042" = "NS/1042" = "INV NS1042") → **Do not pay**
- same vendor and amount, number one character different (a retyping slip) → **Do not pay**
- same vendor and amount within 45 days, different number → **Needs review**

### 3. Is the tool allowed to approve or pay anything itself?
**Answer used:** No. Payment decisions stay with a named person.
**Effect:** Verdicts are advice. "Ready" still needs a click; "Do not pay" can only be overridden with a written reason of at least 10 characters. Every decision is recorded with the reviewer's name and time. Nothing is sent to a payment system.

### 4. Can we store the invoice files?
**Answer used:** Assume not. Invoices contain bank details and sometimes personal data.
**Effect:** The server keeps only the extracted fields, a fingerprint of the file and the audit trail. The document preview is kept in the reviewer's own browser (IndexedDB). On another device the fields and checks are there, but the preview says it isn't available.

### 5. Is there a list of approved suppliers and their bank details?
**Answer used:** Assume not available to this tool.
**Effect:** Vouch builds its own history from the invoices it has seen. "Bank details changed" means the account differs from every earlier invoice by the same vendor in Vouch. A first invoice from a new vendor has nothing to compare against. This is the biggest gap if a vendor master file exists (see "Still to ask").

### 6. What are the approval limits?
**Answer used:** £10,000 / $10,000 / ₹5,00,000 for a single approver, editable in Settings.
**Effect:** Invoices above the limit are marked **Needs review**: "Above the single-approver limit. Needs a second sign-off before payment." The second sign-off itself is not enforced, because there are no user accounts.

### 7. Where does approved data go next?
**Answer used:** An existing finance system I can't see.
**Effect:** The Invoices register exports CSV (vendor, number, date, total, currency, verdict, decision, who decided, note). Values from documents are guarded against spreadsheet formula injection.

### 8. How will people sign in?
**Answer used:** Small trusted team for the prototype; no login.
**Effect:** Each reviewer types their name once (kept on that device) and it goes on every edit and decision. A real deployment needs council SSO and roles.

### 9. Are credit notes, statements and quotes processed here too?
**Answer used:** No; this is for invoices to be paid.
**Effect:** The reader classifies the document type. Anything that isn't an invoice is **Do not pay**, with the reason "This looks like a credit note" (or a statement, quote, receipt, purchase order). A zero or negative total is also blocked.

### 10. What should happen when the document itself is suspicious: PAID stamps, COPY marks, handwriting?
**Answer used:** PAID stamps and handwritten changes stop payment; COPY / REMINDER marks and poor scans ask for a look.
**Effect:** The reader reports these as flags. A handwritten change to an invoice is a classic way to inflate an amount, so it blocks until the supplier confirms in writing.

## Assumptions

| Assumption | Why | If wrong |
|---|---|---|
| One invoice per file | Simplest reliable unit; each gets its own checks | The reader flags "more than one invoice in this file" and payment is blocked |
| PDF, JPG, PNG or WebP, up to about 3 MB | Vercel's request limit is 4.5 MB | Larger photos are compressed in the browser; oversized PDFs get a clear error asking to split or compress |
| Mostly English | The team's documents | Others are read and flagged "Not in English" |
| The amount to pay is the printed total, or the balance due if part-paid | Standard practice | Part-paid invoices are flagged: only the balance should be paid, not the full total |
| The clerk knows which region an invoice belongs to | Tax rules and date order differ | Region can be changed on the review page; every check re-runs and ambiguous dates are re-read |
| A date like 03/04/2026 must never be guessed silently | One of the classic retyping errors | The reader returns the raw printed text; code parses it by region and flags both readings when day and month are both ≤ 12 |
| The AI will sometimes be wrong | Vision models misread blurred or handwritten figures | It never decides. Every figure is re-added by code; low-confidence key fields are flagged; the clerk can correct any field |
| A free-tier AI key is fine for a prototype | Cost and speed | Not fine for real documents: free-tier terms allow the provider to use inputs to improve its products. Production needs a paid / enterprise tier and a DPIA |
| History needs a hosted database on the free hosting | Vercel functions have no shared disk | The live app uses Turso (free tier), so history and duplicate detection persist; without it the app shows a banner warning that history is temporary |
| Default thresholds are reasonable starting points | No team data to tune them | Confidence (0.8), duplicate window (45 days), stale age (365 days) and approval limits are all editable in Settings |

## Questions still to ask

These would change what gets built next:

1. **Supplier master data.** Is there an approved supplier list with bank details and VAT numbers? Checking against it would catch payment-diversion fraud on the first invoice, not only after a change.
2. **Purchase orders.** Does the council require PO or goods-received matching (three-way match)? If so, the tool should check the invoice against the PO lines.
3. **Real approval rules.** What are the actual limits and who can approve what? Is two-person approval mandatory above a threshold?
4. **Data protection.** Is sending invoices to an external AI provider allowed, under which contract and hosting region? Has a DPIA been done?
5. **Retention and audit.** How long must the extracted data and audit trail be kept? Does internal audit need a particular export format?
6. **Volume and intake.** How do invoices arrive (shared inbox, post, supplier portal)? Reading straight from the inbox would remove the upload step.
7. **What counts as a duplicate for them?** Are there legitimate repeats (monthly fixed fees with the same amount) that should not be flagged?
8. **Foreign-currency invoices.** Are they allowed, and who sets the exchange rate?
9. **Accessibility.** Any specific requirements (screen readers, keyboard-only use) for the staff who will use it?
10. **Existing tools.** Does the finance system already have OCR or duplicate checks that this should feed rather than replace?
