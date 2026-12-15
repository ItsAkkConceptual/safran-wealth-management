"""Build the Safran Wealth Management MEA packet.

Fill in OWNER below, then run:  python build_packet.py
Needs: pip install reportlab pypdf
Output goes to ../ (docs/mea/).
"""
import os, html, datetime
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Table,
                                TableStyle, KeepTogether)

# ---------------------------------------------------------------------------
# OWNER DETAILS: replace the bracketed values, then rebuild.
# ---------------------------------------------------------------------------
OWNER = {
    "mc": "Robidemon2",
    "discord": "",
    "legal_name": "[YOUR REGISTERED LEGAL NAME, IF ANY]",
    "starting_cash": 10000,         # cash the founder pays into the company
    "ingame_company_exists": False, # True if an in-game company already exists
    "ingame_company_name": "SafranWM",
    "second_name": "Safran Wealth Advisors Ltd",
    "date": "2026-12-15",
}
COMPANY = "Safran Wealth Management Ltd"
SHORT = "Safran Wealth Management"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
FORM = os.path.join(HERE, "mea-limited-company-application.pdf")

def money(v):
    return "[AMOUNT]" if v is None else f"{v:,.0f}"

# ---------------------------------------------------------------------------
# 1. Fill the MEA's own form
# ---------------------------------------------------------------------------
def fill_form():
    r = PdfReader(FORM)
    w = PdfWriter()
    w.append(r)
    o = OWNER
    cash = o["starting_cash"]
    v = {
        "company_name": COMPANY,
        "second_name": o["second_name"],
        "purpose": ("Provide wealth-management, financial-planning and property-management "
                    "services to players and businesses in the Azalea Isles, without holding client money."),
        "nature": ("Advice on savings, investments and taxes; record-keeping and statements for clients; "
                   "management of client-owned plots and tenancies as agent. Client funds stay in accounts the "
                   "client owns; the company does not accept deposits. Nonbank registration filed separately "
                   "under the Financial Services Act, section 16."),
        "founder_1_1": o["mc"], "founder_1_2": o["discord"], "founder_1_3": "Individual",
        "founder_1_4": "N/A", "founder_1_5": "SWM_Founder_Agreement.pdf",
        "bylaws_file": "SWM_Bylaws.pdf",
        "class_1_1": "One class (Ordinary)", "class_1_2": "Voting",
        "class_1_3": "Equal rights to dividends and to remaining assets on winding up",
        "shareholder_1_1": o["mc"], "shareholder_1_2": "Ordinary", "shareholder_1_3": "1,000 shares (100%)",
        "total_shares": "1,000",
        "exec_name": o["mc"], "exec_title": "Chief Executive Officer and Managing Director",
        "manager_1_1": o["mc"], "manager_1_2": "Sole manager; compliance officer",
        "directors": "None. Company is below $500,000 in size (Business Act s.10(a)); sole shareholder.",
        "notice_contact": o["mc"],
        "notice_channel": (f"Discord: {o['discord']}; " if o['discord'] else "") + f"in-game /mail to {o['mc']}",
        "asset_1_1": "Cash paid in by founder (company balance)", "asset_1_2": money(cash),
        "asset_1_4": "Amount transferred in game at formation",
        "asset_2_1": "Templates and website (no market value)", "asset_2_2": "0",
        "asset_2_4": "Nominal",
        "liability_1_1": "None", "liability_1_2": "0",
        "total_assets": money(cash), "total_liabilities": "0", "net_assets": money(cash),
        "fee_payer": o["mc"], "fee_time": "[DATE AND TIME YOU PAY]",
        "fee_proof": "SWM_Fee_Payment.png",
        "attachment_1_1": "SWM_Founder_Agreement.pdf", "attachment_1_2": f"Written agreement of founder {o['mc']}",
        "attachment_2_1": "SWM_Bylaws.pdf", "attachment_2_2": "Company bylaws (Part 5)",
        "attachment_3_1": "SWM_Fee_Payment.png", "attachment_3_2": "Screenshot of $1,000 fee payment (Part 10)",
        "attachment_4_1": "SWM_Nonbank_Registration_Application.pdf",
        "attachment_4_2": "Separate nonbank registration under FSA s.16 (for reference)",
        "attachment_5_1": "SWM_Client_Disclosures.pdf",
        "attachment_5_2": "Consumer disclosure, complaints and privacy policy (FSA s.20-21)",
        "submitted_by": o["mc"], "submitted_date": o["date"],
    }
    if o["ingame_company_exists"]:
        v["ingame_1_1"] = o["ingame_company_name"]; v["ingame_1_2"] = o["mc"]
    for page in w.pages:
        w.update_page_form_field_values(page, v, auto_regenerate=False)
    radios = {"nonprofit": "/No", "credit_union": "/No",
              "ingame_exists": "/Yes" if o["ingame_company_exists"] else "/No",
              "bylaws": "/Yesattached", "financial_services": "/Yes"}
    for page in w.pages:
        for a in page.get("/Annots", []) or []:
            a = a.get_object()
            name = a.get("/T") or (a.get("/Parent") or {}).get("/T")
            if name in radios:
                want = radios[name]
                states = list((a.get("/AP") or {}).get("/N", {}).keys())
                tgt = a.get("/Parent").get_object() if a.get("/Parent") else a
                tgt[NameObject("/V")] = NameObject(want)
                a[NameObject("/AS")] = NameObject(want if want in states else "/Off")
    w.set_need_appearances_writer(True)
    with open(os.path.join(OUT, "SWM_MEA_Company_Application.pdf"), "wb") as f:
        w.write(f)

