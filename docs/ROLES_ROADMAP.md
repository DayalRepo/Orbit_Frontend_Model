# Orbit Roles & Multi-Tenant Rollout Roadmap

> **Product vs. Client Tenant Architecture**
> - **Orbit** is our multi-tenant construction execution SaaS product (App Bundle ID: `com.orbit.app`, Worker API: `orbit-api`, D1 Database: `orbit-prod-db`, KV: `orbit-prod-kv`, R2: `orbit-prod-media`).
> - **Hallmark Residences** (`company_id = c-hallmark`, `slug = hallmark-residences`) is our first seeded client organization tenant running on Orbit.
> - All database tables, API queries, storage paths, and JWT sessions are tenant-scoped by `company_id` so the upcoming **Super-Admin Onboarding Panel** can onboard additional client organizations, their projects, and their users with zero code changes.

---

## Phase 1 — Active Site-Execution Roles (Enabled Now)

These **7 site and site-oversight roles** are active across Login, Navigation, RBAC, and Admin pickers (`ACTIVE_SITE_ROLES` in `src/config/roles.ts` and `backend/src/lib/roles.ts`):

| # | Role Key | Display Title | Scope | Core Responsibilities |
|---|---|---|---|---|
| 1 | `executive` | Executive Director | All org projects | Portfolio oversight, financial & PO approvals, weekly reports, insights, user/org administration |
| 2 | `project_lead` | Project Lead | All org projects | Multi-project operational oversight, 3D community & tower models, Work, Stores, Passes, Inspections, NCRs, Material Use, Invoices, Files, Chat, task/issue/RFI/pass/NCR creation & PO decisions |
| 3 | `project_manager` | Project Manager | Assigned project(s) | Site decisions, PO creation from indents, week plan & headcount oversight, rework & material hold resolution, stores, passes, invoices, files, team & chat |
| 4 | `qc` | QA/QC Team | Assigned site | Pre-pour & post-work inspections, stage checklists, NCR raising & rework verification, site drawings, chat |
| 5 | `safety` | Safety Officer | Assigned site | Safety issues, hazard tasks, NCRs, site safety updates, chat |
| 6 | `site_engineer` | Site Engineer | Assigned villas / floors | Monday week plan, daily worker headcount, stage starts & QC inspection requests, store material requests, extra-material returns to warehouse, material passes, chat |
| 7 | `stores` | Store In-charge | Assigned site store | Site warehouse ledger, issuing against site requests, checking in extra materials returned from site tasks/issues/units, live stock runway & low-stock indents, incoming PO Goods Receipt Notes (GRN), Need/Gate/Transfer/Return passes, chat |

### Priority Deep-Production Build Order
1. **Batch A (Current)**: Store In-charge (`stores`), Project Manager (`project_manager`), Project Lead (`project_lead`) — complete production UI, Android M3 / iOS HIG typography, `+FAB` workflows, 3D visibility, and 100% live Cloudflare D1/R2 sync.
2. **Batch B (Next)**: Executive Director (`executive`), Site Engineer (`site_engineer`), QA/QC Team (`qc`), Safety Officer (`safety`).

---

## Phase 2 — Deferred Roles (Turned Off via Feature Flag, Preserved in DB)

The following **6 roles** are turned off in Phase 1 (`DEFERRED_ROLES`) and hidden from login quick-fill, active navigation, and new user onboarding role pickers. Their historical rows and contractor/vendor organization links remain intact in Cloudflare D1 (`orbit-prod-db`) so nothing breaks and they can be re-enabled per tenant in Phase 2 without data migration:

| Role Key | Display Title | Planned Phase 2 Activation |
|---|---|---|
| `procurement` | Procurement / Head of Purchase | Centralized multi-site RFQ, vendor comparison, rate contracts |
| `commercial` | Commercial / Cost & Bills | Dedicated QS billing desk, contractor RA reconciliation & payment runs |
| `package_manager` | Package Manager | Trade-package scheduling (MEP, Facade, Elevators) |
| `survey` | Survey Team | Dedicated digital stakeout & total-station marking workflow |
| `contractor` | External Contractor | Partner portal for crew counts, NCR fixes, and RA bill submission |
| `consultant` | External Consultant | External architectural/structural RFI & drawing revision sign-off portal |

---

## Phase 3 — Super-Admin Onboarding Console (Planned)

Built on top of the `companies` multi-tenant schema (`slug`, `status`, `plan_tier`, `active_roles_json`) and `super_admin` role support prepared in migration `0009`:
- Create and suspend client organizations (tenants).
- Enable/disable role sets per tenant (`active_roles_json`).
- Provision client projects (Villa communities, High-rise towers, Mid-rise blocks), BOQ imports, and initial Executive/PM/Project Lead mobile numbers directly into Cloudflare D1.
