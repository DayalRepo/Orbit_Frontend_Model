# Orbit — Build Plan

> **Redesign, 6 Nov 2026.** New visual identity: warm-neutral canvas with hairline cards, Inter-only type capped at semibold, light and dark themes (Auto/Light/Dark in the account menu), and Orbit woven in: an Orbit mark on everything the assistant wrote, a Home briefing with an inline follow-up field, one-line Orbit notes on Work, Projects and project pages, and a single ⌘K "Ask Orbit or search" palette. Chat keeps its WhatsApp shape without the wallpaper. See [design.md](design.md).
>
> **Redesign, 3 Nov 2026.** The app was redesigned to an Apple-grade language: iOS system palette (blue tint for everything interactive, orange strictly for urgency), soft-shadow cards, capsule buttons, WhatsApp-style chat (bubbles, ticks, wallpaper, long-press action sheet, photo messages), chip-based forms (one text field per form, steppers, day chips, photo-first alerts), role-shaped homes with shortcut actions on top, and a crafted line-art illustration family. See [design.md](design.md) for the current system; the stages below describe the original build.

Frontend-only construction operating system demo for **Hallmark Residences** (Hyderabad).
Orbit is an execution interface, not an analytics dashboard. Visual rules live in [design.md](design.md).

**Stack:** Vite · React · TypeScript · Tailwind CSS v4 · React Router · Zustand (persist + immer) · Lucide · Inter (self-hosted via `@fontsource-variable`).

**Status key:** `[ ]` not started · `[~]` in progress · `[x]` done and verified.

---

## Key decisions

| Decision | Choice | Why |
|---|---|---|
| Design reference | Written brief only | The mockups the brief refers to are not in the repo or conversation. `design.md` is the source of truth; swap in specifics if the mockups are supplied. |
| Recharts | Not installed | Brief allows it only where a chart genuinely adds value. Nothing in the execution views needs one. Progress is a thin bar. |
| Global state | Single Zustand store, persisted to localStorage | One `db` object means every screen reads the same records. |
| Permissions | `buildScope(db, user, project)` filters before render | Screens only ever receive the data a persona may see. Financial fields are stripped, not hidden. |
| Insights | Derived from live state by rules | Fixing the underlying record makes the insight disappear. They are never static copy. |
| Record detail | URL param `?record=kind:id`, one global drawer | Any record is reachable from any screen, notification, chat message or Ask Orbit answer. |
| Forms | One `FormHost`, opened from anywhere with prefill | Workflows are reachable wherever relevant, including from chat conversion. |
| Seed dates | Relative to the first-run date; rolled forward on later days | The demo stays true on the day it is presented. "Overdue by 2 days" doesn't become "overdue by 40". |
| Procurement steps | Exec and PM can act "for Procurement" with a visible label | There is no procurement persona, but the 7-step material request must be completable in the demo. |
| Consultant replies | PM logs the response on the RFI | Same reason: consultants aren't personas. |
| Ask Orbit | Deterministic intent matcher over scoped data | No AI service. The UI says so. |

---

## Data model

`src/types/index.ts` defines everything with stable IDs and cross-references:

Company, User, Project, Tower, WorkPackage, Milestone, Organisation (contractor / consultant / vendor), Task, Issue, RFI, MaterialRequest, PurchaseOrder, Delivery, MaterialStock, DailyProgressReport, SiteUpdate, Document, Conversation, Message, Approval, Comment, Activity, Notification.

The story that links them (fictional, consistent across every screen):

- **Treasor Tower A.** L12 slab top mat and L13 column starters need 18 MT Fe500D (MR-2041). PO-3107 is approved, but delivery DEL-5021 is 2 days late. On-hand steel covers today only. The L12 pour card is waiting on Karthik. Ravi still has to raise the 12 MT request for L13 column cages.
- **Treasor Tower B.** Balcony waterproofing RFI-0192 has been with the consultant for 6 days. Cement stock has 5 days of runway and no open request.
- **Skyrena.** MEP is forecast to slip 12 days. Reallocating 18 workers fixes it. A ₹23.20 L cement PO needs Arvind.
- **Sunnyside.** The plastering contractor demobilised over an unpaid RA bill, escalated to Arvind.
- **Altus.** A ₹38.50 L marble change order is awaiting approval.
- **Oakshir / Nature Nest.** No DPR for over 48 hours. An Oakshir milestone is delayed.

---

## Stages

Each stage ends with `npm run build` passing.

