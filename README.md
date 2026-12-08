# IVAO SO – Event & Mission Generator

Web tool for the IVAO Italy Special Operations staff. From the event type and the list of participants it builds a complete training event: scenario, flights and tasks, serials, maps, **Masterplan PDF** (laid out like the SO template), **PowerPoint decks** (generic scenario and mission briefing) and a **public page** for participants.

- Live preview: https://claude.ai/artifact/U1xmPaGxN7WGa96h6WFsHo (staff view: add `#staff`)
- Staff tutorial (Italian): https://claude.ai/artifact/HdLXByYpT1NifAANHaS7uh

## How it works

Single self-contained page (`index.html`, vanilla JS, no build step). CDN libraries: Leaflet 1.9 (map), pptxgenjs 4 (decks), pdf-lib + fontkit (masterplan). Fonts and logo are in `fonts/` and `img/`.

Staff workflow, four tabs:

1. **Scenario** – event type (combinable: combat, training, civil), required roles, theatre and reserved airspace, threats (combat only), ATC/C2 positions → generic scenario used to announce the event.
2. **Participants** – pilots and controllers (manual, quantities, paste, CSV/JSON).
3. **Tailoring** – flights, tasks, task allocation, routes, frequencies built from who signed up.
4. **Export** – revisions (Rev.0, Rev.1…), masterplan section mask (NIL for empty sections), PDF, decks, public page.

Events are saved in the artifact's shared store (staff only) or in the browser, and can be exported/imported as JSON.

### Main code areas (in `index.html`)

| Area | What |
| --- | --- |
| Data tables | `AC` aircraft aliases/categories, `CATS` threat/need categories, `ROLES`, `TT`, `OBJT`, `PKG`, `THEATRES`, `AIRPORTS` |
| Airspace layer | `LIB()`, `RES()`, `parseAirspace`, `setAirspace`, `autoReserve`, containment checks, bullseyes, AAR/AEW tracks |
| Event profiles | `EVT`, `PROF()`, `REL()` (what is pertinent), `reqTasks`, `proposeC2`, `genEventElements` |
| Generation | `generateGeneric`, `genZones`, `genBackground`, `assignTasks`, `buildFlights`, `generateElements`, `buildC2`, `buildTexts(Sober)`, `tailor` |
| Outputs | `renderMap` (canvas), masterplan PDF (`MPSEC`, `mpOn`, `sec()`), decks, `renderPublic`, `buildPayload` |
| CAS / JTAC | `S.cas` prepared before sign-ups (tab "CAS / JTAC"), `genCAS`, `assignCAS`, `applyCAS`, `casNine`, `casGamePlan`, `casCheckIn`, `casSitUpdate`, `casPublic`, `exportJtacPack` (from the IVAO *Manuale Close Air Support v2.0*) |
| CSAR / MEDEVAC | `S.pr` prepared before sign-ups (tab "CSAR / MEDEVAC"), `genPR`, `assignPR`, `applyPR`, `prElevenLine`, `prBrief`, `prOscBrief`, `med9`, `sarneg`, `prPublic`, `exportPrPack` (from the IVAO *Manuale Personnel Recovery e Mil MEDEVAC v2.0*) |
| SAR civile | `S.sar` prepared before sign-ups (tab "SAR civile"), `genSAR`, `sarAreas`, `sarPattern` (SS/VS/TS/PS/OS), `assignSAR` (callsigns RESCUE INDIA LIMA/MIKE + letter), `applySAR`, `sarPlan` (search action plan), `sarTexts`, `sarPublic`, `exportSarPack` (from the IVAO *Manuale SAR, MED, HEMS, HOSP, HUM v2*) |
| AIB | `S.aib` prepared before sign-ups (tab "AIB"), `genAIB`, `aibGeom` (burned area, fronts, vegetation at risk, operations area, entry point, DOS), `aibWater` (scooping lake / sea / portable tank), `assignAIB` (CAN + number, registration + BAT, military OAT), `applyAIB`, `aibCard` (COAU air support request), `aibDosBrief`, `aibCrewBrief`, `aibPublic`, `exportAibPack` (from the IVAO *Guida alle operazioni BAT-AIB v2.0*) |
| Custom areas / NOTAM | `S.custom` (`cusFromParts` union outline of published areas with own vertical limits, `cusFinishDraw` drawn on the map, `cusFromScenario` convex polygon around the whole scenario (threat rings, areas, objectives, mission airspace, CAS / PR / SAR / AIB), max 10 vertices on whole minutes); an area created before the first generation sets `S.cusLock`: the scenario is centred on the custom areas, only they are reserved, published tracks / airway corridors are not used and levels are clamped to the custom limits (checkbox in the card); `notamList` one ICAO NOTAM per reserved / custom area and OAT corridor in use (Q-line, A, B/C from date + H-hour, E, F/G) in the Export tab and in the masterplan |
| Persistence | `save()` (current work), saved-events archive (`evSave`, `evLoad`, db or localStorage) |

