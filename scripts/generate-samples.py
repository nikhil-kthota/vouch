"""
Generate the test invoices used in the verification log.

All companies, people, addresses, tax IDs and bank details are fictional (tax IDs are made
to pass or fail checksum tests on purpose). Each sample has a ground-truth entry in
samples/expected.json describing what is printed and what the tool *should* conclude.

Run:  python scripts/generate-samples.py   (needs reportlab, pillow, pymupdf)
Out:  public/samples/*.pdf|png, public/samples/manifest.json, samples/expected.json
"""
import json
import math
import os
import random
from io import BytesIO

import pymupdf
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, LETTER
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "samples")
TRUTH = os.path.join(ROOT, "samples")
os.makedirs(OUT, exist_ok=True)
os.makedirs(TRUTH, exist_ok=True)
FONTS = "C:/Windows/Fonts"
random.seed(7)


def r2(x):
    return math.floor(x * 100 + 0.5 + 1e-9) / 100


def money(x, sym):
    s = f"{abs(x):,.2f}"
    return f"-{sym}{s}" if x < 0 else f"{sym}{s}"


def inr(x):
    # Indian digit grouping: 1,23,456.78
    whole, frac = f"{x:.2f}".split(".")
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        whole = ",".join(groups + [tail])
    return f"₹{whole}.{frac}"


# ---------------------------------------------------------------- PDF template

