# Z Height Work: Sequencing and Critique

## Context

Three open issues touch placement Z: #20 (Z travel split between N1/N2, no Z soft
limits), #49 (vacuum "sniffle" probing to sense nozzle Z), and #11 (a single "paste
squish" placement offset plus real part heights). Satellites: #50 (manual recheck of
nozzle Z), #51 (probe PCB flatness), #55 (bottom-camera autofocus part height), #46
(park heads centred), #57 (part-off probe reads a cold pump).

The only observed symptom on record is "parts placed slightly high" on the 9LED board
and the OSLON 1414 sticking (#24). Nothing yet says how big the Z error is, what sign
it has, whether it is constant, per-home, or per-location. That gap is the main thing
the current issue set misses.

## What The Code Actually Offers

Verified against OpenPnP 2.6 source at 5bd404c, not the wiki:

- `ContactProbeNozzle` with method **VacuumSense** supports only **nozzle-tip Z
  calibration** against a fixed touch location (`ContactProbeNozzle.java:589-715`).
  Feeder-height and part-height probing require `ContactSenseActuator`
  (`isFeederHeightProbingNeeded` / `isPartHeightProbingNeeded` return false for
  VacuumSense; `isPlacementCompatible()` is ContactSenseActuator only). So sniffle
  cannot learn part heights or feeder Z at pick/place. The setup checklist §5.4
  ("Part Height Probing → Each Time") will silently do nothing.
- One sniffle step = pump on + valve pulse (`part-off-probing-milliseconds`, 300 ms on
  N045) + read + `sniffleDwellTime` (250 ms default). At 0.05 mm increments over a
  1 mm depth that is ~20 steps, ~12 s per calibration. Fine for a MachineHome trigger.
- Every step starts the pump with `pump-on-wait-milliseconds="0"`, so the cold-pump
  drift in #57 (~1000 counts) is inside the loop. The N045 part-off threshold is
  −5150; a cold open tip read −4670..−4856 on 2026-09-13. Margin exists but is not
  generous, and the first step must read "part off" or the probe aborts.
- The calibration offset is applied to every nozzle move but **not** to Safe Z, soft
  limits, or the safe zone, which stay in raw axis coordinates. Guard:
  `maxZOffsetMm = 2.0`. `z-calibration-fail-homing="true"` means a failed probe fails
  homing.
- `contactProbeCycle(Location)` is public, so #51 (PCB probing at 3–4 points) is a
  short script once #49 works. There is no leveling consumer for the result in stock
  2.6; per-placement Z in board.xml is the only per-location Z the placement path
  reads (`Utils2D.calculateBoardPlacementLocation`, scalar sum).
- Upstream PR openpnp#1939 (placement offset) is still open, last touched 2026-07-04.

Current config state (`config/machine.xml`): both nozzles are plain `ReferenceNozzle`;
all six tips have touch location (0,0,0) and Manual Z trigger; z1 has no soft limits;
N2's only Z trim is head-offset −0.17 from a one-time fiducial capture; 12 real parts in
`parts.xml` have height 0.0; feeder pick Z spans 3.7–4.6 mm by hand teaching.

## Recommended Sequence

### Now, off machine

1. **#11 part heights.** Fill the 12 zero-height placeable parts (d05, k0B, k18, k20,
   n03, n06, n0B, p01, r17, v00, w01, z00) and caliper the OSLON 1414 and fine-pitch
   parts. Record provenance in `~/dev/parts/make_openpnp_xml.py` (catalog column wins
   over regen, `resolve_height()` :211-236). Zero-height parts drive the body into the
   board and undersize dynamic Safe Z, so this is a correctness fix regardless of the
   rest.
2. **Write the missing Z characterisation issue** from checklist §5.1–5.2
   (`docs/lumenpnp-4.1-setup-checklist.md:207-281`). Acceptance gates already exist
   there: dial-indicator σ ≤ 50 µm, vacuum touch knee σ ≤ 50 µm on paste. This is the
   experiment that decides whether #49 is worth doing and how tight #11's window is.

### Bench session A: #20 plus characterisation

Same fixture (dial indicator on the aluminium plate), one session:

