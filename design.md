# Orbit — Design System

> An AI-native execution tool for people pouring concrete. Warm, quiet, hairline-precise; Orbit's own words are always marked; WhatsApp-familiar chat; forms you can fill with a thumb. Light and dark.

---

## 1. Principles

1. **Execution, not analytics.** Every number answers "what do I do now?" If nobody can act on it, it doesn't ship.
2. **Tap first, type last.** Selections are chips, numbers are steppers, dates are day chips. Each form has exactly **one** free-text field; a photo often says it faster than any field.
3. **One interactive colour, one voice colour.** Blue (`tint`) means "you can tap this". Violet (`ai`) means "Orbit wrote this" and is never a button. Orange is reserved for urgency alone. Green/red/amber are true semantics. If everything is flagged, nothing is.
4. **Role-shaped homes.** Show the site state and the available work clearly. People choose their own next job. Orbit's longer briefing is available on demand.
5. **Glanceable over complete.** Big numbers, short labels, tinted status capsules. Detail lives one tap deeper.
6. **Only real numbers.** No chart is drawn from made-up data. Schedule health is work done against time used, finish dates are the promised and the likely date, money is budget, spent, given in orders and likely cost. The 3D site model lives only on the executive's project page. Line-art illustrations survive only in empty states.
7. **One click from insight to record.** Every summary, insight and notification opens the record behind it.

---

## 2. Colour

Warm neutral. A paper canvas, white surfaces, ink type, hairline structure. Every token is redefined for dark (warm charcoal) in `styles/globals.css`; components only ever use tokens.

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#F7F6F3` | `#131312` | App background |
| `surface` / `raised` | `#FFFFFF` | `#1A1A18` / `#21211F` | Cards, sheets / menus, selected segment |
| `subtle` | `#F0EEEA` | `#262523` | Secondary fills, selected nav pill |
| `hover` | ink at 3.5% | ink at 4.5% | Row and button hover, works on any surface |
| `line` / `line-strong` | `#E8E5DF` / `#D6D2CA` | `#2D2C29` / `#3D3B37` | Hairlines / control borders |
| `ink` · `ink-2` · `ink-3` | `#1B1A18` · `#66625B` · `#9E9A92` | `#ECEBE7` · `#A5A29B` · `#6F6C66` | Text |
| `tint` | `#2563EB` | `#5B84F6` | THE interactive colour: primary buttons, links, chosen form options, focus |
| `ai` | `#7357D6` | `#A891F7` | Orbit's voice: the moon in the Orbit mark and the faint wash behind Orbit notes. Never a button. |
| `accent` | `#D25F0B` | `#F08D40` | Urgency only: late, very urgent, stopped counts |
| `ok` / `warn` / `bad` | `#1D8348` / `#996A00` / `#CC3A2C` | `#56C487` / `#E3B450` / `#F06B5D` | Done · may be late · stopped, each with a `-soft` fill |
| `inverse` / `on-inverse` | ink / canvas | ink / surface | Toasts, active filter chip |
| `scrim` | warm 28% | black 55% | Behind sheets and drawers |
| `--av-0…5-bg/fg` | six soft hues | six deep hues | Avatars and sender names in chat |

**Rules**
- **Blue does, ink is where you are.** Tint marks things you can act on. Where you are (sidebar item, tab, active filter) is shown in ink and neutral fills.
- **Violet is Orbit talking.** Anything Orbit wrote carries the Orbit mark: the briefing, Orbit notes, Things to check, Ask answers, What's new in chat. People can always tell machine-written words from a person's.
- Status is a small tag: soft fill, coloured dot, strong text. The word and the colour say the same thing.
- Progress is ink on a hairline track. Colour is saved for state.
- Buttons are 8px-radius rectangles: blue (primary), outlined neutral (secondary), blue text (ghost), red only for destructive.
- No decorative gradients. The only gradient is the shimmer on "Orbit is reading…" and the fade behind the Ask composer.