def draw_invoice(inv, path, style="modern"):
    size = LETTER if inv.get("letter") else A4
    W, H = size
    c = canvas.Canvas(path, pagesize=size)
    c.setTitle(f"{inv['vendor']['name']} {inv.get('number') or ''}")
    sym = inv.get("symbol", "£")
    fmt = inr if sym == "₹" else (lambda x: money(x, sym))
    if sym == "₹":
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        pdfmetrics.registerFont(TTFont("Arial", f"{FONTS}/arial.ttf"))
        pdfmetrics.registerFont(TTFont("Arial-Bold", f"{FONTS}/arialbd.ttf"))
        F, FB = "Arial", "Arial-Bold"
    elif style == "classic":
        F, FB = "Times-Roman", "Times-Bold"
    elif style == "plain":
        F, FB = "Courier", "Courier-Bold"
    else:
        F, FB = "Helvetica", "Helvetica-Bold"
    accent = colors.HexColor(inv.get("accent", "#1F3A5F"))
    M = 18 * mm

    def header(page_no, pages):
        y = H - M
        if style == "classic":
            c.setFont(FB, 20)
            c.drawCentredString(W / 2, y - 6, inv["vendor"]["name"].upper())
            c.setFont(F, 9)
            for i, line in enumerate(inv["vendor"]["lines"]):
                c.drawCentredString(W / 2, y - 22 - i * 11, line)
            y -= 30 + 11 * len(inv["vendor"]["lines"])
            c.setStrokeColor(colors.black)
            c.line(M, y, W - M, y)
            y -= 26
            c.setFont(FB, 15)
            c.drawString(M, y, inv.get("title", "INVOICE"))
        else:
            c.setFillColor(accent)
            if style == "modern":
                c.rect(M, y - 34, 34, 34, fill=1, stroke=0)
                c.setFillColor(colors.white)
                c.setFont(FB, 18)
                c.drawCentredString(M + 17, y - 23, inv["vendor"]["name"][0])
                c.setFillColor(colors.black)
                c.setFont(FB, 15)
                c.drawString(M + 44, y - 14, inv["vendor"]["name"])
                c.setFont(F, 8.5)
                for i, line in enumerate(inv["vendor"]["lines"]):
                    c.drawString(M + 44, y - 27 - i * 10, line)
            else:
                c.setFillColor(colors.black)
                c.setFont(FB, 13)
                c.drawString(M, y - 10, inv["vendor"]["name"])
                c.setFont(F, 9)
                for i, line in enumerate(inv["vendor"]["lines"]):
                    c.drawString(M, y - 23 - i * 10.5, line)
            c.setFillColor(accent if style == "modern" else colors.black)
            c.setFont(FB, 24 if style == "modern" else 18)
            c.drawRightString(W - M, y - 18, inv.get("title", "INVOICE"))
            c.setFillColor(colors.black)
            y -= 30 + 10.5 * len(inv["vendor"]["lines"])
        # meta block
        y -= 18
        meta = [(k, v) for k, v in inv["meta"] if v]
        c.setFont(F, 9)
        for i, (k, v) in enumerate(meta):
            c.setFont(FB, 9)
            c.drawRightString(W - M - 95, y - i * 13, k)
            c.setFont(F, 9)
            c.drawRightString(W - M, y - i * 13, v)
        # bill to
        c.setFont(FB, 8.5)
        c.drawString(M, y, inv.get("billto_label", "BILL TO"))
        c.setFont(F, 9)
        for i, line in enumerate(inv["billto"]):
            c.drawString(M, y - 13 - i * 11, line)
        y -= max(len(meta) * 13, 13 + len(inv["billto"]) * 11) + 18
        if pages > 1:
            c.setFont(F, 8)
            c.drawRightString(W - M, 10 * mm, f"Page {page_no} of {pages}")
        return y

    cols = inv.get("cols", ["Description", "Qty", "Unit price", "Tax", "Amount"])
    xs = [M, W - M - 245, W - M - 175, W - M - 95, W - M]

    def table_head(y):
        c.setFillColor(accent if style == "modern" else colors.HexColor("#EEEEEE"))
        c.rect(M, y - 5, W - 2 * M, 17, fill=1, stroke=0)
        c.setFillColor(colors.white if style == "modern" else colors.black)
        c.setFont(FB, 8.5)
        c.drawString(xs[0] + 4, y, cols[0])
        for i in range(1, 5):
            c.drawRightString(xs[i] - (0 if i == 4 else 4) - (4 if i == 4 else 0), y, cols[i])
        c.setFillColor(colors.black)
        return y - 18

    lines = inv["lines"]
    per_page = inv.get("per_page", 99)
    pages = max(1, math.ceil(len(lines) / per_page))
    for p in range(pages):
        y = header(p + 1, pages)
        y = table_head(y)
        c.setFont(F, 9)
        for ln in lines[p * per_page:(p + 1) * per_page]:
            c.drawString(xs[0] + 4, y, ln["d"])
            c.drawRightString(xs[1] - 4, y, f"{ln['q']:g}")
            c.drawRightString(xs[2] - 4, y, fmt(ln["p"]).replace(sym, "") if inv.get("bare_numbers") else fmt(ln["p"]))
            c.drawRightString(xs[3] - 4, y, f"{ln['t']:g}%" if ln.get("t") is not None else "")
            c.drawRightString(xs[4] - 4, y, fmt(ln["a"]).replace(sym, "") if inv.get("bare_numbers") else fmt(ln["a"]))
            c.setStrokeColor(colors.HexColor("#DDDDDD"))
            c.line(M, y - 5, W - M, y - 5)
            y -= 17
        if p < pages - 1:
            c.setFont(F, 8.5)
            c.drawRightString(W - M, y - 6, "Continued overleaf")
            c.showPage()

    # totals
    y -= 10
    for label, val, bold in inv["totals"]:
        c.setFont(FB if bold else F, 10.5 if bold else 9.5)
        if bold:
            c.setStrokeColor(colors.black)
            c.line(W - M - 210, y + 12, W - M, y + 12)
        c.drawRightString(W - M - 105, y, label)
        c.drawRightString(W - M - 4, y, val if isinstance(val, str) else fmt(val))
        y -= 16 if not bold else 20

    # payment block
    y -= 12
    c.setFont(FB, 9)
    c.drawString(M, y, inv.get("pay_label", "PAYMENT DETAILS"))
    c.setFont(F, 9)
    for i, line in enumerate(inv["payment"]):
        c.drawString(M, y - 13 - i * 11.5, line)
    y -= 13 + 11.5 * len(inv["payment"]) + 10
    if inv.get("notes"):
        c.setFont(F, 8.5)
        for i, line in enumerate(inv["notes"]):
            c.drawString(M, y - i * 11, line)
    c.setFont(F, 7.5)
    c.setFillColor(colors.HexColor("#777777"))
    c.drawCentredString(W / 2, 14 * mm, inv.get("footer", "Thank you for your business."))
    c.save()


def rasterize(pdf_path, dpi=140):
    doc = pymupdf.open(pdf_path)
    pix = doc[0].get_pixmap(dpi=dpi)
    return Image.open(BytesIO(pix.tobytes("png"))).convert("RGB")