- Measure the N1/N2 travel split (#20 procedure). Decide the switch position; #19
  needs ~3 mm more N1 reach, which says which way to trade.
- While set up: switch repeatability over 10 homes, Z backlash (z1 has
  DirectionalCompensation with offset 0.0, i.e. none), and thermal drift (§5.1 A–C).
- Adjust the switch, then re-capture N2 head-offset Z, fiducial Z, feeder Z, board Z.
- Capture and enable z1 soft limits via Issues & Solutions (Kinematics milestone).
  These are the crash guard for any probe depth, so they must precede #49.
- Fold in the Y-low soft limit (post-#21) and the `b` rotation-limit mismatch. The
  X/Y hard-stop review is unrelated to Z; do it if time allows, do not let it block.

Do #20 before capturing any touch location: soft limits and safe zone are raw
coordinates, and the touch location is meant to be captured once and never re-probed.

### Bench session B: touch knee

Checklist §5.2 by hand: jog down in 0.05 mm steps from 1 mm above the plate reading the
vacuum sensor, on plate, bare FR4, mask, and wet paste. Repeat 10× at one spot.
Outcomes:

- Sharp knee, σ ≤ 50 µm → proceed to #49.
- Mushy or σ > 50 µm → skip #49, do #50 manually, and spend the effort on fixture
  flatness and #11 instead.

### #49 sniffle Z calibration

- Convert **both** nozzles via Issues & Solutions (`ContactProbeNozzle.addConversionIssue`),
  method VacuumSense. Doing N2 too lets each nozzle absorb the switch variance with its
  own sign and retires the never-re-verified −0.17 head offset.
- Settings to start: increment 0.05 mm, start offset 0.3 mm, depth 1.0 mm, dwell
  250 ms, final adjust 0. Set a non-zero `pump-on-wait` or confirm the first step reads
  "part off" cold.
- Touch location on the aluminium plate, captured once with the probe button, then
  trigger MachineHome. Never press the probe button again.
- Validate: 20 consecutive homes, compare probed Z to the dial indicator, σ target
  ≤ 25 µm. Confirm feeder pick and board Z still land correctly (offset should be ~0 on
  the session the touch location was captured).
- Close #50 when this passes.

### #11 placement offset

After the Z reference is stable (post A, ideally post #49):

- Pull openpnp#1939 onto a test branch of the fork (per the contribution workflow
  memory), build, run the §5.5 squish ladder (+0.10 / +0.05 / 0 / −0.05 mm) on the 9LED
  board, and report on the PR.
- Add a `Job.Placement.BeforeAssembly` logging script so the effective placement Z per
  part is in the log every run. Cheap, stock 2.6, gives the run-to-run record even
  before the PR lands.
- Note `place-retry-z-step 0.05` already lowers on retry; the offset applies on the
  first place.

## Missing Ideas

- **Diagnose before building.** Nothing measures the actual error. Session A/B does.
- **Per-placement Z from a probed plane** would give real leveling on stock 2.6:
  #51 probes 3–4 board points, a script fits a plane and writes placement Z into the
  board's placements at job start. This is the only path to leveling without Java
  changes, and it reuses #11's generator work. Defer until #49 and #51 exist.
- **Fixture flatness** likely dominates: 0.7 mm feeder spread and the IPC bow allowance
  both exceed the ±50 µm squish window. Clamping and a flat holder may beat any probe.
- **Tip seal vs tip end.** Sniffle senses the seal point with some spring compression,
  not the free tip end. Consistent, but the touch reference must be captured with the
  same tip type used for placement, or per-tip via a template tip.

## Skip or Defer

- **#55 autofocus**: defer; no focus provider configured, waiting on lens. Low value.
- **#51 PCB probing**: defer until #49 works; then a 20-line script.
- **#50 manual recheck**: fallback only; close when #49 passes.
- **#20 X/Y hard-stop review**: same session if convenient, not a Z prerequisite.
- **#46 heads centred**: unrelated to accuracy; leave.

## Deliverables When Executing

1. New issue: Z characterisation (checklist §5.1–5.2 as acceptance).
2. Comments on #49, #20, #11 with the sequencing and the VacuumSense limitation.
3. Correct checklist §5.4 (Part Height Probing does nothing with VacuumSense).
4. parts.xml height fixes via the generator.

All GitHub posts drafted for review before posting, per the bench conventions.