---

## 3. Typography

Inter Variable only, with `cv05` and `cv08` on so l, I and 1 never look alike in codes like `TASK-1031` or `Floor 12`. `tabular-nums` wherever numbers align. The weight tops out at semibold (600); nothing is bold.

| Role | Size / line | Weight | Used for |
|---|---|---|---|
| Hero | 26 / 32 | 600 | Ask Orbit empty state |
| Lead | 17 / 26 (16 on phones) | 400 | Orbit briefing on Home |
| Display number | 28 / 32 | 600 | Money on approvals and orders |
| Page title | 20 / 26 | 600 | Work, Projects, project and item titles |
| Section | 15 / 22 | 600 | "You need to decide", "Things to check" |
| Row title | 14 / 21 | 500–600 | Actionable rows |
| Label | 13 / 19 | 500 | Buttons, chips, form labels |
| Meta | 12 / 16 | 400–500 | Who, where, when |

Headings track at −0.018em. Sentence case throughout. Mobile inputs 16px so iOS doesn't zoom.

---

## 4. Shape, depth, motion

- **Radius:** controls 8, menus 12, cards 12, sheets 16. Pills only for filter chips, avatars and badges.
- **Depth is a hairline.** Cards are `surface` with a 1px `line` ring (`shadow-card`). Only floating things (menus, sheets, the drawer, toasts) get a soft wide shadow (`shadow-float`).
- **Sheets:** bottom sheet with grabber on mobile, centred on desktop with a tinted footer. The record drawer floats 8px off the right edge on desktop.
- **Action sheets** are left-aligned lists with icons. Cancel shows on phones only.
- **Motion:** 150–240ms ease-out; `active:scale-[0.98]` on tappables. Respects `prefers-reduced-motion`.
- **Touch targets:** 44px minimum on mobile.

---

## 4a. Orbit, the assistant, in the interface

Orbit is woven in, not bolted on. It never invents. Every line is worked out on the device from the items you can see.

| Where | What |
|---|---|
| **⌘K / top bar "Ask Orbit or search"** | One palette. Type, and the first row is "Ask Orbit: …"; items that match sit below. Empty, it lists example questions. Arrow keys and Enter work. On phones, the search icon in the header opens it. |
| **Home briefing** (exec, PM) | A compact text card shows Orbit's first actionable sentence. Full briefing reveals the remaining facts and an inline follow-up field. |
| **Orbit note** | A concise violet-washed line on Projects and a project overview. Role homes show the site state and work choices instead of repeating the queue in a note. |
| **Things to check** | Section titled with the Orbit mark. Each row: the finding, the suggested fix on one line, and the first action as a button. Expand for other actions and "Orbit read: …" sources. |
| **Ask Orbit** | Answers carry the byline, numbered item lists, action buttons and "Orbit read: …" sources. While working: a spinning moon and a shimmer on "Reading your project items". |
| **Chat** | "What's new" button in every thread header and an "Orbit can catch you up · N new" pill after 3+ unread. The digest opens with the Orbit byline. |

Theme: **Auto / Light / Dark** under Colours in the account menu. Auto follows the phone or computer. The choice is set before first paint (inline script in `index.html`) so there is no flash.

---

## 4b. Item pages (task, question, problem, approval, material, order, delivery, report)

Every item opens in the same drawer with the same order, so people learn it once:

1. **Top line:** kind, number and where, e.g. "Question Q-0187 · Treasor, Tower B". The project links to its page. There is no separate Project row.
2. **Title and one status line:** status tag, how urgent, and one time fact (due or late). Never two ways of saying the same delay.
3. **At most two buttons.** The next step is the first, filled blue. Anything else goes in the ⋯ menu.
4. **Why it matters:** a stopped reason (red), a senior note, or an answer (green), then the description.
5. **Facts in two columns:** the four people act on (who, when, status, where). The rest wait behind "More details (N)". Supplier and contractor phones are tap-to-call.
6. **Linked:** other items, chats and files in one list. Nothing is shown twice.
7. **Activity:** one comment box (with attach), then comments and changes together, newest first. Four are shown, then "Show all".