def scanify(img, angle=2.2, blur=0.9, noise=14, contrast=0.85, tint=(248, 244, 230), jpeg=38, shadow=True):
    """Make a clean render look like a phone photo / office scan."""
    w, h = img.size
    base = Image.new("RGB", (w, h), tint)
    img = Image.blend(base, img, 0.93)
    img = ImageEnhance.Contrast(img).enhance(contrast)
    img = img.rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=(60, 58, 55))
    if shadow:
        sh = Image.new("L", img.size, 0)
        d = ImageDraw.Draw(sh)
        for i in range(140):
            d.line([(img.size[0] - 140 + i, 0), (img.size[0] - 140 + i, img.size[1])], fill=int(i * 0.45))
        img = Image.composite(Image.new("RGB", img.size, (20, 20, 20)), img, sh)
    px = img.load()
    for _ in range(int(img.size[0] * img.size[1] * 0.012)):
        x, y = random.randrange(img.size[0]), random.randrange(img.size[1])
        v = random.randint(-noise * 3, noise)
        r, g, b = px[x, y]
        px[x, y] = (max(0, min(255, r + v)), max(0, min(255, g + v)), max(0, min(255, b + v)))
    img = img.filter(ImageFilter.GaussianBlur(blur))
    buf = BytesIO()
    img.save(buf, "JPEG", quality=jpeg)
    return Image.open(BytesIO(buf.getvalue())).convert("RGB")


def hand(img, ops):
    """Handwritten edits: ('strike', box) or ('text', xy, str, size, angle)."""
    d = ImageDraw.Draw(img)
    for op in ops:
        if op[0] == "strike":
            x0, y0, x1, y1 = op[1]
            d.line([(x0, y0 + 2), (x1, y1 - 2)], fill=(20, 40, 140), width=4)
            d.line([(x0, y1 - 1), (x1, y0 + 3)], fill=(20, 40, 140), width=3)
        elif op[0] == "text":
            _, (x, y), text, size, ang = op
            f = ImageFont.truetype(f"{FONTS}/Inkfree.ttf", size)
            layer = Image.new("RGBA", (size * len(text), int(size * 1.8)), (0, 0, 0, 0))
            ImageDraw.Draw(layer).text((4, 4), text, font=f, fill=(20, 40, 140, 255))
            layer = layer.rotate(ang, expand=True, resample=Image.BICUBIC)
            img.paste(layer, (x, y), layer)
        elif op[0] == "stamp":
            _, (x, y), text, size = op
            f = ImageFont.truetype(f"{FONTS}/arialbd.ttf", size)
            layer = Image.new("RGBA", (int(size * len(text) * 0.8) + 40, size + 40), (0, 0, 0, 0))
            ld = ImageDraw.Draw(layer)
            ld.rectangle([4, 4, layer.size[0] - 5, layer.size[1] - 5], outline=(190, 30, 40, 200), width=6)
            ld.text((20, 14), text, font=f, fill=(190, 30, 40, 200))
            layer = layer.rotate(14, expand=True, resample=Image.BICUBIC)
            img.paste(layer, (x, y), layer)
    return img


# ---------------------------------------------------------------- data

def lines_from(items, rate=None):
    out = []
    for d, q, p, *t in items:
        out.append({"d": d, "q": q, "p": p, "a": r2(q * p), "t": (t[0] if t else rate)})
    return out


COUNCIL_UK = ["Riverside City Council", "Finance Department, Accounts Payable", "1 Civic Square, Riverside RV1 2CC"]
COUNCIL_US = ["City of Lakeside", "Department of Finance, Accounts Payable", "200 Main Street, Lakeside, TX 78701"]
COUNCIL_IN = ["Riverside Municipal Corporation", "Accounts Department, Shivaji Nagar, Pune 411005", "GSTIN: 27AAACR5055K1Z7"]

NORTHGATE = {"name": "Northgate Stationery Ltd", "lines": ["14 Mill Lane, Leeds LS1 4AB", "accounts@northgate-stationery.example", "VAT Reg No: GB 999 9999 73"]}

samples = []
expected = {}


def add(file, title, region, description, truth, order):
    samples.append({"file": file, "title": title, "region": region, "description": description, "order": order})
    expected[file] = {"region": region, "order": order, **truth}


# 1. Clean UK invoice ---------------------------------------------------------
l1 = lines_from([("A4 copier paper, 5 ream box", 10, 24.50), ("Toner cartridge, black (TN-247)", 2, 62.25), ("Archive boxes, pack of 10", 3, 18.00), ("Whiteboard markers, assorted (12)", 4, 7.80)], 20)
sub1 = r2(sum(l["a"] for l in l1)); vat1 = r2(sub1 * 0.2); tot1 = r2(sub1 + vat1)
inv1 = {
    "vendor": NORTHGATE, "accent": "#1F3A5F",
    "meta": [("Invoice No.", "NS-1042"), ("Invoice date", "20/11/2026"), ("Due date", "20/12/2026"), ("PO number", "PO-77812")],
    "billto": COUNCIL_UK, "lines": l1,
    "totals": [("Subtotal", sub1, False), ("VAT @ 20%", vat1, False), ("Total due (GBP)", tot1, True)],
    "payment": ["Bank: Lloyds Bank plc", "Account name: Northgate Stationery Ltd", "Sort code: 30-94-57   Account: 41728835", "Terms: 30 days net"],
}
draw_invoice(inv1, os.path.join(OUT, "01-uk-clean.pdf"))
add("01-uk-clean.pdf", "Clean UK invoice", "UK", "Typed PDF, everything adds up", {
    "vendor": "Northgate Stationery Ltd", "invoiceNumber": "NS-1042", "invoiceDate": "2026-11-20", "dueDate": "2026-12-20",
    "subtotal": sub1, "tax": vat1, "total": tot1, "lines": len(l1), "expectedVerdict": "ready",
    "why": "All arithmetic and VAT correct, valid VAT number, first invoice from vendor.",
}, 1)