# ---------------------------------------------------------------------------
# Simple document writer for the other papers
# ---------------------------------------------------------------------------
NAVY = colors.HexColor("#1b2a41"); GOLD = colors.HexColor("#a8843a")
S = {
    "t": ParagraphStyle("t", fontName="Helvetica-Bold", fontSize=17, leading=21, textColor=NAVY, spaceAfter=4),
    "st": ParagraphStyle("st", fontName="Helvetica", fontSize=9.5, leading=13, textColor=colors.HexColor("#555555"), spaceAfter=12),
    "h": ParagraphStyle("h", fontName="Helvetica-Bold", fontSize=11.5, leading=15, textColor=NAVY, spaceBefore=10, spaceAfter=4),
    "p": ParagraphStyle("p", fontName="Helvetica", fontSize=10.2, leading=14.2, spaceAfter=5),
    "li": ParagraphStyle("li", fontName="Helvetica", fontSize=10.2, leading=14.2, leftIndent=16, bulletIndent=4, spaceAfter=3),
    "small": ParagraphStyle("sm", fontName="Helvetica", fontSize=8.5, leading=11, textColor=colors.HexColor("#555555")),
}

def esc(s):
    return html.escape(s).replace("[", '<font color="#b00020"><b>[').replace("]", "]</b></font>")

def footer(c, d):
    c.saveState(); c.setFont("Helvetica", 7.5); c.setFillGray(.45)
    c.drawString(.8*inch, .5*inch, f"{SHORT} · {d.title}")
    c.drawRightString(letter[0]-.8*inch, .5*inch, f"Page {d.page}")
    c.setStrokeColor(GOLD); c.setLineWidth(1.2); c.line(.8*inch, letter[1]-.55*inch, letter[0]-.8*inch, letter[1]-.55*inch)
    c.restoreState()