---

## 5. How the company actually runs (what the product serves)

- **Units and custody.** Every site manager owns a fixed set of units ("120 flats · Tower A, L1–L29" — `User.unitsLabel`), the project manager owns the site managers, and the C-level owns exceptions. Each home mirrors that custody chain.
- **Work moves on WhatsApp**, so Orbit's chat is seeded and shaped like the real groups: a DPR group where every site posts before 7 pm, a safety group with muster photos, vendor/procurement groups with PO chips and vehicle-number talk, per-tower site groups.
- **The three pillars are execution, inventory and procurement**: tasks that can be raised from anywhere (global +, chat attach sheet), stock that reads as runway meters with a one-tap Request, and the 7-step material flow.

## 5a. Units: villas and tower floors

Every project is tracked unit by unit. A **unit** is a villa, or one floor of one tower. Screens never say "villa" on their own: they ask the project (`unitWords`, `wordsOf`) and say Villas or Floors, road or tower.

- **Site plan (villas):** each road is a strip with its villas on both sides, numbers on every plot, the same order the layout plan uses (`plotOf`: first half on the north side, second half on the south, both left to right). **Elevation (towers):** one labelled row per floor, ground at the bottom; floors not built yet are hatched.
- **Tile colour says what it waits on:** white going on, amber with QC, red rework (solid red for an NCR), orange waiting for material, pale not started, green all stages approved. A thin green line under the number shows how many stages are approved.
- **Unit page:** a black number badge, the name, and where it is ("Road 9, north side, plot 4 of 10"), a strip with one segment per stage, the engineer and QC, photos, and a "Where it is" map that rings this unit among its neighbours.
- **Each QC team works on one project.** Treasor and Skyrena have their own QC engineers.
- **Stats** sit in one band of four short numbers (`StatStrip`), never four tall cards on a phone.
- **Site engineer home:** My week, Faults to fix, and With QC, with counts attached to the actual queues.
- **Photos** are stock pictures matched to the stage (`data/stock.ts`, credits in `public/stock/CREDITS.md`). Photos open full screen; "From site" on a project shows the latest, each opening its inspection.

## 6. Chat = WhatsApp, quieter

- Conversation list: Chats title and new-chat action, search across chat names and messages, All / Unread / Groups filters, 48px person and project-related group photos, names in medium (semibold when unread), time right (blue when unread), ✓/✓✓ on your last message, blue unread badges, most-recent first. The open chat has a quiet neutral fill.
- Thread: plain canvas, no wallpaper; compact incoming bubbles on a surface with a hairline, outgoing soft blue; per-sender coloured names in channels; reply quotes with a blue bar; date pills and an unread divider; time + ticks inside the bubble corner (✓ sent, blue ✓✓ read). The header opens chat details with project, shared photos, linked work, and people. Search within a thread moves between matching messages.
- Tap a message (or use the desktop chevron) to reply, link existing work, or create work from its text. Creation carries the message into the form and posts the resulting linked record back to the conversation. Linked records show their type, code, and title in the bubble and open the working record.
- Composer: hairline field (blue focus ring) with **+** for Photos and Document, a visible **Work** action, camera when empty, and a rounded-square blue send button when ready. Photos send as image bubbles. Work offers a searchable picker for existing records and only the creation actions the current role can use. A site engineer's material action opens the site's material request flow.
- **What's new**: an Orbit-marked button in every thread header, plus an automatic "Orbit can catch you up · N new" pill when 3+ messages arrived since last open. It digests on-device: who said what, mentions of you, photos shared, linked records — never a connected AI.
- New group follows WhatsApp order: pick people first, then the subject.

---

## 7. Forms