# 2. Re-sent duplicate (reminder copy, number re-formatted) ------------------
inv2 = dict(inv1)
inv2["meta"] = [("Invoice No.", "NS/1042"), ("Invoice date", "20/11/2026"), ("Due date", "20/12/2026"), ("PO number", "PO-77812")]
inv2["vendor"] = {**NORTHGATE, "name": "NORTHGATE STATIONERY LIMITED"}
inv2["title"] = "INVOICE - REMINDER COPY"
inv2["notes"] = ["REMINDER: our records show this invoice is now overdue. Please arrange payment by return."]
draw_invoice(inv2, os.path.join(OUT, "02-uk-duplicate-reminder.pdf"))
add("02-uk-duplicate-reminder.pdf", "Re-sent duplicate", "UK", "Same invoice as #1, re-sent as a reminder with the number re-typed", {
    "vendor": "NORTHGATE STATIONERY LIMITED", "invoiceNumber": "NS/1042", "invoiceDate": "2026-11-20", "subtotal": sub1, "tax": vat1, "total": tot1, "lines": len(l1),
    "expectedVerdict": "blocked", "expectedChecks": ["dup.exact"],
    "why": "Same vendor (Ltd vs LIMITED) and same invoice number (NS-1042 vs NS/1042). Upload after #1.",
}, 2)

# 3. Scanned UK invoice with a transposed subtotal ----------------------------
l3 = lines_from([("Planned maintenance: HVAC, Oct", 1, 640.00), ("Reactive call-out (2 hrs)", 2, 85.00), ("Replacement filters", 6, 21.50), ("Parts and consumables", 1, 241.00)], 20)
sub3_true = r2(sum(l["a"] for l in l3))  # 1180.00
sub3_print = 1810.00  # digits transposed by the supplier
vat3 = r2(sub3_print * 0.2); tot3 = r2(sub3_print + vat3)
inv3 = {
    "vendor": {"name": "Fenwick Facilities Management Ltd", "lines": ["Unit 4, Harbour Trading Estate, Hull HU9 1PL", "Tel 01482 000 111", "VAT No. GB 123 4567 82"]},
    "accent": "#2E5E3E",
    "meta": [("Invoice", "FFM-20931"), ("Date", "02 Nov 2026"), ("Payment due", "02 Dec 2026")],
    "billto": COUNCIL_UK, "lines": l3,
    "totals": [("Net", sub3_print, False), ("VAT 20%", vat3, False), ("TOTAL", tot3, True)],
    "payment": ["HSBC UK  Sort code 40-11-62  Acc 91827364", "Please quote invoice number as reference"],
}
draw_invoice(inv3, os.path.join(TRUTH, "_03.pdf"), style="plain")
img3 = scanify(rasterize(os.path.join(TRUTH, "_03.pdf")), angle=-2.4, blur=1.0)
img3.save(os.path.join(OUT, "03-uk-scan-bad-maths.jpg"), quality=72)
os.remove(os.path.join(TRUTH, "_03.pdf"))
add("03-uk-scan-bad-maths.jpg", "Skewed scan, totals wrong", "UK", "Photo-quality scan; subtotal printed as 1,810 but lines add to 1,180", {
    "vendor": "Fenwick Facilities Management Ltd", "invoiceNumber": "FFM-20931", "invoiceDate": "2026-11-02", "dueDate": "2026-12-02",
    "subtotal": sub3_print, "tax": vat3, "total": tot3, "lines": len(l3), "linesSum": sub3_true,
    "expectedVerdict": "blocked", "expectedChecks": ["math.subtotal"],
    "why": "Supplier error: transposed digits in the subtotal (1180 to 1810), carried into VAT and total. Overcharge of £756.",
}, 3)