def build(fname, title, subtitle, blocks):
    """blocks: list of ("h", text) | ("p", text) | ("ul", [..]) | ("table", rows) | ("sign", [names])"""
    doc = SimpleDocTemplate(os.path.join(OUT, fname), pagesize=letter, title=title,
                            leftMargin=.8*inch, rightMargin=.8*inch, topMargin=.8*inch, bottomMargin=.8*inch,
                            author=SHORT)
    E = [Paragraph(esc(title), S["t"]), Paragraph(esc(subtitle), S["st"])]
    for kind, val in blocks:
        if kind == "h": E.append(Paragraph(esc(val), S["h"]))
        elif kind == "p": E.append(Paragraph(esc(val), S["p"]))
        elif kind == "ul":
            for it in val: E.append(Paragraph(esc(it), S["li"], bulletText="•"))
        elif kind == "table":
            data = [[Paragraph(esc(str(c)), S["p"]) for c in row] for row in val]
            t = Table(data, colWidths=[2.2*inch, 4.7*inch] if len(val[0]) == 2 else None, repeatRows=1)
            t.setStyle(TableStyle([("GRID", (0,0), (-1,-1), .4, colors.HexColor("#b9b9b9")),
                                   ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#eef1f6")),
                                   ("VALIGN", (0,0), (-1,-1), "TOP")]))
            E += [t, Spacer(1, 6)]
        elif kind == "sign":
            rows = []
            for n in val:
                rows.append(KeepTogether([Spacer(1, 18),
                    Paragraph("Signature: ________________________________", S["p"]),
                    Paragraph(esc(n), S["p"]),
                    Paragraph("Date: ____________________", S["p"])]))
            E += rows
    doc.build(E, onFirstPage=footer, onLaterPages=footer)

# ---------------------------------------------------------------------------
# 2. Founder agreement
# ---------------------------------------------------------------------------
def founder():
    o = OWNER
    build("SWM_Founder_Agreement.pdf", "Founder's Agreement to Form a Limited Company",
          "Business Act, section 6(b)(iii) and 6(c)", [
        ("p", f"I, {o['mc']}, agree to form {COMPANY} as a limited company under the Business Act."),
        ("p", f"I will be the sole founder and the sole initial shareholder, holding 1,000 ordinary voting shares "
              f"(100%). I will act as the company's Chief Executive Officer and Managing Director."),
        ("p", "I confirm that the company will not accept deposits or hold client money in its own accounts, and "
              "that it will not provide financial services to others until its nonbank registration is approved "
              "under section 16 of the Financial Services Act."),
        ("p", "I agree that the bylaws attached to the application (SWM_Bylaws.pdf) bind the company."),
        ("sign", [f"{o['mc']} (Founder)"]),
        ("p", "Note: you can also post the sentence in the first paragraph yourself in the MEA application "
              "ticket. A saved message is enough under Business Act s.6(c)."),
    ])

