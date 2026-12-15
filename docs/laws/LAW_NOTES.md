# Law notes for Safran Wealth Management

Working notes, not legal advice. Always check the full text in this folder (and
the live page on cityrp.org) before relying on a rule. Sections are cited as
"FSA s.6(a)" and so on.

Abbreviations: **FSA** Financial Services Act · **ABSA** Azalea Banking and Solvency Act ·
**BA** Business Act · **BDRA** Bankruptcy and Debt Relief Act · **PLA** Plot Liens Act ·
**MEA** Ministry of Economic Affairs · **BoA** Bank of Azalea.

## 1. What kind of institution is this? (decides almost everything)

- **Bank** (takes deposits from the public): needs a **banking license**, and only a
  registered limited company can hold one (FSA s.3(a)). Monthly MEA report by the 7th
  (FSA s.6(a)). Lawyer required above $100,000 in deposits (FSA s.6(b)).
  Automatically in the Deposit Protection Fund and pays premiums (ABSA s.4(d)–(f)).
- **Nonbank financial institution** (investment bank, exchange, payment provider, or
  anyone providing financial services to others, FSA s.2(l)): needs **MEA
  registration** before operating, and must be a limited company or another entity
  with legal personality (FSA s.16(a)). Monthly report to the MEA (FSA s.11(f)).
  A wealth manager offering investment accounts or funds most likely falls here.
- **Investment bank** specifically: may offer loans, investment accounts or funds,
  ETFs and bonds (FSA s.11(b)). Must **not** offer normal deposit accounts, and must
  keep the public aware it is not a commercial bank (FSA s.11(a)). New products need
  BoA approval (FSA s.11(c)). May use "investment bank" in its name only if it makes
  clear it takes no deposits (FSA s.3(o)).
- Using the word **"bank"** without a banking license is prohibited (FSA s.3(o)).
  Unlicensed deposit-taking is a felony (ABSA s.16, adding NCCA s.9(k)).

## 2. Forming the company (BA)

- Apply to the MEA with name, purpose, founders' written agreement, shareholders,
  managers or directors, a notice contact and an initial balance sheet (BA s.6(b)).
- **$1,000 fee.** On denial the MEA keeps $100 and refunds $900 (BA s.6(d), (f)).
  The MEA must decide within 7 days of a complete application (BA s.6(e)).
- Create the in-game company within 72 hours of incorporation if none exists (BA s.6(j)).
- Share issues need a ²⁄₃ vote, with existing holders offered new shares first
  (BA s.18(c)–(e)). Notify the MEA 24 hours before anyone crosses 50% (BA s.18(f)).

## 3. Ongoing duties

- **Company report:** monthly, published and filed with the MEA by the 7th. It covers
  income, expenses, profit or loss, assets and liabilities, plus a shareholder list
  (BA s.20). Reporting tier depends on size: under $100K is tier 1, $100K–$250K is
  tier 2, $250K+ is tier 3 (BA s.19). Size is the largest of value, gross assets and
  value handled over 90 days (BA s.9).
- **Financial institution report:** also monthly to the MEA (FSA s.6 for banks,
  s.11(f) for nonbanks). One report may cover more than one duty where the Act allows.
- **Tax:** financial institutions pay **10% of net income per quarter** and are exempt
  from normal business tax rates (FSA s.11(h), (k)). Mistakes earn a warning first,
  then fines (FSA s.12(e)). Withdrawals from checking and savings are taxed 0.25%
  (FSA s.11(j)), which affects banks.
- **Fines:** missing required information costs **$500/day** after a 7-day notice. Not
  cooperating with an audit costs **$1,000/day** (FSA s.12(b), (c)).
- **Financial difficulty:** a nonbank must notify the MEA and BoA **within 24 hours**
  of a director or manager knowing about it (FSA s.12(a)). Failing to is a felony
  (ABSA s.16, NCCA s.9(l)).
- **Data exposure:** report improper exposure of customer financial data to the BoA
  and MEA within 24 hours (FSA s.21; NCCA s.9(m), $500 per day late).
- **Consumers:** plain-language contracts. Before any agreement, disclose all fees,
  charges and rates, and the risks of investment products, including possible loss of
  principal. Have a complaints process with a decision or update within 7 days and a
  final response within 30 (FSA s.20).
