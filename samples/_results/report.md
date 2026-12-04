# Sample run, 2026-12-03 18:36 UTC

Mode: replay of cached model answers · Verdicts correct: **11/11**

| # | Sample | Region | Expected | Got | Vendor | No. | Date | Due | Subtotal | Tax | Total | Lines |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Clean UK invoice | UK | ready | ready | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 2 | Re-sent duplicate | UK | blocked | blocked | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ | ✓ |
| 3 | Skewed scan, totals wrong | UK | blocked | blocked | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 4 | US invoice, ambiguous dates | US | review | review | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 5 | Handwritten total change | US | blocked | blocked | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 6 | India GST, intra-state | IN | ready | ready | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 7 | India GST errors | IN | review | review | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 8 | Changed bank details | UK | blocked | blocked | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ | ✓ |
| 9 | Credit note | UK | blocked | blocked | ✓ | ✓ | ✓ | – | ✓ | ✓ | ✓ | ✓ |
| 10 | Multi-page, mixed VAT | UK | ready | ready | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 11 | Faded fax, no number | UK | review | review | ✓ | ✓ | ✗ | – | ✓ | ✓ | ✓ | ✓ |

Field accuracy: vendor 11/11 · number 11/11 · date 10/11 · due 7/7 · subtotal 11/11 · tax 11/11 · total 11/11 · lines 11/11

## Details

### 01-uk-clean.pdf
- Extracted: `{"vendor":"Northgate Stationery Ltd","number":"NS-1042","date":"2026-11-20","due":"2026-12-20","subtotal":454.7,"tax":90.94,"total":545.64,"lines":4,"docType":"invoice","flags":[]}`
- Truth: `{"vendor":"Northgate Stationery Ltd","number":"NS-1042","date":"2026-11-20","due":"2026-12-20","subtotal":454.7,"tax":90.94,"total":545.64,"lines":4}`
- Issues raised:
  - none

### 02-uk-duplicate-reminder.pdf
- Extracted: `{"vendor":"NORTHGATE STATIONERY LIMITED","number":"NS/1042","date":"2026-11-20","due":"2026-12-20","subtotal":454.7,"tax":90.94,"total":545.64,"lines":4,"docType":"invoice","flags":["copy_marking"]}`
- Truth: `{"vendor":"NORTHGATE STATIONERY LIMITED","number":"NS/1042","date":"2026-11-20","subtotal":454.7,"tax":90.94,"total":545.64,"lines":4}`
- Issues raised:
  - [stop] Same vendor and invoice number already on record
  - [warn] Marked as a copy or reminder

### 03-uk-scan-bad-maths.jpg
- Extracted: `{"vendor":"Fenwick Facilities Management Ltd","number":"FFM-20931","date":"2026-11-02","due":"2026-12-02","subtotal":1810,"tax":362,"total":2172,"lines":4,"docType":"invoice","flags":[]}`
- Truth: `{"vendor":"Fenwick Facilities Management Ltd","number":"FFM-20931","date":"2026-11-02","due":"2026-12-02","subtotal":1810,"tax":362,"total":2172,"lines":4}`
- Issues raised:
  - [stop] Line items do not add up to the subtotal
  - [warn] VAT amount does not match its rate

### 04-us-ambiguous-dates.pdf
- Extracted: `{"vendor":"Lakeside Janitorial LLC","number":"5531","date":"2026-03-04","due":"2026-04-03","subtotal":4487.5,"tax":370.22,"total":4857.72,"lines":3,"docType":"invoice","flags":[]}`
- Truth: `{"vendor":"Lakeside Janitorial LLC","number":"5531","date":"2026-03-04","due":"2026-04-03","subtotal":4487.5,"tax":370.22,"total":4857.72,"lines":3}`
- Issues raised:
  - [warn] Invoice date could be read two ways
  - [warn] Due date could be read two ways