# ---------------------------------------------------------------------------
# 3. Bylaws
# ---------------------------------------------------------------------------
def bylaws():
    o = OWNER
    B = [
        ("h", "Article 1. Name, purpose and status"),
        ("p", f"1.1 The company's name is {COMPANY} (the \"Company\"). It is a limited company under the Business Act and is not a nonprofit."),
        ("p", "1.2 The Company's purpose is to provide wealth-management, financial-planning, record-keeping and property-management services to players and businesses in the Azalea Isles, and to do anything lawful that supports that purpose."),
        ("h", "Article 2. Client money and assets (custody rule)"),
        ("p", "2.1 The Company must not accept deposits as defined in section 2(b) of the Financial Services Act and must not carry on a banking business."),
        ("p", "2.2 Client money must stay in accounts that the client owns. The Company may hold only read-only access to client accounts, granted in writing by the client."),
        ("p", "2.3 No director, officer, employee or agent of the Company may withdraw, send or transfer a client's money. Instructions to move client money are carried out by the client."),
        ("p", "2.4 Client plots stay in the client's name unless a written Plot Transfer Agreement says otherwise and the transfer keeps the Company within its plot limit under section 4(b) of the Integrated Property Regulation Act."),
        ("p", "2.5 This Article may be amended only by a shareholder resolution that states the reason, and only if the amended rule still complies with the Financial Services Act."),
        ("h", "Article 3. Shares"),
        ("p", "3.1 The Company has one class of ordinary voting shares. Each share has one vote and equal rights to dividends and to remaining assets on winding up."),
        ("p", f"3.2 The initial issue is 1,000 shares to {o['mc']}."),
        ("p", "3.3 Further shares may be issued only as permitted by section 18 of the Business Act, including the pre-emption rights in section 18(d)-(e)."),
        ("h", "Article 4. Shareholder decisions"),
        ("p", "4.1 Shareholders may decide any matter by written or saved-message resolution (Business Act s.13(d))."),
        ("p", "4.2 While there is one shareholder, that shareholder satisfies the general-meeting requirement by recording the matters considered and decisions made (Business Act s.13(b)). The record is kept with the Company's books."),
        ("p", "4.3 If there is more than one shareholder, the Business Act's default rules on meetings, notice and voting apply."),
        ("h", "Article 5. Management"),
        ("p", "5.1 While the Company's size is below $500,000 and no shareholder vote requires a board, the Company operates without a board under section 14 of the Business Act."),
        ("p", "5.2 The highest executive is the Chief Executive Officer and Managing Director, elected by the shareholders at least every three months (Business Act s.14(a)). The highest executive manages the Company and appoints and removes other executives (s.14(e))."),
        ("p", "5.3 If the office is vacant, the sole shareholder, or otherwise the shareholders by resolution, appoints an interim highest executive until an election within seven days (s.14(b))."),
        ("p", "5.4 If a board becomes required, it will have at least three individual directors (s.10(f)) and the Business Act's default rules apply."),
        ("p", "5.5 The Chief Executive Officer is also the Company's compliance officer and data-protection contact."),
        ("h", "Article 6. Conflicts of interest"),
        ("p", "6.1 An executive with a distinct financial interest in a decision must disclose it to every shareholder and must not make that decision (Business Act s.11(k))."),
        ("p", "6.2 Conflicts that could affect a client must also be disclosed to that client before the client commits (Financial Services Act s.20(j))."),
        ("h", "Article 7. Records, reports and confidentiality"),
        ("p", "7.1 The Company keeps records that support its financial reports for at least six months after each report is filed (Business Act s.20(h))."),
        ("p", "7.2 The Company publishes and files its monthly report with the MEA by the end of the 7th day of the next month (s.20(a)), files its nonbank monthly report (FSA s.11(f)), and pays tax of 10% of quarterly net income (FSA s.11(k))."),
        ("p", "7.3 Client financial data is confidential and is disclosed only as the Financial Services Act section 21 permits. An improper exposure is reported to the Bank of Azalea and the MEA within 24 hours of the Company learning of it."),
        ("h", "Article 8. Dividends"),
        ("p", "8.1 A dividend may be paid only after a reasonable assessment that the Company can still pay its debts as they come due (Business Act s.12(f))."),
        ("h", "Article 9. Amendments and winding up"),
        ("p", "9.1 These bylaws may be amended by shareholder resolution under section 13(h) of the Business Act, subject to Article 2.5."),
        ("p", "9.2 On winding up, after paying debts and winding-up costs, the Company returns any client documents and records to the clients concerned and distributes remaining assets to shareholders in proportion to their shares."),
        ("h", "Article 10. Default rules"),
        ("p", "10.1 Where these bylaws are silent, the Business Act's default rules and any MEA additions in effect at incorporation apply."),
        ("sign", [f"{o['mc']}, sole founder and shareholder"]),
    ]
    build("SWM_Bylaws.pdf", f"Bylaws of {COMPANY}", f"Adopted {o['date']} · Submitted with the MEA application (Business Act s.6(b)(iv))", B)

