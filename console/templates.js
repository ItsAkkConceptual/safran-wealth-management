/* Safran Wealth Management: document templates.
   Every agreement is checked against docs/compliance/MCA_CHECKLIST.md.
   Placeholders: {field}. Firm fields come from Settings: {firm}, {owner}, {discord}.
   Client fields come from the chosen client: {client}, {client_discord}. */
window.SWM_TEMPLATES = (() => {
  const COMMON = [
    ["Our duties to your money", "{firm} never holds, withdraws, sends or transfers your money. Your money stays in accounts you own. Any payment, trade or transfer is carried out by you. {firm} is not a bank and does not accept deposits."],
    ["Binding agreement", "This agreement is made by offer and acceptance, each party gives something of value to the other, and both parties intend to be bound. It is accepted when both parties sign, or post a saved message stating that they accept it. Silence is not acceptance."],
    ["Who signs", "{firm} signs through {owner}, who acts for the company and is not personally a party to this agreement."],
    ["Changes", "This agreement changes only with the written or saved-message assent of every party whose rights or duties the change affects. {firm} will not change the service or its fees on its own."],
    ["Ending this agreement", "Either party may end this agreement for any reason by giving 7 days' notice. Either party may end it at once if the other party commits a material breach. When it ends, the parties settle work done and payments received, and {firm} returns any fee paid in advance for services not yet provided."],
    ["Inactivity", "If a party is inactive and this blocks performance for a period that materially affects this agreement, the other party may end the affected duties by notice after reasonable attempts to make contact. Notice to a party who has become legally deceased goes to their estate representative if one is serving."],
    ["Notices", "Notices are sent by in-game /mail or Discord direct message to the usernames on this agreement, and take effect when sent. Each party keeps their contact details current."],
    ["Disputes", "Either party may take a dispute to the District Court at any time. Nothing in this agreement requires arbitration, mediation or any other step before going to court, prevents either party from joining a class action, waives any right given by law, or limits liability for a breach. Filing periods are those set by law."],
    ["Complaints", "Complaints go to {owner} on Discord or in game. {firm} gives a decision or substantive update within 7 days and a final written response within 30 days."],
    ["Privacy", "{firm} uses the client's information only to provide this service and meet the law, never sells it, shares it only as section 21 of the Financial Services Act permits, and reports any exposure to the Bank of Azalea and the Ministry of Economic Affairs within 24 hours."],
    ["If a term fails", "If any term of this agreement is unenforceable, the rest of the agreement continues to apply as long as it can still operate without that term."],
    ["Governing law", "This agreement is governed by the laws of the Azalea Isles, including the Modern Contracts Act and the Financial Services Act."],
  ];
  const T = {
    client_agreement: {
      name: "Wealth Management Client Agreement", kind: "agreement",
      fields: [["start", "Start date", "date"], ["services", "Services", "textarea", "Financial planning; record-keeping of holdings, income and expenses; tax estimates; monthly statements; property management as agent where a separate Property Management Agreement is signed."], ["fee", "Fee", "text", "As set out in the attached Fee Schedule"], ["accounts", "Client accounts (owned by the client)", "textarea", ""], ["risk", "Risk profile", "text", "Balanced"]],
      body: [
        ["Parties", "This agreement is between {firm} (\"the Firm\") and {client} (\"the Client\"), Discord {client_discord}, and starts on {start}."],
        ["Services", "The Firm will provide: {services}"],
        ["Client accounts", "The Client's money is kept in these accounts, which the Client owns: {accounts}. The Client may grant the Firm read-only access by signing a Read-Only Account Access Authorization, and may withdraw that access at any time."],
        ["Risk profile and advice", "The Client's agreed risk profile is: {risk}. Advice is based on information the Client provides. Investments can lose value, including the money put in. Tax and income figures are estimates for planning."],
        ["Fees", "{fee}. The Firm invoices the Client; it never takes payment from the Client's accounts. Fees cannot rise during this agreement without the Client's written consent."],
        ["Conflicts of interest", "The Firm will tell the Client about any financial interest it or anyone close to it has in a recommendation before the Client decides."],
        ["Client's duties", "The Client gives accurate information, tells the Firm of material changes, and carries out any transaction they choose to make."],
      ], common: true, sign: true },
    fee_schedule: {
      name: "Fee Schedule and Disclosure Statement", kind: "agreement",
      fields: [["mgmt_fee", "Management fee", "text", "1% of assets under management per month"], ["flat_fee", "Flat fees", "textarea", "Property management: 5% of rent collected by the Client\nDocument preparation: $250 per contract"], ["billing", "Billing", "text", "Invoiced monthly, payable within 7 days of the invoice"]],
      body: [
        ["Who we are", "{firm} is a wealth-management company. It is not a bank, does not accept deposits, and never holds the Client's money."],
        ["Fees", "Management fee: {mgmt_fee}.\n{flat_fee}\nBilling: {billing}. There are no other charges."],
        ["Taxes the Client may pay", "Under the Taxation Act: weekly balance tax on personal and business balances, daily property tax by plot count, 2% sales tax on chest-shop sales, and 0.75% on each sub-account transaction. Withdrawals from checking and savings accounts carry 0.25% under the Financial Services Act."],
        ["Risks", "Investments can lose value, including the money put in. Past results do not guarantee future results. Rental income depends on tenants paying. Tax law can change."],
        ["Complaints", "Decision or update within 7 days, final response within 30 days. The Client may go to the District Court at any time."],
      ], common: false, sign: true },
    ips: {
      name: "Investment Policy Statement", kind: "agreement",
      fields: [["goals", "Goals", "textarea", "Grow savings while keeping enough cash for 3 months of plot upkeep and taxes."], ["horizon", "Time horizon", "text", "12 months"], ["risk", "Risk profile", "text", "Balanced"], ["limits", "Limits", "textarea", "No single company's shares above 25% of holdings. Keep at least $10,000 in cash."], ["review", "Review", "text", "Every month, with the statement"]],
      body: [
        ["Purpose", "This statement records how {client}'s wealth will be managed. It guides advice from {firm}; it does not give the Firm power to move the Client's money."],
        ["Goals", "{goals}"], ["Time horizon", "{horizon}"], ["Risk profile", "{risk}"], ["Limits", "{limits}"], ["Review", "{review}"],
      ], common: false, sign: true },
    readonly_access: {
      name: "Read-Only Account Access Authorization", kind: "agreement",
      fields: [["accounts", "Accounts covered", "textarea", ""], ["scopes", "Access granted", "text", "Read-only CityRP OAuth scopes (view balances, transactions, plots)"], ["start", "Start date", "date"]],
      body: [
        ["Authorization", "From {start}, {client} gives {firm} read-only access to these accounts, which the Client owns: {accounts}."],
        ["What the access allows", "{scopes}. The Firm may view balances, transactions, shares and plots. It may not withdraw, send, transfer, trade or change anything."],
        ["Withdrawing access", "The Client may withdraw this access at any time by revoking the app authorization and telling the Firm. Withdrawing access does not end the Client Agreement by itself."],
      ], common: true, sign: true },
    property_mgmt: {
      name: "Property Management Agreement", kind: "agreement",
      fields: [["plots", "Plots managed (stay in the Client's name)", "textarea", ""], ["start", "Start date", "date"], ["duties", "Firm's duties", "textarea", "Find and vet tenants; prepare leases for the Client to sign; keep rent and tenant records; track upkeep, taxes and lease dates; handle MUD rental cases as the Client's agent."], ["fee", "Fee", "text", "5% of rent collected by the Client, invoiced monthly"], ["approval", "Decisions needing the Client's approval", "textarea", "Signing or ending any lease; any change to a building; any eviction application; any spending over $500."]],
      body: [
        ["Appointment", "From {start}, {client} appoints {firm} as managing agent for these plots: {plots}. The plots stay in the Client's name."],
        ["Firm's duties", "{duties}"],
        ["Client's approval", "The Firm must get the Client's approval before: {approval}"],
        ["Rent", "Tenants pay rent directly to the Client. The Firm never receives or holds rent."],
        ["Tenants' rights", "The Firm follows the Rental Regulations Act: no change to a rented region without the tenant's consent, rules posted where tenants can see them, rentals kept accessible, and evictions only through the Ministry of Urban Development."],
        ["Fee", "{fee}."],
      ], common: true, sign: true },
    lease: {
      name: "Lease Agreement", kind: "agreement",
      fields: [["tenant", "Tenant (Minecraft username)", "text", ""], ["tenant_discord", "Tenant Discord", "text", ""], ["plot", "Plot", "text", ""], ["use", "Use", "text", "Residential"], ["rent", "Rent ($ per period)", "number", "1500"], ["period", "Rental period", "text", "7 days"], ["start", "Start date", "date"], ["term", "Term", "text", "Rolling, period to period"], ["rules", "House rules (posted on the plot)", "textarea", "No griefing or changes to the build without written permission. Keep entrances clear."]],
      body: [
        ["Parties", "Landlord: {client}. Tenant: {tenant} (Discord {tenant_discord}). {firm} prepared this lease as the Landlord's agent and is not a party to it."],
        ["Property", "The Landlord rents the Tenant the plot {plot} for {use} use from {start}. Term: {term}."],
        ["Rent", "${rent} per {period}, paid by the Tenant directly to the Landlord in advance of each period."],
        ["Tenant protections", "The Landlord will not obstruct, destroy or change the rented region without the Tenant's consent. The rules below are posted visibly on the plot. The rental stays physically accessible during a power outage."],
        ["Rules", "{rules}"],
        ["Ending the lease", "The Landlord may give 30 days' notice to vacate. If so, the Landlord refunds the remaining paid rent plus one extra rental period's rent. The Tenant may end the lease by giving notice before the next period starts; rent already paid for the current period is not refunded unless the Landlord agrees."],
        ["Eviction", "Eviction is only through the Ministry of Urban Development, for just cause: legal death, rule violations, destruction of property, failure to vacate or failure to pay rent."],
      ], common: false, extra: ["Notices", "Disputes", "If a term fails", "Governing law"], sign: true, sign_as: ["Landlord: {client}", "Tenant: {tenant}"] },
    notice_vacate: {
      name: "30-Day Notice to Vacate", kind: "notice",
      fields: [["tenant", "Tenant", "text", ""], ["plot", "Plot", "text", ""], ["notice_date", "Date of notice", "date"], ["vacate_by", "Vacate by (30 days later)", "date"], ["refund", "Refund ($): remaining paid rent + one period", "number", ""]],
      body: [
        ["Notice", "{client}, landlord of plot {plot}, gives {tenant} notice to vacate under section 5 of the Rental Regulations Act."],
        ["Date", "This notice is given on {notice_date}. The Tenant must vacate before the end of {vacate_by}."],
        ["Refund", "The Landlord will refund ${refund}: the remaining paid rent plus one extra rental period's rent."],
        ["After the deadline", "A tenant still occupying the plot after the notice period may be evicted through the Ministry of Urban Development."],
      ], common: false, sign: true, sign_as: ["Landlord: {client}"] },
    plot_transfer: {
      name: "Plot Transfer Agreement", kind: "agreement",
      fields: [["plot", "Plot", "text", ""], ["from", "Transferor", "text", ""], ["to", "Transferee", "text", ""], ["price", "Price ($, 0 if none)", "number", "0"], ["liens", "Registered liens on the plot", "textarea", "None"], ["date", "Transfer date", "date"]],
      body: [
        ["Transfer", "{from} transfers plot {plot} to {to} on {date} for ${price}."],
        ["Liens", "Registered liens: {liens}. A registered lien stays with the plot when ownership changes (Plot Liens Act s.3(b)). If there are liens, the transferee confirms they have seen the lien registry entries."],
        ["Plot limits", "The transferee confirms the transfer keeps them within the plot limits of section 4 of the Integrated Property Regulation Act (12 plots for a citizen; 3, 6 or 9 for a Tier 1, 2 or 3 limited company)."],
        ["Recording", "The parties will ask the Ministry of Urban Development to record the transfer, and notify the MEA where the Plot Liens Act requires."],
      ], common: true, sign: true, sign_as: ["Transferor: {from}", "Transferee: {to}"] },
    business_services: {
      name: "Business Services Agreement", kind: "agreement",
      fields: [["company", "Client company (registered name)", "text", ""], ["rep", "Company representative", "text", ""], ["start", "Start date", "date"], ["services", "Services", "textarea", "Monthly MEA financial report preparation; bookkeeping of income and expenses; tax estimates; cash-flow planning."], ["fee", "Fee", "text", "$1,500 per month, invoiced monthly"]],
      body: [
        ["Parties", "This agreement is between {firm} and {company}, acting through {rep}, who confirms they are authorized to sign for it. It starts on {start}."],
        ["Services", "{services}"],
        ["Company's money", "The company's money stays in the company's own accounts. The Firm may be given read-only access in writing."],
        ["Company's responsibility", "The company remains responsible for filing its reports and paying its taxes. The Firm prepares documents for the company to review, approve and file."],
        ["Fee", "{fee}."],
      ], common: true, sign: true, sign_as: ["For {company}: {rep}"] },
    termination: {
      name: "Notice of Termination", kind: "notice",
      fields: [["agreement", "Agreement being ended", "text", "Wealth Management Client Agreement"], ["signed", "Date it was signed", "date"], ["reason", "Reason", "textarea", "Notice under the 7-day termination clause; no breach alleged."], ["effective", "Effective date", "date"]],
      body: [
        ["Notice", "This notice ends the {agreement} between {firm} and {client} dated {signed}, with effect from {effective}."],
        ["Reason and affected duties", "{reason}"],
        ["Settling up", "Work performed and payments received will be settled, and any fee paid in advance for services not provided will be refunded (Modern Contracts Act s.6(c), (g)). The Firm will return or delete the Client's records on request, except where the law requires them to be kept."],
      ], common: false, sign: true, sign_as: ["Sent by: ____________________"] },
    complaint_response: {
      name: "Complaint Response", kind: "notice",
      fields: [["received", "Complaint received", "date"], ["summary", "Complaint", "textarea", ""], ["response", "Our response", "textarea", ""], ["stage", "Stage", "text", "Final response"]],
      body: [
        ["Your complaint", "Received {received}: {summary}"],
        ["{stage}", "{response}"],
        ["Your options", "If you are not satisfied, you may take the matter to the District Court at any time."],
      ], common: false, sign: true, sign_as: ["{owner}, for {firm}"] },
    kyc: {
      name: "Client Profile and Risk Questionnaire", kind: "notice",
      fields: [["legal_name", "Registered legal name (if any)", "text", ""], ["citizen", "Registered citizen of the Azalea Isles?", "text", "Yes"], ["income", "Main income sources", "textarea", "Rent from 2 plots; company dividends"], ["assets", "Assets (accounts, shares, plots)", "textarea", ""], ["debts", "Debts, loans and registered liens", "textarea", "None"], ["goals", "Goals", "textarea", ""], ["horizon", "When will you need the money?", "text", "More than 12 months"], ["cash_need", "Cash you must keep available ($)", "number", "10000"], ["drop", "If your investments fell 20% in a month, you would", "text", "Wait and review"], ["experience", "Investing experience", "text", "Some"], ["risk", "Resulting risk profile", "text", "Balanced"], ["conflicts", "Your links to companies we might recommend", "textarea", "None"]],
      body: [
        ["About you", "Client: {client}. Discord: {client_discord}. Registered legal name: {legal_name}. Registered citizen: {citizen}."],
        ["Income", "{income}"], ["Assets", "{assets}"], ["Debts and liens", "{debts}"],
        ["Goals and time horizon", "{goals}\nTime horizon: {horizon}. Cash to keep available: ${cash_need}."],
        ["Attitude to risk", "If investments fell 20% in a month: {drop}. Experience: {experience}. Agreed risk profile: {risk}."],
        ["Possible conflicts", "{conflicts}"],
        ["Use of this information", "{firm} uses this information only to advise you and to meet the law (Financial Services Act s.21). Tell us when anything changes. You can ask for a copy at any time."],
      ], common: false, sign: true, sign_as: ["Client: {client}", "For {firm}: {owner}"] },
    onboarding: {
      name: "Client Onboarding Checklist", kind: "notice",
      fields: [["date", "Date started", "date"], ["notes", "Notes", "textarea", ""]],
      body: [
        ["Client", "{client}, started {date}."],
        ["Before signing", "[ ] MEA registration of the firm is approved (company + nonbank)\n[ ] Client Disclosure, Complaints and Privacy statement given\n[ ] Fee Schedule and Disclosure Statement given and explained\n[ ] Client Profile and Risk Questionnaire completed\n[ ] Conflicts of interest checked and disclosed"],
        ["Signing", "[ ] Wealth Management Client Agreement signed by both parties\n[ ] Investment Policy Statement agreed\n[ ] Read-Only Account Access Authorization signed, and app access granted with read scopes only\n[ ] Property Management Agreement signed (only if we manage plots)"],
        ["Setting up", "[ ] Client's own account or sub-account confirmed (owned by the client, never by the firm)\n[ ] Accounts, holdings and plots recorded in the console\n[ ] Tenants and leases recorded, house rules posted on each plot\n[ ] First invoice date and statement date set"],
        ["Notes", "{notes}"],
      ], common: false, sign: true, sign_as: ["Checked by {owner}, for {firm}"] },
  };
  return { COMMON, T };
})();