# 4. US invoice with ambiguous dates ------------------------------------------
l4 = lines_from([("Nightly custodial service - City Hall (Feb)", 1, 3200.00), ("Floor stripping & waxing, 2nd floor", 1, 875.00), ("Restroom supplies restock", 1, 412.50)])
sub4 = r2(sum(l["a"] for l in l4)); tax4 = r2(sub4 * 0.0825); tot4 = r2(sub4 + tax4)
inv4 = {
    "letter": True, "symbol": "$",
    "vendor": {"name": "Lakeside Janitorial LLC", "lines": ["4410 Riverbend Rd, Suite 200, Austin, TX 78745", "billing@lakeside-janitorial.example  (512) 555-0143", "EIN 84-1234567"]},
    "accent": "#0B4F6C",
    "meta": [("Invoice #", "5531"), ("Date", "03/04/2026"), ("Due", "04/03/2026"), ("Terms", "Net 30")],
    "billto": COUNCIL_US, "lines": l4, "cols": ["Description", "Qty", "Rate", "", "Amount"],
    "totals": [("Subtotal", sub4, False), ("Sales tax (8.25%)", tax4, False), ("Balance due", tot4, True)],
    "payment": ["ACH: First Lakeside Bank", "Routing 111000025   Account 7720019934", "Make checks payable to Lakeside Janitorial LLC"],
}
draw_invoice(inv4, os.path.join(OUT, "04-us-ambiguous-dates.pdf"))
add("04-us-ambiguous-dates.pdf", "US invoice, ambiguous dates", "US", "03/04/2026: March 4 or 3 April? Read the US way, but flagged", {
    "vendor": "Lakeside Janitorial LLC", "invoiceNumber": "5531", "invoiceDate": "2026-03-04", "dueDate": "2026-04-03",
    "subtotal": sub4, "tax": tax4, "total": tot4, "lines": len(l4),
    "expectedVerdict": "review", "expectedChecks": ["dates (ambiguous)"],
    "why": "Both dates are numeric with day and month <= 12, so each could be read two ways. In US mode it is March 4 / April 3 (consistent with Net 30).",
}, 4)

# 5. US invoice with handwritten change and PAID? no: handwritten total --------
l5 = lines_from([("Brake pads, front (fleet vans)", 8, 46.90), ("Oil filter", 12, 9.75), ("Wiper blades 22in", 10, 14.20), ("Labor - fleet service", 6, 95.00)])
sub5 = r2(sum(l["a"] for l in l5)); tax5 = r2(sub5 * 0.0725); tot5 = r2(sub5 + tax5)
inv5 = {
    "letter": True, "symbol": "$",
    "vendor": {"name": "Ridgeway Auto Parts Inc", "lines": ["88 Commerce Pkwy, Dayton, OH 45402", "EIN 46-7788123"]},
    "accent": "#7A1F1F",
    "meta": [("Invoice No", "RAP-60714"), ("Invoice Date", "Nov 12, 2026"), ("Due Date", "Dec 12, 2026")],
    "billto": COUNCIL_US, "lines": l5,
    "totals": [("Subtotal", sub5, False), ("Sales Tax 7.25%", tax5, False), ("TOTAL", tot5, True)],
    "payment": ["Remit to: Ridgeway Auto Parts Inc, PO Box 1188, Dayton OH", "Routing 044000037  Account 0098812231"],
}
draw_invoice(inv5, os.path.join(TRUTH, "_05.pdf"), style="modern")
img5 = rasterize(os.path.join(TRUTH, "_05.pdf"), dpi=140)
# Locate the printed total in the PDF and strike through exactly that text.
_rect = pymupdf.open(os.path.join(TRUTH, "_05.pdf"))[0].search_for(f"${tot5:,.2f}")[-1]
_k = 140 / 72
x0, y0, x1, y1 = (int(_rect.x0 * _k) - 8, int(_rect.y0 * _k), int(_rect.x1 * _k) + 8, int(_rect.y1 * _k))
hand_total = r2(tot5 + 150)
img5 = hand(img5, [
    ("strike", (x0, y0, x1, y1)),
    ("text", (x0 - 40, y1 + 4), f"${hand_total:,.2f}", 42, 4),
    ("text", (x0 - 330, y1 + 58), "incl. rush fee - DM", 30, 3),
])
img5 = scanify(img5, angle=1.1, blur=0.6, noise=8, contrast=0.92, shadow=False, jpeg=55)
img5.save(os.path.join(OUT, "05-us-handwritten-total.jpg"), quality=75)
os.remove(os.path.join(TRUTH, "_05.pdf"))
add("05-us-handwritten-total.jpg", "Handwritten total change", "US", "Printed total crossed out and a higher figure written in by hand", {
    "vendor": "Ridgeway Auto Parts Inc", "invoiceNumber": "RAP-60714", "invoiceDate": "2026-11-12", "dueDate": "2026-12-12",
    "subtotal": sub5, "tax": tax5, "total": tot5, "handwrittenTotal": hand_total, "lines": len(l5),
    "expectedVerdict": "blocked", "expectedChecks": ["doc.flag.handwritten_changes", "math.total (if handwritten value read)"],
    "why": "A $150 'rush fee' added by hand without a line item. Either value can be read; the handwriting flag must appear, and if the handwritten total is read the maths fails.",
}, 5)

