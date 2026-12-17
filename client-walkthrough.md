# Orbit — what we built

*Walkthrough for the client meeting · 30 Nov 2026*

---

## In one line

**Orbit runs the whole villa site in one app: work, QC, material and labour.**
It takes the place of the WhatsApp groups, RealX, paper and Excel.

---

## What it replaces

| Before | Now in Orbit |
|---|---|
| Monday targets typed in the WhatsApp group | **Week plan**: each engineer's target list |
| RFIs posted in the QC WhatsApp group | **Raise RFI** from the villa, with photos |
| QC photos marked by hand, pasted in Word, made into a PDF | **Mark up the photo** in the app; the PDF on letterhead is made for you |
| Paper checklists | The **same checklist** for every villa at each stage |
| Material requests, issue notes and GRNs in RealX | **Store**, always checked against the BOQ (RealX data moved in) |
| Indents mailed to head office | **Indent → PM makes the PO → head office approves** |
| Labour count on paper or over the phone | **Headcount**, by contractor and team, every morning |
| Month-end material reconciliation in Excel | **Material use**: used, rework, wasted, returned, per engineer |
| Weekly report made by hand in Excel | **Weekly report**, ready to share |
| Many WhatsApp groups | **Chat**, with the work attached |

---

## The whole flow

```
  SURVEY marks ──► ENGINEER builds ──► raises RFI ──► QC checks
                        ▲                              │
                        │                     ┌────────┴────────┐
                        │                   fault              all OK
                        │                     │                 │
                        └──── fixes it ◄──────┘          APPROVED: villa
                                                         moves to next stage

  ENGINEER asks for material ──► STORE issues it (within the BOQ)
  STORE running short ──► indent to PM ──► PM makes PO ──► head office approves
                      ──► truck arrives ──► STORE records goods received (GRN)
  After QC approves ──► ENGINEER says where the material went ──► leftovers go back to the store

  PM and EXECUTIVE see all of this live: no calls, no collecting reports.
```

**Key rules**
- Every villa goes through **the same stages, in the same order**.
- A stage counts as done **only when QC approves it**. Until then the plan line is not green.
- Nobody can ask for or order material **beyond the BOQ**.
- A **minor** fault gets a short fix date. A **major** fault becomes an **NCR** and goes to the PM.

---

## The five roles

Each person sees **only what their job needs**. Engineers, QC and store each work on one site, so the app opens straight into that site.

### 1. Site engineer — *"My villas"*

| When | What they do |
|---|---|
| Every morning | Open **Home** (today's work). **Count labour** at the gate, by contractor. |
| Every Monday | Make the **target list**: pick a stage, tick villas. Can still be shared to WhatsApp in one tap. |
| All week | Open a villa → **start work** → **ask the store for material** → **raise RFI** when done. |
| If QC sends it back | See the faults with marked photos → fix → **Mark fixed** → **ask QC again**. |
| After QC approves | Say **where the material went**: used, wasted, sent back or moved to another villa. |

### 2. QC engineer — *"RFIs waiting for me"*

| When | What they do |
|---|---|
| Every morning | **Home** lists the RFIs waiting, oldest first. Late rework is flagged. |
| RFI comes in | Open it → see the site's photos → **tick the checklist** (OK / Not OK). |
| All OK | **Approve**: the villa moves to the next stage. |
| Fault found | **Add fault** → photo + marks (pins, arrows, circles) → minor or major → **Send back** with a fix date. |
| Site fixed it | Check the fix → **Fix holds** / **Not fixed** → Approve. |
| Any time | **PDF report** on letterhead, in one tap. |

### 3. Store keeper — *"What to issue today"*

| When | What they do |
|---|---|
| Every day | **Home** shows requests to issue, what runs out soon and what is on the way. |
| Request comes | **Issue** to the engineer or contractor. Stock goes down at once. |
| Running short | Raise an **indent** to the PM (quantity, needed by, reason). |
| Truck arrives | **Goods received**: quantity accepted, challan number, vehicle. |
| After the work | **Take back leftovers**. See **contractor recovery**: what they used beyond the BOQ gets charged back. |

### 4. Project manager — *"My whole site"*

| When | What they do |
|---|---|
| Every morning | **Home**: a summary Orbit writes, plus *Needs you*, workers today, each engineer's week. |
| Every Monday | Check **each engineer's plan**: targets set vs. approved by QC. |
| Indent comes | **Make the PO**: supplier, rate, date. A rate above the BOQ shows in orange. Then head office approves. |
| All week | Watch **QC and NCRs** (they decide NCRs), **Progress** by stage, and **material use** by engineer. |
| Friday | Share the **weekly report**. |

### 5. Executive — *"All projects"*

| When | What they do |
|---|---|
| Every morning | **Home**: summary of all projects + **decisions sent to them** (approve or send back). |
| At a glance | **Every project in one line**: % done, likely finish, what has stopped. |
| Going deeper | **Project page**: a 3D site model coloured by stage, plus budget, spent and likely cost. |
| Insights | Numbers that **open the items behind them**. |
| Any time | **Ask Orbit** in plain words, e.g. *"which orders are late?"* It shows where its answer came from. |

---

## Built in for everyone

- **Guided tour per role.** Shows each person their week in about 4 minutes, in simple site English.
- **`?` help on every page.**
- **Works on the phone.** Up to 5 tabs at the bottom, sized for site use.
- **Chat.** Works like WhatsApp, but the work stays attached.
- **+ New on every page.** Ask for material, report a problem or ask a question.

---

## What the client asked for → done

| Request | Status |
|---|---|
| Replace RealX and bring its data across | ✅ Store, BOQ, indents, POs, GRN; RealX totals imported |
| QC on photos, no more Word files | ✅ Photo markup + letterhead PDF |
| Daily headcount per contractor and team | ✅ |
| Track material store → engineer → villa (used / rework / wasted / leftover) | ✅ |
| Store sends indent to PM, PM makes PO | ✅ Head office still approves |
| Material split by engineer | ✅ |
| Same stages and checklists for every villa | ✅ |
| Survey marking before work | ✅ Engineer asks survey team, QC checks |

**Not in this version:** contractor billing (parked, as agreed).
