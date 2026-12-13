# New-owner walkthrough: friction report

Date: 14 December 2026. Build: Phase 12 (before and after the fixes in this phase).

## How it was tested

One person playing a new lab owner went through the whole first day in the web app against the local API:

1. Landing page, then sign-up.
2. Waiting for approval, then approval by a platform admin.
3. First doctor and clinic (quick add from the case form).
4. First case, its invoice, and a 1,500 EGP part payment.
5. A second branch, approved by the platform admin.
6. Switching between the two labs, then signing out and back in.

The phone part ran at 375 × 812; the branch part ran at 768 × 1024. A script then opened every sidebar page as the owner at 375, 768 and 1280 wide. It checked each page for horizontal overflow and for the error screen.

**Result of the sweep:** 20 pages × 3 widths, no horizontal overflow, no error screen, no console errors.

**Result of the flow:** every step worked. The numbers agreed everywhere they appeared:

- Case: 4,200 EGP.
- Invoice: INV-2026-00001, partly paid.
- Owed by the doctor: 2,700 EGP, the same on the invoices page and on the lab card in the lab switcher.

## Findings and what was done

Severity: **High** blocks or misleads the owner, **Medium** slows them down or confuses them, **Low** is polish.

| # | Where | Finding | Severity | Status |
|---|---|---|---|---|
| 1 | New case | "Today's date" showed the UTC date (13 Dec) late in the Cairo evening (14 Dec). The default due date had the same problem. | High | Fixed: both use the lab's (Cairo) calendar day. |
| 2 | New case | Teeth 11, 12 and 21 were selected by default, so a careless save charged three units. | High | Fixed: no teeth are selected until the owner picks them. |
| 3 | Reports (server) | "This month" in the P&L and in six other places (dashboard, inventory, platform pages, remakes, commissions) started at the UTC month. In the first hours of a month, Cairo time, they showed the previous month. | High | Fixed: one `LabClock.StartOfMonthUtc` helper, with a unit test. |
| 4 | Login | An owner with branches always landed in the home lab, even after working in a branch. | Medium | Fixed: login reopens the lab the owner last switched to (from the `LabSwitched` audit entry), if it is still theirs and active. Covered by a test. |
| 5 | Branch staff | Inside a branch, the staff list was empty: the owner's account belongs to the home lab. The platform's staff count for the branch was 0. | Medium | Fixed: the branch lists its owner, and the platform count includes them. Covered by a test. The owner still cannot be assigned bench work inside a branch (see "Not changed"). |
| 6 | Dashboard | A new lab saw a wall of zeros and no guidance. | Medium | Fixed: a "Start here" card for owners: add a doctor, log a case, check prices. Each step finishes when done; the owner can hide the card. |
| 7 | Dashboard | The revenue chip showed "+100%" when there was no previous month, "+0%" on an empty lab, and stayed green when revenue fell. | Medium | Fixed: shown only when last month had revenue; red when negative. The collection-rate chip is hidden until there is revenue. |
| 8 | Dashboard | The due-cases panel said "All cases complete — add a new case to start" on a lab that had never had a case. | Low | Fixed: "No cases overdue or due soon." |
| 9 | Sign-up | Fields had placeholders only, so the label disappeared as soon as the owner typed. | Medium | Fixed: visible labels; placeholders now show examples. |
| 10 | Waiting for approval | No way to reach the team and nothing to do while waiting. | Medium | Fixed: a WhatsApp button with the support number, and a line on what to prepare meanwhile. No approval time is promised, because there is no agreed one. |
| 11 | Landing | The header button said "Start free", the page body said "Register your lab free". | Low | Fixed: same wording; a shorter "Sign up" on phones so the button stays on one line. |
| 12 | Case ticket | The ticket is printed at A6, but four places in the app and on the landing page said A5. | Low | Fixed: all say A6. |
| 13 | Collect payment | The payment method defaulted to InstaPay; most bench payments are cash. | Low | Fixed: defaults to cash, as in the accounting page. |
| 14 | Expenses | No way to put an expense on a cost center, although the API supports it. | Medium | Fixed: a cost-center picker appears once the lab has active cost centers. |
| 15 | Preview (demo) | The journals tab showed manual entries only; fixed assets and cheques were empty. | Low | Fixed: the preview derives automatic entries from invoices, payments and expenses, and shows two sample assets and a pending cheque. |
| 16 | Tests | `EmailFlowTests.ForgotPassword` failed now and then: the owner's random test name sometimes contained six digits in a row, and the test read those as the reset code. | — | Fixed: the code is matched only on its own line. |

## Not changed, on purpose

- **Owner in the technician list.** The owner shows in the home lab's technician list on purpose: in small labs the owner does bench work. Inside a branch the owner is listed as staff but cannot be assigned stages. Allowing that touches about 15 tenant checks; it is a feature, not a fix.
- **Receipt opens after issuing an invoice.** Issuing an invoice opens the receipt PDF. This is the intended flow, but on a phone it starts a download. Consider asking first on mobile.
- **Promo announcement during the trial.** The "pay online, code WELCOME500" banner is a platform broadcast written by the admin, not app copy. Whether to show promos to labs in their trial is a business decision.

## Development database leftovers

These records are in the local dev database only; nothing in the code depends on them.

- Test fixed asset "فرن زيركون (تجربة)" from Phase 7. It left the dev bank balance at −47,000 EGP.
- Test branch "فرع الدقي (تجربة)", still pending approval.
- The walkthrough's test lab "معمل تجربة الرحلة rtzak" and its approved branch "فرع التجربة الثاني".

Delete them (or reset the dev database) before demos.