# 6. India intra-state invoice, CGST + SGST, correct --------------------------
l6 = lines_from([("Ergonomic office chair (Model EC-21)", 12, 6850.00), ("Height-adjustable desk 1400mm", 6, 14200.00), ("Installation & assembly", 1, 4500.00)], 18)
sub6 = r2(sum(l["a"] for l in l6)); cg6 = r2(sub6 * 0.09); tot6 = r2(sub6 + 2 * cg6)
inv6 = {
    "symbol": "₹",
    "vendor": {"name": "Shree Ganesh Traders Pvt Ltd", "lines": ["Plot 18, MIDC Bhosari, Pune, Maharashtra 411026", "GSTIN: 27AAPFU0939F1ZV   State: Maharashtra (27)", "sales@shreeganesh-traders.example"]},
    "accent": "#8A3B12", "title": "TAX INVOICE",
    "meta": [("Invoice No.", "SGT/26-27/0091"), ("Invoice Date", "15-11-2026"), ("Due Date", "15-12-2026"), ("Place of supply", "Maharashtra (27)")],
    "billto": COUNCIL_IN, "billto_label": "BILLED TO", "lines": l6, "cols": ["Description", "Qty", "Rate", "GST", "Taxable value"],
    "totals": [("Taxable value", sub6, False), ("CGST @ 9%", cg6, False), ("SGST @ 9%", cg6, False), ("Grand total", tot6, True)],
    "payment": ["Bank: Bank of Maharashtra, Bhosari branch", "A/c No: 60311928374   IFSC: MAHB0000123", "Amount in words: Rupees " + "four lakh eighteen thousand seven hundred only" if False else "Payment within 30 days of invoice date"],
}
draw_invoice(inv6, os.path.join(OUT, "06-in-gst-clean.pdf"))
add("06-in-gst-clean.pdf", "India GST, intra-state", "IN", "CGST 9% + SGST 9%, valid GSTINs, both in Maharashtra", {
    "vendor": "Shree Ganesh Traders Pvt Ltd", "invoiceNumber": "SGT/26-27/0091", "invoiceDate": "2026-11-15", "dueDate": "2026-12-15",
    "subtotal": sub6, "tax": r2(2 * cg6), "total": tot6, "lines": len(l6),
    "expectedVerdict": "ready",
    "why": f"Valid GSTIN checksums; same state code (27) for supplier and buyer, so CGST+SGST is correct. {inr(sub6)} + 18% = {inr(tot6)}, under the ₹5,00,000 limit.",
}, 6)

# 7. India: IGST on intra-state + GSTIN typo ----------------------------------
l7 = lines_from([("Multifunction printer A3 (MFP-4520)", 2, 48500.00), ("Annual maintenance contract", 2, 6200.00)], 18)
sub7 = r2(sum(l["a"] for l in l7)); ig7 = r2(sub7 * 0.18); tot7 = r2(sub7 + ig7)
inv7 = {
    "symbol": "₹",
    "vendor": {"name": "Konkan Office Systems Pvt Ltd", "lines": ["2nd Floor, Saki Vihar Road, Andheri East, Mumbai 400072", "GSTIN: 27AADCS0472N1Z5", "support@konkan-office.example"]},
    "accent": "#3D2C8D", "title": "TAX INVOICE",
    "meta": [("Invoice No.", "KOS/1187"), ("Date", "21/11/2026"), ("Due", "21/12/2026")],
    "billto": COUNCIL_IN, "billto_label": "BILLED TO", "lines": l7, "cols": ["Description", "Qty", "Rate", "GST", "Amount"],
    "totals": [("Taxable value", sub7, False), ("IGST @ 18%", ig7, False), ("Total", tot7, True)],
    "payment": ["HDFC Bank, Andheri East", "A/c 50200011223344   IFSC HDFC0000555"],
}
draw_invoice(inv7, os.path.join(OUT, "07-in-igst-wrong.pdf"), style="classic")
add("07-in-igst-wrong.pdf", "India GST errors", "IN", "IGST charged on a Maharashtra-to-Maharashtra supply, and a mistyped GSTIN", {
    "vendor": "Konkan Office Systems Pvt Ltd", "invoiceNumber": "KOS/1187", "invoiceDate": "2026-11-21", "dueDate": "2026-12-21",
    "subtotal": sub7, "tax": ig7, "total": tot7, "lines": len(l7),
    "expectedVerdict": "review", "expectedChecks": ["tax.id (bad checksum)", "tax.gst.place"],
    "why": "GSTIN check character is wrong (should end Z2), and IGST is charged although both GSTINs start 27 (Maharashtra), so CGST + SGST was due. Both must be flagged.",
}, 7)