- **Changes of control:** BoA approval is needed before anyone acquires control of
  a nonbank through a private deal (FSA s.17).
- **Plots:** a plot taken in a customer default may be held over the plot cap for up
  to 2 months (FSA s.11(e)).

## 4. Lending against plots (PLA)

- A lien needs a written agreement naming owner, debtor, creditor, plot, obligation
  and **maximum amount** (PLA s.2(d)). It is enforceable only after the MEA registers it
  (PLA s.2(h)). Liens are paid in registration order (PLA s.3(a)) and stay with the plot
  when ownership changes (PLA s.3(b)).
- No self-help seizure. A right to take a plot on default works only through a
  court foreclosure (PLA s.2(m), s.4).

## 5. If things go wrong (BDRA, ABSA)

- In bankruptcy, payment order is: plot liens (from their plot), then administration
  costs, then government debts, then depositors and exchange or payment-provider
  customer balances, then other secured claims, then unsecured claims (BDRA s.3(d)).
- The MEA can ask the court for control of a struggling institution, and in an
  emergency can take control for up to 72 hours before the court rules (ABSA s.9). The
  court can pause payments, convert debt to shares, force a sale, or liquidate
  (ABSA s.10–15).

## 6. Pending changes to watch (as of 2026-12-15)

- **Balance Tax Relief Amendment Act** (in debate): personal and business balances up
  to $60,000 would become tax-free, with lower brackets above. Takes effect only if the
  LVT bill passes.
- **Land Value Tax Amendment Act** (in debate): replaces the per-plot tax with a
  land value tax and removes the 12-plot cap.
- **Estates and Requisition Act** (draft, Multiman155): banks and financial institutions
  would have to report a dead player's accounts within 7 days (up to $500/day late,
  up to $10,000 for hiding them) and transfer funds when the MEA directs.

## 7. Contracts: Modern Contracts Act (cityrp.org bills/xf4019)

- A contract forms with offer, acceptance and consideration, plus intent to be bound.
  Acceptance can be spoken, written or by conduct, but silence never counts (s.3(a)–(b)).
- A company signs through an authorized person, who isn't personally liable if the
  other side knows who they act for (s.3(f)).
- Void terms: anything keeping disputes out of court (s.3(e)), unconscionable terms
  including a long list of "per se" ones (s.4(e)), any liability cap (s.7(d)),
  liquidated damages that aren't a reasonable estimate (s.7(c)), and changes to the
  filing period (s.8(a)). The full list is in `docs/compliance/MCA_CHECKLIST.md`.
- Material breach lets the other side end future duties (s.6(a)). Inactivity or
  legal death allows ending duties by notice (s.6(f)).

## 8. Tax: Taxation Act (cityrp.org bills/xf2394)

- Personal and business **balance tax every 7 days**: under $6,000 is 0%; then 1%
  ($6k–50k), 1.5% (to 150k), 2% (to 299,999), 2.5% (300k–499,999), 3% (500k–1M),
  4% ($1M–10M) (s.4–5).
- **Property tax daily by plot count**: 1 plot $0, 2 $15, 3 $20, 4 $40, 5 $50, 6 $60,
  7 $80, 8 $90, 9 $110, 10 $150, 11 $160, 12 $180, 13 $200, 14 $230, 15 $260, 16 $290,
  17 $310, 18 $340, 19 $370, 20 $400, over 20 $600 (s.6). (The pending LVT bill would
  replace this.)
- **Sales tax** 2% on chest-shop sales (s.7). **Bank tax: 0.75% on each sub-account
  transaction** (s.8). Withdrawals from checking and savings: 0.25% (FSA s.11(j)).

## 9. Real estate and tenants

- Integrated Property Regulation Act s.4: a citizen may own **12 plots**. A limited
  company may own **3 / 6 / 9 plots at Tier 1 / 2 / 3**. Only two estates may be
  undeveloped at once. s.5: at most 3 government rentals per citizen; private rentals
  unlimited.
- Rental Regulations Act: a landlord may not change a rented region without the
  tenant's consent; rules must be posted visibly; rentals must stay accessible.
  Evictions only through MUD, for legal death, rule violations, destruction, failure
  to vacate or non-payment, and MUD decides within 72 hours. Lying to MUD to get an
  eviction costs 5× the full period's rent. A **30-day notice to vacate** requires a
  refund of the remaining paid rent **plus one extra rental period**.