# ---------------------------------------------------------------------------
# 4. Nonbank registration (FSA s.16)
# ---------------------------------------------------------------------------
def nonbank():
    o = OWNER
    build("SWM_Nonbank_Registration_Application.pdf", "Application for Registration as a Nonbank Financial Operator",
          "Financial Services Act, section 16 · To the Ministry of Economic Affairs", [
        ("h", "1. Operator"),
        ("table", [["Item", "Details"],
                   ["Operator name", COMPANY],
                   ["Legal status", "Registered limited company (application under Business Act s.6 filed together with this one; registration to take effect on incorporation)"],
                   ["Owners", f"{o['mc']}: 100% of shares and voting power"],
                   ["Management", f"{o['mc']}: Chief Executive Officer, Managing Director and compliance officer"],
                   ["Contact for notices", f"{o['mc']} · in-game /mail" + (f" · Discord {o['discord']}" if o['discord'] else "")],
                   ["Where products are offered (FSA s.11(d))", "Company Discord server and website [LINK WHEN LIVE]"]]),
        ("h", "2. Proposed services"),
        ("ul", ["Wealth-management and financial-planning advice to individuals and businesses.",
                "Record-keeping: holdings, income and expense ledgers, tax estimates and client statements.",
                "Property management as the client's agent: leasing client-owned plots, tenant records, upkeep tracking.",
                "Preparing contracts and documents for clients to sign.",
                "No deposit-taking, no lending, no exchange or payment services, no investment funds or securities issued by the company."]),
        ("h", "3. Custody model: how client money is protected"),
        ("ul", ["Client money stays in accounts the client owns, usually a sub-account of the client's own corporation.",
                "The Company receives read-only access only (CityRP OAuth read scopes, granted in writing). It cannot withdraw, send or transfer client money.",
                "Client plots stay in the client's name. The Company acts as managing agent under a written Property Management Agreement.",
                "Fees are invoiced and paid by the client. Nothing is debited automatically.",
                "The custody rule is written into the Company's bylaws (Article 2)."]),
        ("h", "4. Consumer protection and privacy"),
        ("ul", ["Every client receives a Fee Schedule and Disclosure Statement before signing (FSA s.20(d), (g)).",
                "Contracts are in plain language and checked against the Modern Contracts Act.",
                "Complaints process: decision or substantive update within 7 days, final response within 30 days (FSA s.20(k)).",
                "Client data is used only to provide the service, kept private, and any exposure is reported to the BoA and MEA within 24 hours (FSA s.21).",
                "Conflicts of interest are disclosed to the client before they commit (FSA s.20(j))."]),
        ("h", "5. Reporting and tax"),
        ("ul", ["Monthly nonbank report to the MEA in the format the MEA publishes (FSA s.11(f)).",
                "Monthly company report by the 7th (Business Act s.20).",
                "Tax of 10% on net income each quarter (FSA s.11(k)).",
                "Notice to the MEA and BoA within 24 hours of any serious financial difficulty (FSA s.12(a)).",
                "Material changes to this registration notified within 7 days (FSA s.16(d))."]),
        ("h", "6. Financial position"),
        ("p", f"Starting capital: ${money(o['starting_cash'])} paid in by the founder. No debts. The Company holds no client money, so it has no customer balances to back."),
        ("h", "7. Declaration"),
        ("p", "I confirm that the information in this application is accurate and complete to the best of my knowledge, and that the Company will meet any financial or operational requirements set by the Bank of Azalea."),
        ("sign", [f"{o['mc']}, for {COMPANY}"]),
    ])

# ---------------------------------------------------------------------------
# 5. Client disclosures, complaints, privacy
# ---------------------------------------------------------------------------
def disclosures():
    build("SWM_Client_Disclosures.pdf", "Client Disclosure, Complaints Procedure and Privacy Policy",
          "Financial Services Act, sections 20 and 21 · Given to every client before they sign", [
        ("h", "1. Who we are"),
        ("p", f"{COMPANY} is a wealth-management company registered with the Ministry of Economic Affairs. "
              "We are not a bank. We do not accept deposits, and your money is not covered by the Deposit Protection Fund because we never hold it."),
        ("h", "2. Your money stays yours"),
        ("ul", ["Your money stays in an account you own. We get read-only access, which you can withdraw at any time.",
                "We cannot withdraw, send or transfer your money. You carry out any payment or trade yourself.",
                "Your plots stay in your name unless you sign a separate Plot Transfer Agreement."]),
        ("h", "3. Fees"),
        ("p", "Our fees are set out in your Fee Schedule, attached to your agreement. We invoice you; we never take payment from your account. "
              "We will not raise a fee during your agreement without your written consent, and if you don't agree you may end the agreement."),
        ("h", "4. Risks"),
        ("ul", ["Investments can lose value, including the money you put in (your principal). Past results do not guarantee future results.",
                "Taxes apply to balances, plots, sales and sub-account transactions under the Taxation Act. Tax law can change.",
                "Rental income depends on tenants paying. Evictions are decided by the Ministry of Urban Development.",
                "Our tax and income figures are estimates prepared for planning."]),
        ("h", "5. Conflicts of interest"),
        ("p", "If we, or anyone close to us, have a financial interest in something we recommend, we tell you before you decide (FSA s.20(j))."),
        ("h", "6. Complaints"),
        ("ul", ["Send your complaint to the Company on Discord or in game. We log it the same day.",
                "Within 7 days we give you a decision or a substantive update.",
                "Within 30 days we give you a final response in writing.",
                "You may go to the District Court at any time. Nothing in our contracts requires arbitration or mediation first."]),
        ("h", "7. Privacy"),
        ("ul", ["We collect only what we need: your username, contact, holdings, income records, plots and tenancies.",
                "We use it only to provide your service and meet the law. We never sell it.",
                "We share it only with you, with the MEA or the Bank of Azalea when the law requires it, under a court order, or as section 21 of the Financial Services Act permits.",
                "If your data is exposed, we report it to the Bank of Azalea and the MEA within 24 hours and tell you.",
                "Ask us at any time for a copy of the data we hold about you."]),
    ])

