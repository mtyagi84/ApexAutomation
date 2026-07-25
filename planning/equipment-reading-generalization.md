# Equipment Reading Generalization — Design Plan

## Context

The Fermenter Hourly Reading design (Fermenter Master, Fermenter Parameter List/Link,
Fermenter Log Entry — live as pages 313/314/320/321/322 in `oravioerp`) was built
first for one equipment type. Reviewing five client requirement spreadsheets at
`E:\TBS_Cloud_Working\Surya\Req\` — `CPU.xlsx`, `Ethanol Plant logbook.xlsx`,
`ETP.xlsx`, `New Distillation logbook.xlsx`, `WTP.xlsx` — showed the same shape
("parameters tracked per named equipment/stage, read on a cadence") recurs across
many more plant areas: WTP (Raw Water, Softener, Boiler Water, D.M Water), New
Distillation (11 named columns/units), Fuel Ethanol Plant (8 named units), ETP (Raw
Spent Wash, Buffer Tank, Digester Outlet), CPU (similar staged treatment process).

The live app had already started down a path of copy-pasting the Fermenter pattern
per new equipment type — `RIM_WTP_TYPE_PARAMETER` is a structural clone of
`RIM_FERMENTER_TYPE_PARAMETER` (its page's internal region is even still named
`fermenter-parameter-list`, left over from copy/paste). A separate, genuinely generic
`RIM_EQUIPMENT` table already exists but is orphaned — nothing links it to parameters
or readings. Continuing to clone the pattern per type would mean a new
`RIM_DISTILLATION_TYPE_PARAMETER`, `RIM_ETP_TYPE_PARAMETER`, `RIM_CPU_TYPE_PARAMETER`
etc. every time — this plan replaces that with one consolidated, reusable design.

**Nothing from this area is live in production** — full freedom to drop and recreate
tables; no migration path needed.

## Resolved decisions

- **Cadence**: uniform 2-hourly readings (12 slots/day) across every equipment group.
  No per-group `READING_FREQUENCY` setting needed.
- **Day-start time**: uniform across every group (not per-group). Exact time —
  00:00 (Fermenter's existing convention) vs 05:00 (what 2 of the 3 hourly-cadence
  requirement sheets, New Distillation and Ethanol Plant, actually show) — **still
  open, confirm before building.**
- **Acceptable ranges**: many parameters in the requirement sheets carry a standard/
  acceptable range (e.g. WTP Raw Water "PH (7.5 to 8.5)"). This must be captured as
  real metadata now, not deferred — it lets the entry screen flag out-of-range values.

## Final schema (clean-slate rebuild)

- **`RIM_QA_PARAMETER`** — unchanged. Remains the one shared parameter dictionary.

- **`RIM_EQUIPMENT_GROUP`** (new) — `CLIENT_ID, PLANT_ID, GROUP_ID, GROUP_NAME,
  IS_ACTIVE` + audit columns. One row per plant area: Fermentation, WTP, New
  Distillation, Fuel Ethanol Plant, ETP, CPU, etc.

- **`RIM_EQUIPMENT`** (rebuilt, replacing the orphaned version) — `CLIENT_ID,
  PLANT_ID, EQUIPMENT_ID (VARCHAR2(6)), GROUP_ID, EQUIPMENT_TYPE, EQUIPMENT_CODE,
  EQUIPMENT_NAME, CAPACITY, CAPACITY_UNIT_ID, IS_ACTIVE` + audit. `EQUIPMENT_TYPE` is
  a sub-classification *within* the group that determines which parameter set
  applies — handles both patterns seen in the data: several equipment instances
  sharing one type (5 Fermenters), and equipment where each instance is effectively
  its own unique type (Distillation's 11 uniquely-named columns). Drops the orphaned
  table's `DEPARTMENT_ID`/`POWER_RATING`/`FUEL_TYPE`/`INSTALLATION_DATE` — rotating-
  machinery attributes that don't apply to most of what's being tracked here (Raw
  Water, Steam Header, etc.) and would just sit null. `EQUIPMENT_ID` as
  `VARCHAR2(6)` to match house convention (the orphaned table used `NUMBER`).

- **`RIM_EQUIPMENT_TYPE_PARAMETER`** (new, consolidating) — `CLIENT_ID, GROUP_ID,
  EQUIPMENT_TYPE, PARAMETER_ID, DISPLAY_SEQ, MIN_RANGE, MAX_RANGE, IS_ACTIVE` +
  audit. PK `(CLIENT_ID, GROUP_ID, EQUIPMENT_TYPE, PARAMETER_ID)`. Replaces both
  `RIM_FERMENTER_TYPE_PARAMETER` and `RIM_WTP_TYPE_PARAMETER` — every group uses this
  one table going forward, namespaced by `GROUP_ID` so two unrelated groups can't
  accidentally collide on a type name. `MIN_RANGE`/`MAX_RANGE` (nullable numbers)
  live here, not on `RIM_QA_PARAMETER`, since the same parameter (e.g. pH) has a
  different acceptable range depending on what it's measuring. A "Below X" style
  limit is just `MAX_RANGE` set with `MIN_RANGE` null.

- **`RID_EQUIPMENT_READING`** (new, consolidating) — `CLIENT_ID, PLANT_ID, LOG_DATE,
  SHIFT_ID, EQUIPMENT_ID, READING_SEQ (1-12, fixed), READING_TIME, PARAMETER_ID,
  READING_VALUE, RECORDED_BY, REMARKS` + audit. PK `(CLIENT_ID, PLANT_ID, LOG_DATE,
  SHIFT_ID, EQUIPMENT_ID, READING_SEQ, PARAMETER_ID)`. Replaces
  `RID_FERMENTER_HOURLY_READING`.

## The single reusable screen

One APEX page takes a `GROUP_ID` as an incoming parameter. Every menu entry (WTP →
Readings, Distillation → Readings, Fermentation → Readings, etc.) links to the *same
page number*, passing a different `GROUP_ID` value. On load the page:
- filters the Equipment dropdown to only equipment in that group
- loads the parameter set for the selected equipment's `EQUIPMENT_TYPE`
- renders the fixed 12-slot grid (same start time everywhere, per the resolved
  decision above)
- uses `MIN_RANGE`/`MAX_RANGE` to visually flag out-of-range entries
- picks up the group name for the page title/breadcrumb dynamically

This is the same "pass a value, one page serves many contexts" mechanic already used
elsewhere in this app (e.g. list pages linking to a shared edit dialog with an ID
passed in) — not a new or unusual pattern for this codebase.

Batch save reuses the same mechanism as the original Fermenter screen: the whole
grid posts as one JSON array, saved in a single PL/SQL transaction (see
`PKG_MANUFACTURING.SAVE_HOURLY_READINGS` for the pattern to generalize).

## Explicitly not touched

**`RIM_UTILITY_MASTER`** stays separate. It's a purchasable commodity/cost concept
(cost-per-unit, used for consumption/stock tracking), not a piece of equipment
generating QA readings — folding it in would recreate exactly the kind of conflation
this redesign is meant to eliminate.

## Explicitly deferred (not solved in this plan)

Pages 309–312 (Boiler Master) and 315–316 (Silo Master) likely fit this same generic
pattern too, but their table structure wasn't inspected this session. Worth folding
into `RIM_EQUIPMENT`/`RIM_EQUIPMENT_GROUP` later — not blocking this design.

## Drop list (clean slate — nothing here is live)

- `RIM_FERMENTER`
- `RIM_FERMENTER_TYPE_PARAMETER`
- `RID_FERMENTER_HOURLY_READING`
- `RIM_WTP_TYPE_PARAMETER`
- The orphaned `RIM_EQUIPMENT` (rebuilt per the schema above)
- `PKG_MANUFACTURING`'s fermenter-specific procedures (to be replaced by
  equipment-generic equivalents, e.g. `GET_EQUIPMENT(p_group_id)`,
  `GET_EQUIPMENT_PARAMETERS(p_group_id, p_equipment_type)`,
  `GET_EQUIPMENT_READINGS(...)`, `SAVE_EQUIPMENT_READINGS(...)`)

## Open items before coding

1. **Fixed day-start time**: 00:00 or 05:00 for the 12 reading slots (see "Resolved
   decisions" above — everything else there is settled, this one isn't yet).
2. Exact `GROUP_ID`/`EQUIPMENT_TYPE` codes for each new group (Fermentation, WTP, New
   Distillation, Fuel Ethanol Plant, ETP, CPU).
3. Whether to retire the old Fermenter-specific pages (313/314/320/321/322) and WTP
   pages (326/327) immediately once the new generic page is built, or leave them
   temporarily.

## Next step

Resolve the open items above, then build: `RIM_EQUIPMENT_GROUP` →
`RIM_EQUIPMENT` (rebuilt) → `RIM_EQUIPMENT_TYPE_PARAMETER` →
`RID_EQUIPMENT_READING` → generalized package → the one reusable reading-entry page,
tested first in `working-copy`, then copied into `oravioerp` via App Builder's
"Copy Page from another Application" (per the existing `apex validate`/`apex import`
+ copy-page workflow established for this app).