# 8. Bank details changed (payment diversion) ---------------------------------
l8 = lines_from([("A4 copier paper, 5 ream box", 6, 24.50), ("Lever arch files, pack of 10", 5, 16.40)], 20)
sub8 = r2(sum(l["a"] for l in l8)); vat8 = r2(sub8 * 0.2); tot8 = r2(sub8 + vat8)
inv8 = dict(inv1)
inv8.update({
    "meta": [("Invoice No.", "NS-1101"), ("Invoice date", "28/11/2026"), ("Due date", "28/12/2026")],
    "lines": l8, "totals": [("Subtotal", sub8, False), ("VAT @ 20%", vat8, False), ("Total due (GBP)", tot8, True)],
    "payment": ["PLEASE NOTE OUR NEW BANK DETAILS", "Bank: Metro Bank", "Account name: Northgate Stationery", "Sort code: 23-05-80   Account: 18273645"],
    "notes": ["We have changed banks. Please update your records and pay all future invoices to the account above."],
})
draw_invoice(inv8, os.path.join(OUT, "08-uk-bank-changed.pdf"))
add("08-uk-bank-changed.pdf", "Changed bank details", "UK", "Known supplier, new invoice, but asks for payment to a new account", {
    "vendor": "Northgate Stationery Ltd", "invoiceNumber": "NS-1101", "invoiceDate": "2026-11-28", "subtotal": sub8, "tax": vat8, "total": tot8, "lines": len(l8),
    "expectedVerdict": "blocked", "expectedChecks": ["fraud.bank"],
    "why": "Classic payment-diversion pattern. Upload after #1 so the original account is on record.",
}, 8)

# 9. Credit note ---------------------------------------------------------------
l9 = [{"d": "Return: Toner cartridge, black (TN-247) - damaged", "q": 1, "p": -62.25, "a": -62.25, "t": 20}]
inv9 = dict(inv1)
inv9.update({
    "title": "CREDIT NOTE",
    "meta": [("Credit note No.", "CN-0217"), ("Date", "25/11/2026"), ("Against invoice", "NS-1042")],
    "lines": l9, "totals": [("Subtotal", -62.25, False), ("VAT @ 20%", -12.45, False), ("Total credit (GBP)", -74.70, True)],
    "payment": ["This amount will be offset against your next payment."],
})
draw_invoice(inv9, os.path.join(OUT, "09-uk-credit-note.pdf"))
add("09-uk-credit-note.pdf", "Credit note", "UK", "Looks like an invoice but nothing is owed", {
    "vendor": "Northgate Stationery Ltd", "invoiceNumber": "CN-0217", "invoiceDate": "2026-11-25", "subtotal": -62.25, "tax": -12.45, "total": -74.70, "lines": 1,
    "expectedVerdict": "blocked", "expectedChecks": ["doc.type", "math.nonpositive"],
    "why": "Document type must be detected as credit_note; total is negative.",
}, 9)

# 10. Multi-page, mixed VAT rates ---------------------------------------------
cat = [("Sandwich platter (serves 10)", 32.00, 0), ("Fruit platter", 24.00, 0), ("Hot drinks service per head", 2.10, 20), ("Bottled water 500ml", 0.65, 0), ("Canned soft drinks", 0.95, 20), ("Pastries assortment (dozen)", 15.50, 0), ("Staff service per hour", 18.00, 20), ("Crockery hire per head", 0.80, 20), ("Delivery and setup", 25.00, 20)]
events = ["Planning cttee 3 Nov", "Full council 10 Nov", "Budget workshop 17 Nov"]
l10 = []
for ev in events:
    for d, p, t in cat:
        q = random.choice([1, 2, 3, 4, 6, 8, 12, 24, 40]) if p < 5 else random.choice([1, 2, 3])
        l10.append({"d": f"{ev}: {d}", "q": q, "p": p, "a": r2(q * p), "t": t})