Every form: chips for every selection, steppers for every number, day chips for every date, a photo grid where evidence helps, and exactly one text field. Errors are short questions ("Where is this?"). Prefills do the typing wherever a record or insight can supply it.

---

## 8. Data visualisation & site models

- **Site model** (`SiteModelCard`): a three.js maquette built from `floors` + `currentLevel`, floors coloured by status. Shown only on the executive's project overview, beside the key numbers. Not on any home screen.
- **Project status is worked out, never typed**: `statusFromPlan` compares `plan.likelyFinish` with `plan.plannedFinish` (on time ≤ 0 days, may be late ≤ 30, late beyond). Moving workers to fix a slip brings the likely finish forward.
- **Money** (`project.money`, stripped for roles without money access): budget, spent, given in orders, likely final cost, contractor bills waiting. Approving an order adds to "given"; approving extra work also raises the likely cost.
- Forms: work done vs time used meters · money stacked bar · stock meters · stat tiles with sparklines. No S-curves.

## 9. Home by role

Each home gives enough context to choose the next job without a top overview image. Full queues remain accessible. Project overviews show a visual distribution of villa states and a short road-by-road preview; the full site plan and 3D model remain in Villas.

| Executive | Project Manager | Site Manager |
|---|---|---|
| Compact Orbit summary, with full briefing on demand | Compact Orbit summary, with full briefing on demand | Today's daily report: sent or not (orange after 6 pm) |
| You need to decide | Today | My tasks today |
| All projects: % done, finish vs promise, money, first stopped job · Weekly report | Stopped work | Stopped work |
| Things to check (max 3) | To check: approvals + daily reports | Running low (≤ 3 days), with Ask for more |
| | Your projects · Weekly report | |
| | Things to check (max 3) | |

QC and site engineer homes use the latest relevant inspection photo, with a direct path to its record. Stores uses a material image beside issue, stock and order counts. All role queues show their first item in place. Project lists use compact photographic thumbnails for recognition; the full project details remain one tap away. Images without an uploaded record are illustrative and must not claim to be a live site photo.

**Navigation (phones):** Home · Work · Projects · Chat tab bar, one + button per screen. A project's sections are tabs under its title.