Data contracts for the division database (zones, frequencies, ATC positions, bullseyes, tracks, navigation points): [`docs/DB_INTERFACE.md`](docs/DB_INTERFACE.md).

## Rules that must not break

- **Generated text is always English.** Italian is allowed only in the staff UI.
- **No participant names or VIDs in public outputs** (public page, decks, masterplan). Names appear in the staff briefing deck only when "with names" is ticked.
- **CAS 9-lines, targets and situation updates stay with staff and JTACs** (JTAC pack). Pilots get only JTAC frequencies, CP/IP, mission numbers, laser codes and blocks; `casPublic()` strips the rest from the public payload.
- **CSAR authentication (word/letter/number/color, challenge/password, duress, SARNEG), survivor positions and 9-line MEDEVAC stay in the PR pack**; pilots get only CSAR RV and SARDOT (`prPublic()`).
- **Briefings (v1.49)**: every deck (scenario, mission briefing, GCI pack) in PowerPoint or landscape PDF with one IVAO style (blue #0D2C99 + white, Poppins / Nunito Sans, no logo); the PDF is drawn from the same slide calls (`PdfDeck`). The GCI pack follows the briefing format, its `[....]` fields are fillable in the PDF; positions = the C2 rows of the event, type of control worked out per flight.
- **Place names (v1.55)**: `data/places.json` from GeoNames cities1000 (CC BY 4.0 – credit "GeoNames" on the map), rebuilt with `python3 tools/places_build.py cities1000.txt`; switch "Nomi delle località" in the map-style window; places usable as flight-plan points (VFR by name, IFR by coordinates).
- **VFR flight plans (v1.51)**: as the real Italian military ones – points by name (also with spaces), no DCT by default, areas one by one or together, `OPAREA/… HR FM hhmm TO hhmm`; real AFTN / ICAO plans can be pasted and then edited on the map (field 15 follows the route).
- **Flight plans (v1.49)**: an OAT work area in Italy written in field 15 is a route point at the area centre on the map and in the legs; option "Rotta senza DCT". The Export tab map is an overview of the event (no navigation points, flight-plan tracks, selectable layers).
- **Authentication (v1.48, Manuale Guidacaccia / CAS)**: RAMROD = a real word without repeated letters, new per event; authentication: 1st and 3rd of three consecutive letters, answer = the letter between; CAS abort code: the pilot gives the 1st and 3rd of three letters at check-in, the middle one only with the ABORT. No letter table, no digit RAMROD. GCI pack holds only the authentication chosen (RAMROD by default, SARNEG optional). Never in public data.
- **Civil SAR: real position of the persons in distress, their condition and the distress card stay in the SAR pack** (staff/RCC); pilots get only the general SAR procedure (`sarPublic()`), the search action plan is passed on frequency.
- **AIB: the fire evolution and injects stay in the AIB pack** (staff/DOS); pilots get fire location, OPAREA, DOS callsign / TBT and water sources (`aibPublic()`).
- **No invented ATC positions or frequencies.** Real APP/TWR/CTR come from the database or an imported file; otherwise they show TBC/TBD. Event roles (GCI, RCC, DOS, dispatch…) are exercise callsigns.
- **Everything stays inside the selected reserved areas** (R/D/TSA/TRA) unless it is published data (tracks, bullseyes).
- **Only what is pertinent to the event type is shown**; the rest is hidden or deselectable. Non-combat events use a sober briefing: no factions, threats or weapons.
- Fictional factions over real Italian airspace.

## Running and testing

```bash
npm install                 # playwright, pptxgenjs, pdf-lib (tests only)
npx playwright install chromium
npm run serve               # serves the repo at http://localhost:8765
npm test                    # browser tests: all event types, exports, no-names, no-Italian, save/load
npm run preview             # builds dist/index_pub.html (staff page + embedded demo scenario)
```

Tests run offline: Leaflet is replaced by `tests/mocks/lmock3.js`, other CDN calls are blocked. Paths can be overridden with `BASE_URL`, `NODE_MODULES`, `PLAYWRIGHT`, `CHROME` (see `tests/_env.js`).

## Status

Version 0.8. Open work and assumptions to verify: [`TODO.md`](TODO.md).


## Terrain data

Relief, elevations and run-in headings use the Copernicus DEM GLO-90 (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA), resampled to ~250 m tiles in `data/dem` by the GitHub Actions workflow `dem.yml` (`tools/dem_build.py`).

## Navigation data

Flight plans and the map layer "Navigazione" use `data/navdb.json` (`tools/navdb_build.py`), built from the IVAO Italy sector files (AIRAC 2612: VOR / NDB / fixes with the FRA flag, lower airways, military procedure points and gates – the last two unpublished) and the AIP Italia ENR 6.3.1 list of VFR reporting points. To update for a new AIRAC: replace the files in `data/nav_src`, run `tools/nav_build.py`, `vrp_build.py`, `mil_build.py`, `vfi_build.py`, `awy_build.py`, then `navdb_build.py`. ATC positions and frequencies come from the sector file `itfreq.frq` (`tools/atc_build.py` -> data/atc.json) and the ACC boundaries from `FRA.artcc` (`tools/acc_build.py` -> data/acc.json); both are folded into navdb.json. The ATS unit of each AIP area is read from the ENR 5.1.x remarks: `python3 tools/aip_extract.py <pdf> <raw.json>` for each PDF, then `python3 tools/aip_units.py <raw files…>` (adds `unit` to data/aip_zones.json; run it again after tools/aip_build.py).

## Kinds of use

A new event starts from the first screen: "Evento ufficiale della divisione" (division SO staff or an official SOG; only viewers who can edit the page), "Evento interno" (same generator, plain "Mission pack" documents, never published) and "Missione libera" (5 short steps for a mission flown alone or with other participants: flight plan, kneeboard, map and the area booking e-mail).

## Flight plans (v1.31)

The generator never proposes a route: every flight plan starts as departure → arrival ("DCT") and the route is built by the user on the map (drag the line, click points, search a point), one flight at a time, in the "Piano di volo" step of the simple mission or the "Piani di volo" tab of events. Each leg has a type: BOAT (OAT VFR below 2000 ft AGL, AT areas only), VOAT (OAT VFR up to FL285), IOAT (OAT IFR), VGAT (GAT VFR up to FL195), IGAT (GAT IFR: airways up to FL195, FRA above, EUROCONTROL validation). Field 8 (I / V / Y / Z + M or G) and the IFR / VFR and OAT / GAT change points of field 15 follow the legs; the other fields are proposed and can be edited. Procedure points (approach IAF / FAF, terminal fixes) are never used to snap a point. A flight without a route shows "Route to be filed by the flight" in the documents.

## RAD and hospital helipads (v1.32)

- `data/rad.json` – Italian part of the EUROCONTROL Route Availability Document (aerodrome connectivity, Annex 3A DEP / ARR, and the Italian conditions LI_LIM_AD, LI_TP), built with `python3 tools/rad_build.py RAD_<airac>.xlsx` at every AIRAC (the xlsx stays outside git). Used to warn when the first / last point of an IGAT route is not a RAD point of the aerodrome.
- `data/helipads.json` – hospital helipads of Italy from OpenStreetMap (data © OpenStreetMap contributors, ODbL 1.0), built by the workflow `helipads.yml` (`tools/helipad_build.py`, Overpass API) on push and monthly. Used for hospital transfer, HEMS and MEDEVAC destinations.

## Callsigns, bases, calibration (v1.33)

- `data/callsigns.json` – radio callsigns of the Italian units (staff list `RADIO_CALLSIGNS.xlsx`, public), built with `python3 tools/callsign_build.py RADIO_CALLSIGNS.xlsx`: the callsign of a flight comes from its base + aircraft (two digits, e.g. DARDO 01), field 7 uses the short FPL form (FRECC01) or the GAT callsign (IAM0401) when the plan is all GAT; QRA callsigns by base; Canadair numbers by base.
- Events: "Basi degli assetti" = only the departure / arrival bases of the participants (several, all equal, no meaning in the story); the base of each flight is automatic or chosen in the flights table. The RED airfields of the story are computed from the border.
- Simple mission "Calibration" (Navigation & Training): FLIGHTCHECK P-180 from LIRE; one or more checks (VOR / TACAN / NDB, ILS, PAPI, PAR) at one of the 19 military aerodromes, filtered by what each aerodrome has.

## RED aerodromes optional (v1.43)

- "Aeroporti RED nella storia" (Basi degli assetti) is chosen by the planner: remove / add aerodromes on the RED side of the border, or "Nessun aeroporto RED". Without a choice, only RED-side military aerodromes within 250 km of the front are proposed.

## Generic flight plans, CAPs in the documents (v1.41)

- After "Genera scenario", tab 4 has one generic flight plan per role of "Cosa serve" (callsign and aircraft to be confirmed); the routes are built as usual and go into the masterplan / Mission pack and the slides. When the participants are added, each flight takes over the route of its role.
- CAPs (phase-1 stations or scenario CAPs) are drawn on the PDF / slide maps and listed in a "CAP" table (masterplan) and slide, with the fix, inbound °M, leg, turn, levels and flight.

## CAP fix and racetrack (v1.40)

- The CAP is drawn like a holding: the anchor is the holding fix at the end of the inbound leg, the outbound leg is on the left (left turns) or right (right turns), arrows follow the turn.
- The fix can be typed in the CAP card: an existing point or radio aid (GIPUK, GHE), a reporting point name, coordinates (4530N01230E), radial / distance (GHE 270/25) or two radials (GHE R270 / ISA R180). The outputs write the fix with its coordinates.

## CAP stations from phase 1 (v1.39)

- Events that foresee a CAP (Air Defence & AEW or Interception with "CAP in volo", DCA roles): a CAP station is generated straight away in phase 1 and can be moved, turned and edited with the "CAP" map tool before the participants exist. At Adattamento the CAP flights take the stations first (or the flight chosen in the card); flights left over get a generated CAP.
- Simple combat missions (Interception, AEW / Air Defence, Strike / SEAD, CAS, CSAR, Maritime) have the "CAP" tool; a CAP is generated when the package has a DCA / OCA / escort flight.

## CAP set by hand (v1.38)

- Map tool "CAP" (in every mission that has a CAP or fighters that can fly one): drag the anchor to move a CAP, drag the ◆ handle to turn it (inbound track in 5° magnetic steps), or edit type, levels, inbound track ("verso la minaccia" = automatic), leg, turn and flight in its card; "Aggiungi CAP" + click on the map adds one, "Elimina" removes it, "Ripristina" goes back to the generated CAP.
- Manual CAPs are kept when the scenario is rebuilt and are never snapped by the generator; outside the reserved areas or the level band they get a warning. Map, masterplan, SPINS, GCI pack and kneeboard follow.

## Area search, change of mission type, SEAD / Strike variants (v1.37)

- Simple missions, step 3: the area search shows suggestions while typing; a click or ↑ / ↓ + Enter chooses the area directly.
- "← Cambia tipo di missione" is on the first screen of every kind of mission.
- SEAD / Strike: fixed and mobile SAM, planned and dynamic targets can be chosen together. Dynamic targets and mobile SAM get an inject for the AEW / GCI controller (time, coordinates, TOT window, retasked flight) in the GCI pack only.

## Route frequencies, pasted flight plans, two-part kneeboard (v1.36)

- The frequency list of a simple mission follows the route as if the flight had full ATC coverage: departure TWR / APP, the area units leg by leg (OAT legs → MIL sector of each ACC; GAT legs → civil ACC sectors, even with a military aircraft), the APP of aerodromes passed at low level, arrival APP / TWR. Frequencies only from the ATC data.
- A flight plan made with another tool can be pasted in the flight plan panel (whole ICAO message, route only, or the IVAO `.fpl` file): it replaces the generated plan for that flight, field 15 is filed as pasted, unknown points are listed as warnings. The generated plan is only a basic aid (no performance, level, airway, RAD / CDR or SID / STAR check) – the outputs say so.
- Kneeboard of a simple mission: part 1 = transit flight (flight plan, nav log, frequencies, emergencies from page 1), part 2 = the mission (Calibration: overview, "Calibration ATC", one page per check). Each frequency is written once. NDB checks use orbit / QDM / QDR, never radials or DME.

## Simple missions and calibration kneeboard (v1.35)

- A simple mission has no exercise name: its outputs use callsign + mission + date (e.g. `FLIGHTCHECK66_Calibration_KNEEBOARD.pdf`). KNOCK IT OFF only for tactical training; other missions: MAYDAY / PAN PAN, 7700, follow ATC.
- Calibration: the APP / TWR / GCA positions of the checked aerodrome go in the C2 list, serials and kneeboard (frequencies from the ATC data, TBC when missing). The kneeboard has one checklist page per check with the radio aid (TACAN channel and VHF, paired VHF computed from the channel), a drawing of the check and editable PASS / FAIL + remarks fields. FLIGHTCHECK flights use numbers 66–69.

## Hosting and access (v1.27)

- Static site (GitHub Pages of this repository): open `index.html`; no account, no server. The normal link opens the generator at the `user` level; the `sog` and `staff` levels open from private links (`#k=<key>`; only the SHA-256 of the keys is in the code). The public page of the published event is at `#evento` and reads `published/event.json`.
- Missions are saved in the browser and shared as `.soevent.json` files (format `ivao-so-event`, version 1) that never contain participants.
- Raw data sources (sector-file files, AIP / SUP PDFs) are not in the repository: the `tools/*_build.py` scripts rebuild the JSON in `data/` from source files kept by the staff.