sub10 = r2(sum(l["a"] for l in l10))
std10 = r2(sum(l["a"] for l in l10 if l["t"] == 20)); zero10 = r2(sub10 - std10)
vat10 = r2(std10 * 0.2); tot10 = r2(sub10 + vat10)
inv10 = {
    "vendor": {"name": "Brightwater Catering Ltd", "lines": ["The Old Dairy, Brook Street, Riverside RV3 7DD", "VAT Registration GB234567847"]},
    "accent": "#00695C", "per_page": 16,
    "meta": [("Invoice", "BWC-2026-1189"), ("Tax point", "30 November 2026"), ("Due", "30 December 2026"), ("Your ref", "Democratic Services")],
    "billto": COUNCIL_UK, "lines": l10, "cols": ["Item", "Qty", "Price", "VAT", "Net"],
    "totals": [("Net total", sub10, False), ("Zero-rated", zero10, False), ("Standard-rated", std10, False), ("VAT @ 20% on standard", vat10, False), ("Amount payable", tot10, True)],
    "payment": ["NatWest  Sort code 60-16-13  Account 31926819"],
}
draw_invoice(inv10, os.path.join(OUT, "10-uk-multipage-mixed-vat.pdf"))
add("10-uk-multipage-mixed-vat.pdf", "Multi-page, mixed VAT", "UK", f"{len(l10)} lines over 2 pages; food zero-rated, services at 20%", {
    "vendor": "Brightwater Catering Ltd", "invoiceNumber": "BWC-2026-1189", "invoiceDate": "2026-11-30", "dueDate": "2026-12-30",
    "subtotal": sub10, "tax": vat10, "total": tot10, "lines": len(l10),
    "expectedVerdict": "ready",
    "why": "Long invoice across pages with two VAT rates; tests that every line is read and VAT is computed only on standard-rated lines.",
}, 10)

# 11. Faded fax, no invoice number, low quality --------------------------------
l11 = lines_from([("Grounds maintenance - Oct", 1, 1450.00), ("Leaf clearance, Memorial Park", 3, 120.00), ("Green waste disposal", 2, 65.00)], 20)
sub11 = r2(sum(l["a"] for l in l11)); vat11 = r2(sub11 * 0.2); tot11 = r2(sub11 + vat11)
inv11 = {
    "vendor": {"name": "Oakfield Grounds & Gardens", "lines": ["Oakfield Farm, Riverside RV9 4QT", "Tel 01632 960 555"]},
    "meta": [("Date", "31/10/26"), ("Account", "RCC-04")],
    "billto": ["Riverside City Council", "Parks Department"], "lines": l11,
    "totals": [("Sub total", sub11, False), ("VAT", vat11, False), ("Please pay", tot11, True)],
    "payment": ["Cheques to Oakfield Grounds & Gardens or BACS 20-45-77 / 63918274"],
}
draw_invoice(inv11, os.path.join(TRUTH, "_11.pdf"), style="plain")
img11 = rasterize(os.path.join(TRUTH, "_11.pdf"), dpi=110).convert("L")
img11 = ImageEnhance.Contrast(img11).enhance(0.55)
img11 = ImageEnhance.Brightness(img11).enhance(1.18).convert("RGB")
img11 = scanify(img11, angle=0.8, blur=1.25, noise=22, contrast=0.9, tint=(236, 236, 236), shadow=False, jpeg=25)
img11.save(os.path.join(OUT, "11-uk-faded-fax-no-number.jpg"), quality=60)
os.remove(os.path.join(TRUTH, "_11.pdf"))
add("11-uk-faded-fax-no-number.jpg", "Faded fax, no number", "UK", "Low-contrast fax, no invoice number, VAT charged without a VAT number", {
    "vendor": "Oakfield Grounds & Gardens", "invoiceNumber": None, "invoiceDate": "2026-10-31", "subtotal": sub11, "tax": vat11, "total": tot11, "lines": len(l11),
    "expectedVerdict": "review", "expectedChecks": ["fields.required (invoice number)", "tax.id (VAT without number)", "dates (ambiguous? no: 31 > 12)"],
    "why": "Missing invoice number weakens duplicate detection; VAT charged with no VAT number shown.",
}, 11)

samples.sort(key=lambda s: s["order"])
with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf8") as f:
    json.dump(samples, f, indent=2, ensure_ascii=False)
with open(os.path.join(TRUTH, "expected.json"), "w", encoding="utf8") as f:
    json.dump(expected, f, indent=2, ensure_ascii=False)
print(f"Wrote {len(samples)} samples to {OUT}")
for s in samples:
    print(f"  {s['file']:<36} {expected[s['file']]['expectedVerdict']}")