### 05-us-handwritten-total.jpg
- Extracted: `{"vendor":"Ridgeway Auto Parts Inc","number":"RAP-60714","date":"2026-11-12","due":"2026-12-12","subtotal":1204.2,"tax":87.3,"total":1291.5,"lines":4,"docType":"invoice","flags":["handwritten_changes"]}`
- Truth: `{"vendor":"Ridgeway Auto Parts Inc","number":"RAP-60714","date":"2026-11-12","due":"2026-12-12","subtotal":1204.2,"tax":87.3,"total":1291.5,"lines":4}`
- Issues raised:
  - [stop] Handwritten changes

### 06-in-gst-clean.pdf
- Extracted: `{"vendor":"Shree Ganesh Traders Pvt Ltd","number":"SGT/26-27/0091","date":"2026-11-15","due":"2026-12-15","subtotal":171900,"tax":30942,"total":202842,"lines":3,"docType":"invoice","flags":[]}`
- Truth: `{"vendor":"Shree Ganesh Traders Pvt Ltd","number":"SGT/26-27/0091","date":"2026-11-15","due":"2026-12-15","subtotal":171900,"tax":30942,"total":202842,"lines":3}`
- Issues raised:
  - none

### 07-in-igst-wrong.pdf
- Extracted: `{"vendor":"KONKAN OFFICE SYSTEMS PVT LTD","number":"KOS/1187","date":"2026-11-21","due":"2026-12-21","subtotal":109400,"tax":19692,"total":129092,"lines":2,"docType":"invoice","flags":[]}`
- Truth: `{"vendor":"Konkan Office Systems Pvt Ltd","number":"KOS/1187","date":"2026-11-21","due":"2026-12-21","subtotal":109400,"tax":19692,"total":129092,"lines":2}`
- Issues raised:
  - [warn] 1 line does not multiply out
  - [warn] IGST on an intra-state supply
  - [warn] GSTIN looks invalid

### 08-uk-bank-changed.pdf
- Extracted: `{"vendor":"Northgate Stationery Ltd","number":"NS-1101","date":"2026-11-28","due":"2026-12-28","subtotal":229,"tax":45.8,"total":274.8,"lines":2,"docType":"invoice","flags":[]}`
- Truth: `{"vendor":"Northgate Stationery Ltd","number":"NS-1101","date":"2026-11-28","subtotal":229,"tax":45.8,"total":274.8,"lines":2}`
- Issues raised:
  - [stop] Bank details differ from previous invoices

### 09-uk-credit-note.pdf
- Extracted: `{"vendor":"Northgate Stationery Ltd","number":"CN-0217","date":"2026-11-25","due":null,"subtotal":-62.25,"tax":-12.45,"total":-74.7,"lines":1,"docType":"credit_note","flags":[]}`
- Truth: `{"vendor":"Northgate Stationery Ltd","number":"CN-0217","date":"2026-11-25","subtotal":-62.25,"tax":-12.45,"total":-74.7,"lines":1}`
- Issues raised:
  - [stop] This looks like a credit note
  - [stop] Total is zero or negative

### 10-uk-multipage-mixed-vat.pdf
- Extracted: `{"vendor":"Brightwater Catering Ltd","number":"BWC-2026-1189","date":"2026-11-30","due":"2026-12-30","subtotal":832,"tax":70.13,"total":902.13,"lines":27,"docType":"invoice","flags":[]}`
- Truth: `{"vendor":"Brightwater Catering Ltd","number":"BWC-2026-1189","date":"2026-11-30","due":"2026-12-30","subtotal":832,"tax":70.13,"total":902.13,"lines":27}`
- Issues raised:
  - none

### 11-uk-faded-fax-no-number.jpg
- Extracted: `{"vendor":"Oakfield Grounds & Gardens","number":null,"date":"2024-10-02","due":null,"subtotal":1940,"tax":388,"total":2328,"lines":3,"docType":"invoice","flags":["low_quality_scan"]}`
- Truth: `{"vendor":"Oakfield Grounds & Gardens","number":null,"date":"2026-10-31","subtotal":1940,"tax":388,"total":2328,"lines":3}`
- Issues raised:
  - [warn] Poor quality scan
  - [warn] Missing invoice number
  - [warn] 1 line does not multiply out
  - [warn] VAT charged but no VAT number shown
  - [warn] Invoice date could be read two ways
  - [warn] Invoice is over a year old
