# Deploying the Public Website (`site/`) to GitHub Pages

The `site/` folder is pure static HTML, CSS, and JS with zero build step and zero client data.

## Before Publishing
1. Claude reviews all copy in `site/*.html` against `docs/compliance/SITE_COPY_RULES.md`.
2. Owner fills in the two contact placeholders in `site/contact.html` (Discord link and Minecraft username).
3. Once MEA approves registration and fees are set, update the status bar across `site/*.html` and add the approved Fee Schedule to `site/fees.html`.

## Option 1 — GitHub Pages via GitHub Actions (Recommended)
Add `.github/workflows/pages.yml` on `main` using `actions/upload-pages-artifact` with `path: ./site` and `actions/deploy-pages`, then enable **Settings → Pages → Source: GitHub Actions**.

Live URL will be:
`https://itsakkconceptual.github.io/safran-wealth-management/`

## Option 2 — Cloudflare Pages (Free)
Connect `ItsAkkConceptual/safran-wealth-management`, set **Build command** to empty and **Build output directory** to `site`.