# ---------------------------------------------------------------------------
# 6. Checklist / cover
# ---------------------------------------------------------------------------
def checklist():
    o = OWNER
    missing = [k for k in ("mc",) if o[k].startswith("[")]
    build("SWM_Filing_Checklist.pdf", "MEA Filing Checklist", f"{COMPANY} · prepared {o['date']}", [
        ("h", "Fill in before filing (marked in red in every document)"),
        ("ul", [f"Your Minecraft username {'(still missing)' if 'mc' in missing else '(done)'}",
                f"Discord username (optional; notices go by in-game /mail) {'(added)' if o['discord'] else '(not given)'}",
                f"Starting cash you will pay into the company: {'(still missing)' if o['starting_cash'] is None else '$'+money(o['starting_cash'])}",
                "Whether an in-game company already exists (Part 2 of the form)",
                "Date and time of the $1,000 fee payment, and the screenshot file name",
                "Tick the confirmation box in Part 13 of the form yourself"]),
        ("h", "Step 1: Limited company application (Business Act s.6)"),
        ("ul", ["Open an MEA application ticket.",
                "Pay the $1,000 filing fee in game to the business MEA and screenshot it (save as SWM_Fee_Payment.png).",
                "Upload: SWM_MEA_Company_Application.pdf, SWM_Founder_Agreement.pdf (or post the founder sentence yourself), SWM_Bylaws.pdf, SWM_Fee_Payment.png.",
                "The MEA must list missing items within 72 hours and decide within 7 days of a complete application.",
                "If denied: $100 is kept and $900 refunded; you can appeal to the Bank of Azalea."]),
        ("h", "Step 2: Nonbank registration (Financial Services Act s.16)"),
        ("ul", ["Required before offering services to clients.",
                "Upload SWM_Nonbank_Registration_Application.pdf and SWM_Client_Disclosures.pdf. You can file it in the same ticket or right after incorporation, as the MEA prefers.",
                "Ask the MEA whether the Bank of Azalea has set any registration requirements (FSA s.16(c))."]),
        ("h", "After approval"),
        ("ul", ["Within 72 hours: create the in-game company (e.g. SafranWM), then send its name to the MEA within 72 hours (BA s.6(j)).",
                "By the 7th of each month: publish and file the monthly report with a shareholder list (BA s.20).",
                "Each month: nonbank report to the MEA (FSA s.11(f)).",
                "Each quarter: pay 10% of net income (FSA s.11(k)).",
                "Every 3 months: record your re-election as highest executive (BA s.14(a)).",
                "Within 7 days: tell the MEA about changes to management or registration details."]),
        ("h", "Files in this packet"),
        ("table", [["File", "What it is"],
                   ["SWM_MEA_Company_Application.pdf", "The MEA's own form, filled in"],
                   ["SWM_Founder_Agreement.pdf", "Founder's written agreement (s.6(b)(iii))"],
                   ["SWM_Bylaws.pdf", "Bylaws, including the custody rule"],
                   ["SWM_Nonbank_Registration_Application.pdf", "FSA s.16 registration"],
                   ["SWM_Client_Disclosures.pdf", "Disclosures, complaints and privacy (FSA s.20-21)"]]),
    ])

if __name__ == "__main__":
    fill_form(); founder(); bylaws(); nonbank(); disclosures(); checklist()
    print("Built packet in", OUT)