**Navigation (computer):** the sidebar carries where you can go, the top bar says where you are.
- *Sidebar:* Home, Work (your count), Chat (unread, blue), Ask Orbit. Then **Projects**: up to four, led by the selected project when there is one and otherwise ordered by urgency, with View all always visible. The project in view opens to its sections (Overview, Villas, Progress, QC, Week plan, Work, Stores or Material, Files); others open with their chevron. **Recent** holds the last five items or units opened. Chat threads live in Chat rather than repeating in the sidebar. Account, role, colours and shortcuts sit at the bottom. `[` or ⌘\ folds the sidebar to an icon rail; the choice is kept on the device.
- *Top bar:* a breadcrumb (Projects / Palm Meadows ▾ / Villas / Villa 120) whose project can be swapped in place, keeping the section; on Home, Work and Chat the first crumb is the project filter. Then search, **New ▾** and the bell. Project sections are not repeated as tabs while the sidebar is open.
- *New* follows the place: the project (and villa) in view is filled in. Villa sites ask their store for material against the BOQ; tower sites raise a material request. Stores get Indent and Import from RealX; site engineers on villas get Week plan instead of the daily report.
- *Keys:* ⌘K search · C new · G then H/W/P/C/A to go · [ sidebar · ? the list. None fire while typing or with a sheet open.

Work has three tabs: Mine, Waiting on others, Done. Search is always available; category filters open from Filter. When Mine is empty, QC, stores and site engineers get a direct link to their inspection, store or week plan area.

Route pages load when opened so Home does not download Chat, Ask, project files and other page code before it is needed. The 3D model continues to load only on a project overview.

**Daily report** carries the whole site day: work done, workers by contractor, progress per work type, what stopped work, safety and photos. There are no separate progress, workers or photo forms.

**Approvals** show a money check (budget left before and after, last price paid, prices compared). Pour cards carry a checklist; Approve stays off until every check is ticked.

**Sharing:** every item has Share on WhatsApp. Projects have a weekly report you can print, save as PDF or share on WhatsApp.

## 10. Voice

**Write for a site worker who learned a little English in school.** If a Class 5 student could not read it, rewrite it.

**Rules**
- Use common, everyday words. No office words, idioms, jokes or metaphors ("your call", "put a name on it", "in hand").
- One idea per sentence. Keep sentences to about 10 words.
- Say what happened, then what to do: "Steel is 2 days late. Call the supplier."
- Buttons: 1 to 3 words, starting with a verb ("Send report"). Tile labels: about 14 letters. Tile facts: about 22 letters. They cut off on phones.
- Write in full: "2 days late", not "Overdue 2d". "₹23.20 lakh", not "₹23.20 L". "Floor 12", not "L12".
- No short forms a worker would not say. Keep the words people use on site every day: slab, column, beam, shuttering, steel, cement, concrete, plaster, tile, curing, pour, mason, helper, contractor, site, tower, block, stock, attendance, target, bill.
- Keep names exactly: people, projects, towers, companies, grades (Fe500D, M40, OPC 53), drawing numbers.
- Dates as `DD MMM`, `Today`. Times in IST. Sentence case. No all-caps.
- Toasts say what happened: "Task given to Imran Qureshi".
- Ask Orbit always shows where its answer came from and says the answers are a sample.

**Word list: use the word on the right, everywhere**

| Do not write | Write |
|---|---|
| RFI, clarification | Question |
| Consultant | Design team |
| DPR, daily progress report | Daily report |
| MR, material requisition | Material request |
| PO, purchase order | Order |
| Vendor | Supplier |
| Procurement | Purchase team |
| Issue, alert, observation, snag | Problem (small building faults: "fault") |
| Raise / log an issue | Report problem |
| Raise a request | Ask for material |
| Blocker, blocked | Work stopped, stopped |
| Escalate, escalated, escalation | Send to senior, sent to senior |
| Sign-off | Approval |
| Overdue | Late |
| Delayed | Late |
| At risk | May be late |
| On track | On time |
| In progress | Going on |
| To do | Not started |
| Resolved, closed out | Fixed |
| Critical / high / medium / low | Very urgent / Urgent / Normal / Low |
| Priority | How urgent |
| Assign, reassign, assignee | Give to, give to someone else, given to |
| Owner, responsible | Who will do it |
| Submit, file | Send |
| Draft | Not sent yet |
| Insights | Things to check |
| Portfolio | All projects |
| Trajectory, S-curve | Progress; "Plan" and "Done" as the two lines |
| Work package | Work type |
| Milestone | Target |
| Runway | Stock left; "3 days left" |
| On hand | In stock |
| Daily burn, consumption | Used per day |
| Workforce, manpower, headcount | Workers |
| Muster | Attendance |
| Trades | Type of work |
| MEP | Plumbing and electrical |
| Superstructure | Structure |
| Facade | Outer wall |
| Handover | Giving flats to buyers |
| RA bill | Contractor bill |
| Demobilised | Left the site |
| BOQ | Cost list |
| Change order | Extra work |
| Reallocate | Move |
| Forecast, slip | Likely, will be late by |
| Variance | Difference |
| Dispatch | Send, sent |
| Evidence | Photo |
| Inspection, verify | Check |
| Activity | History |
| Record | Item |
| Catch up, digest | What's new |
| Workspace | Project |

---

## 11. Not allowed

Vanity KPIs · pie charts · hero marketing headlines · decorative gradients · glassy blobs or glow effects · bold (700) type · all-caps labels · dropdowns where chips fit · more than one text field per form · colour that doesn't mean something · machine-written text without the Orbit mark · dense ERP tables.