### Stage 1 — Foundation `[x]`
- [x] Scaffold Vite + React + TS + Tailwind v4
- [x] Design tokens in `styles/globals.css`
- [x] UI kit: Button, Field, Input, Select, Sheet, Drawer, Menu, Toast, Avatar, Status, Progress, ArchMark, Tabs, Empty
- [x] App shell: sidebar (desktop), header and bottom nav (mobile), routing for all tabs

### Stage 2 — Data and state `[x]`
- [x] Types for all entities
- [x] Seed data for six projects, linked as above
- [x] Store with persistence, reset, safe storage, date roll-forward
- [x] `permissions.ts`, `scope.ts`, `work-items.ts`, `insights.ts`
- [x] Persona switcher, project selector, role-aware defaults

### Stage 3 — Home `[x]`
- [x] Executive: summary → agenda → Ask Orbit → insights → active work
- [x] Project Manager: summary → today's work → insights → work packages → quick actions
- [x] Site Manager: today's site → my work → insights → site updates → active work (mobile-first)
- [x] Insight actions change real state

### Stage 4 — Work tab and records `[x]`
- [x] Filters: My Tasks, Assigned by Me, Approvals, Blocked, Overdue, Completed
- [x] Categories: Tasks, Approvals, RFIs, Issues, Material Requests, Site Updates
- [x] Global record drawer (side panel on desktop, full screen on mobile)
- [x] Detail views for task, approval, RFI, issue, MR, PO, delivery, DPR, site update, document, work package
- [x] Status, reassign, due date, comment, attach, complete; approve / reject / request changes; activity timeline

### Stage 5 — Projects `[x]`
- [x] List with search, status and location filters
- [x] Workspace: Overview, Work Packages, Tasks, Issues & RFIs, Materials, Team, Documents
- [x] Simulated document download (generated text files)

### Stage 6 — Workflows `[x]`
- [x] A. Material request, 7-step workflow with visible stepper
- [x] B. DPR, draft and submit
- [x] C. Issue management
- [x] D. RFI management
- [x] E. Purchase order, with approval threshold
- [x] F. Delivery tracking, updating linked MR, PO, stock and blocked tasks
- [x] G. Task assignment
- [x] H. Notification centre generated by operations

### Stage 7 — Chat and Ask Orbit `[x]`
- [x] Channels, DMs, new conversation, search, replies, attachments, mentions, read state, context panel
- [x] Convert message to Task / Issue / RFI / Material Request with linked source
- [x] Ask Orbit: intent engine, role-specific suggestions, sources, working actions, history

### Stage 8 — Verification `[x]`
- [x] Walk through all three personas in a browser
- [x] Exercise primary workflows end to end
- [x] Mobile at 390 and 430 px, no horizontal overflow
- [x] Console clean, build clean
- [x] Help page: role switching, reset, presenter walkthrough

---

## Verification log

Tested by driving the real UI in a browser and checking results against persisted state. `tsc` and `npm run build` pass.

| Area | Result |
|---|---|
| Executive | PO approval opens a delivery; Reassign clears the Skyrena slip; Request updates creates DPR tasks; RFI escalation; each insight disappears once fixed |
| Project Manager | Assigned-project scoping and Treasor default; RFI response unblocks Tower B; material request through all 7 steps, including part and full delivery with stock updates |
| Site Manager | Prefilled steel request closes its task; concrete delivery; safety task closes its issue; DPR draft then submit; progress, workforce, issue, validation |
| Permissions | Site Manager sees no ₹ values on POs or Materials; other projects and exec approvals are refused; Ask Orbit refuses out-of-scope projects, towers and costs; RFI creation is restricted |
| Chat | Read state, message-to-task with linked source, mention picker, replies, search |
| Ask Orbit | All 15 example questions across the three personas (the executive's five against the answer engine directly, the rest through the UI). Create Follow-up, Escalate and Generate Report change state |
| Notifications, search | Generated by operations, open the right record, mark read; search respects scope |
| Steel delivery cascade | Request fulfilled, tasks unblocked, issue resolved, package back on track, stock up |
| Responsive | 22 routes x 3 personas x 390 and 430 px (132 checks): no horizontal overflow, no crashes |
| Persistence and reset | State survives reloads; Reset restores the seed |

**Bugs found and fixed during verification:** revoked immer proxies after submitting a DPR draft or reopening a DM; report and delivery tasks left open when completed by another route; Ask Orbit answering twice when opened from Home; duplicate safety item in My Work; see-through drawer during its animation.

**Not exercised:** real file uploads (the file picker can't be automated; validation was tested), New Conversation and New PO without a linked request, and physical phones.

---

## Out of scope

Backend, auth, live AI, ERP depth (accounts, payroll, BOQ estimation, Gantt scheduling), real file storage (uploads keep metadata and small photo thumbnails only).
