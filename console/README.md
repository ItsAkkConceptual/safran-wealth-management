# SWM Console (source)

The owner's private back office. **Live copy:** a Claude-hosted app (private to the
owner; link in the owner's Claude chat). This folder is the source, kept for git
history and review.

- `index.html`: layout and styles
- `app.js`: data, views, tax maths, PDF generation (jsPDF from cdnjs)
- `templates.js`: contract and notice templates (also in `docs/templates/`), checked
  against `docs/compliance/MCA_CHECKLIST.md`

Data lives in the app's own database with owner-only read and write rules
(collections `swm_clients`, `swm_accounts`, `swm_holdings`, `swm_plots`,
`swm_tenants`, `swm_ledger`, `swm_docs`, `swm_invoices`, `swm_complaints`,
`swm_incidents`, and the doc `swm_settings/firm`). Shapes follow SPEC §9, plus
`tenants.paid_through`, `plots.distance`, `plots.held_by`, `plots.upkeep_late`,
`ledger.type` (`income`|`expense`, amount always positive).

**Import (Settings → Import):** accepts the sync export as-is (`meta`, `accounts`,
`plots`, `ledger_entries`). It maps `meta.mc_username` to a console client (creating
a prospect if missing), converts signed ledger amounts to income/expense, skips
`holdings` of type `cash`/`plot` (already counted as accounts and plots), and keeps
owner-set fields (managed, held_by, notes, …) on re-import.

**Never:** money-moving buttons or CityRP write calls. Changes go through Claude, or a
PR the owner approves.
