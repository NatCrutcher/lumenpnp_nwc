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

## Bench Findings So Far

Manual §5.2 run with N045 on the fiducial PCB (steady-state vacuum, continuous valve):

| Height above touch | Reading |
|---|---|
| 0.00 (touching) | −7100 |
| +0.02 | −6800 |
| +0.04 | −5600 |
| +0.07 | −5250 |
| beyond | ~flat |

So the seal transition is about 50–70 µm wide, and the signal swing across it is
~1900 counts. That is a sharp knee by the checklist's standard. Two caveats:

- These are steady-state readings. Sniffle reads at the end of a 300 ms valve pulse
  from a just-started pump (`probePartOffVacuumLevel`, dwell 0 → read before the valve
  closes). The −5150 part-off threshold was tuned for that pulsed case. The free-air
  plateau above, −5250, would already read "part on" against that threshold, which
  would abort the first sniffle step. Re-run the ladder with the **Part Off test
  button** at each height so the numbers match what the probe loop will see, then
  pick the sniffle threshold (or a dedicated N045 part-off range) from that curve.
- "No change until 2–3 jogs of 0.01 mm" is Z quantisation, not sensor lag. See below.

### Z Step Resolution

From the Marlin config the LumenPnP build uses (MarlinFirmware/Configurations
2.0.9.4, `config/examples/Index/REV_03`):

| Item | Value |
|---|---|
| `DEFAULT_AXIS_STEPS_PER_UNIT` Z | 40 steps/mm |
| Z driver | TMC2209, `Z_MICROSTEPS 8`, `Z_CURRENT 800` mA, `INTERPOLATE true`, stealthChop |
| Implied mechanics | 200 full steps × 8 = 1600 steps/rev ÷ 40 = 40 mm/rev, a 20T GT2 pulley |
| Full step | 0.200 mm |
| Commanded resolution | **25 µm per microstep** |

Marlin rounds each target to the nearest whole microstep, so a 0.01 mm jog moves
0 or 25 µm depending on the accumulated fraction. That is exactly the 2–3 jogs per
visible change. The driver's internal 256-microstep interpolation smooths motion but
adds no commanded resolution.

Can it step finer? Commanded resolution can be raised in firmware (`M350 Z16` plus
`M92 Z80` gives 12.5 µm; `M350 Z32` with `M92 Z160` gives 6.25 µm), and `M500` to
keep it. Whether that helps is a different question: microstep **accuracy** on a
1.8° motor under spring and rocker load is typically a tenth of a full step or so,
i.e. ~20 µm, independent of microstep count. Finer microsteps reduce quantisation of
the probe ladder but do not improve where the axis actually stops. Recommendation:
keep 25 µm for now, use a 0.05 mm sniffle increment (2 microsteps, always moves), and
let the 20× repeatability test in #49 tell us whether the axis, not the resolution,
is the limit. Revisit `M350` only if the measured σ is at the quantisation floor.

Also from the same config: no Marlin backlash compensation, stealthChop on Z with
hybrid threshold off, `Z_HYBRID_THRESHOLD 3` mm/s unused. Worth checking `M503` and
`M122` on the bench to confirm the running firmware matches (the machine could be on
different values after an `M92`/`M500`).

### Additional Discussion

Finer microsteps do reduce average error, just not by much. The section overstates its case when it says finer steps "do not improve where the axis actually stops." What is true is that the total error is roughly the quadrature sum of two independent terms: quantisation of the target, and the mechanical error of the motor and rocker. Quantisation error for a uniform rounding is about 0.29 of the step size RMS.
  ┌────────────────┬──────────────────┬────────────────────────────────────────┬───────────────────────────────────┐
  │   Microstep    │ Quantisation RMS │ Total RMS if mechanical error is 20 µm │ Total if mechanical error is 5 µm │
  ├────────────────┼──────────────────┼────────────────────────────────────────┼───────────────────────────────────┤
  │ 25 µm (1/8)    │ 7.2 µm           │ 21.3 µm                                │ 8.8 µm                            │
  ├────────────────┼──────────────────┼────────────────────────────────────────┼───────────────────────────────────┤
  │ 12.5 µm (1/16) │ 3.6 µm           │ 20.3 µm                                │ 6.2 µm                            │
  ├────────────────┼──────────────────┼────────────────────────────────────────┼───────────────────────────────────┤
  │ 6.25 µm (1/32) │ 1.8 µm           │ 20.1 µm                                │ 5.3 µm                            │
  └────────────────┴──────────────────┴────────────────────────────────────────┴───────────────────────────────────┘

So the benefit is real but only visible if the mechanical term is already small. That is exactly what the 20× repeatability test in #49 is meant to tell you, and it is why the document says measure first. If σ comes out near 7 µm, the axis is quantisation-limited and M350 Z16 is a free win. If σ is 15 to 20 µm, the change will not show up.

One thing worth adding to the writeup: the TMC2209 is already interpolating to 256 microsteps internally, so changing M350 from 8  to 16 does not change how the motor is physically driven at all. It only changes which targets Marlin is allowed to command. That means the usual objections to fine microstepping, reduced incremental torque per step and stiction swallowing single steps, already apply today at the current level. The change is nearly free: the step rate doubles, which is irrelevant at Z speeds, and you keep the sniffle increment at 2 or more microsteps so a single probe step always overcomes friction.

A 0.9° motor is a different kind of improvement, and a better one. Every mechanical error term on the motor side scales with the full step size, not with the microstep count:

  - Microstep nonlinearity is a fraction of a full step. Halving the full step halves it in µm.
  - Load-induced lag is an electrical angle set by the ratio of load torque to holding torque. With 0.9°, one electrical cycle covers half the mechanical angle, so the same lag is half the µm.
  - The friction dead band, where the rotor can settle anywhere without the motor noticing, also halves in µm for the same friction and torque.

So a 0.9° motor at 1/8 gives 12.5 µm commanded resolution and roughly halves the mechanical noise floor, where finer microstepping only shrinks the quantisation term. It is the drop-in equivalent of adding a 2:1 belt reduction. Costs to weigh:

  - Firmware becomes M92 Z80 (or M350 Z16 and M92 Z160 if you want both). Homing and soft-endstop values are in mm so they do not change.
  - Torque falls off at speed sooner because the electrical frequency doubles for the same mm/s. Z moves on this machine are short and slow, so check the Z max feedrate and acceleration in the Marlin config before worrying, but I would not expect a problem.
  - Pick a motor whose rated current suits the existing 800 mA RMS TMC setting, roughly a 1.2 to 2 A rated NEMA 17 0.9° part, rather than one of the 0.9 A rated ones that are common in the cheap 0.9° range.
  - Holding torque per frame size is similar between 1.8° and 0.9° parts, so the spring-loaded rocker should hold fine.

The caveat that applies to both is that the motor may not be the dominant error source at all. The Z path is motor, belt, rocker pivot, then the nozzle slide, and belt stretch under the varying spring load plus any play in the rocker or slide would show up as repeatability noise that neither change touches. Two additions to the #49 test would separate these: approach the same target only from above versus alternating directions to expose backlash, and compare σ at two different Z heights to see if it tracks the spring load. If σ is large and direction-dependent, it is mechanical downstream of the motor and the fix is in the rocker, not the driver.

My recommendation matches the writeup's sequence but with a different framing: run the repeatability test as planned, treat M350 Z16 as a cheap first experiment rather than something to avoid, and put the 0.9° motor on the list as the change to make if σ turns out to be motor-limited rather than quantisation-limited.

### Firmware Update

Tracked as [#60](https://github.com/NatCrutcher/lumenpnp_nwc/issues/60). The running
firmware was verified as sphawes/Marlin `rev05` (commit 7776c73, 2024-09-19) from the
`M115`/`M122` output below. `M350` is not compiled in for UART TMC drivers and EEPROM is
off, so the change was a two-line rebuild: `Z_MICROSTEPS 8 → 32` and Z steps/mm
`40 → 160`. **Done 2026-09-15**, built on the Windows laptop. Z command resolution is
now 6.25 µm.

Resolution decision: the z1 axis Resolution stays at 0.0001 like every other axis.
The field only feeds `coordinatesMatch()` (move needed? soft-limit hit? position report
drifted?), never the command or the DRO, and 0.00625 cannot be expressed in the
`%.4f` move format. Revisit only if position-report drift resets appear in the log.

### Direction Of Approach

Every pick and place is a plunge from Safe Z, and every sniffle probe steps downward.
For one nozzle, only the downward-approached position matters, so a constant backlash
is absorbed by whatever Z reference that nozzle was calibrated with, as long as that
reference was also captured moving down. Backlash compensation and the hysteresis loop
are therefore **dropped** from the plan. Two things survive:

- **Capture rule.** Every Z captured by hand (feeder pick Z, board Z, head-offset Z,
  touch location) must end with a downward jog. Overshoot upward and come back down
  if needed. A Z captured after an upward jog embeds the 22–43 µm hysteresis.
- **The rocker.** N1 down is z1 negative and N2 down is z1 positive, so the two
  nozzles sit on opposite sides of the hysteresis. Homing approaches negative, so N1's
  frame is native and N2 carries the constant part in its head-offset Z. That is fine
  if the head offset was captured by plunging N2 down, and it is what per-nozzle
  sniffle calibration (#49 on both nozzles) makes automatic.

One measurement remains, because the hysteresis grew with move length (22 µm short,
43 µm long): sniffle approaches in 0.05 mm steps but placement approaches in one
plunge. If the final position depends on the last move's length, probed Z and
placed Z differ. Test: DTI at one spot, 10× arrive by a single plunge from Safe Z,
10× arrive by a 0.05 mm step ladder from 0.5 mm above. The mean difference is the
value for the sniffle Final Adjustment field; the spreads say whether either
approach needs a slow last segment.

### Vacuum Forces On Z

Two effects raised on the LumenPnP Discord, both measurable with the DTI:

- **Shaft lift.** The shaft bore is at vacuum and the hose connects at the top, so
  atmosphere pushes the shaft toward the hose: pressure difference × bore area, about
  0.2 N for a 2 mm bore at 60 kPa. It only moves the tip if it exceeds the compliance
  spring preload. Lift scales with vacuum level, so it is ~40% larger sealed than
  open on N045 (−7100 vs ~−5000). Sniffle already includes most of it (valve pulsed
  during the probe); placement carries the sealed value; at release the shaft drops
  back and presses the part into the paste.
- **Pull-down with a wide tip.** Near a flat surface the tip's annular face sees low
  pressure and atmosphere pushes the head onto the plate: ~40 mm² on an N75, up to
  2 N. The tip is already on its lower stop, so this loads the belt and rocker. The
  probe reads "sealed" slightly above true contact by compliance × force, a per-tip
  constant absorbed by the per-tip touch location as long as each tip calibrates
  itself.

Tests, all at one fixed commanded Z near Z 4:

1. **Lift.** DTI on the tip end face in free air. Read pump off, pump on with tip
   open, pump on with the tip sealed by tape. N045 and N24; N75 if fitted. Under
   5 µm on all closes the question.
2. **Pull-down.** DTI on the shaft collar with the tip 0.05 mm above a flat plate,
   pump off then on. Any downward movement is belt/rocker compliance. Repeat with
   N75 for the worst case.
3. **Placement condition.** Test 1 sealed reading with a real part, N045 with an
   OSLON 1414.

Corrections if the numbers say so:

- Lift over ~10 µm: stiffer compliance spring or a preload shim. Software can only
  absorb a constant and this term varies with seal quality.
- Compliance under pull-down: nothing to correct if every tip is calibrated on the
  plate it will be probed against. If the belt term is large, a second firmware build
  moving Z from stealthChop to spreadCycle is the candidate (stiffer position hold
  under changing load).

### Backlash Compensation

Optional, harmless with the constant part and the right sign, and it protects any Z
captured after an upward jog. Cost: one hysteresis loop, five cycles at ±1 mm, for
magnitude and sign. If enabled: `DirectionalCompensation` on z1 only (z2 is mapped),
then recapture the N2 head-offset Z before anything in #20 or #49 is captured, since
the offset shifts N2's frame by a constant.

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
- While set up: switch repeatability over 10 homes, the plunge-vs-ladder test, the
  three vacuum-force tests, the optional ±1 mm hysteresis loop, and thermal drift
  (§5.1 A, C).
- Adjust the switch, then re-capture N2 head-offset Z, fiducial Z, feeder Z, board Z.
- Capture and enable z1 soft limits via Issues & Solutions (Kinematics milestone).
  These are the crash guard for any probe depth, so they must precede #49.
- Fold in the Y-low soft limit (post-#21) and the `b` rotation-limit mismatch. The
  X/Y hard-stop review is unrelated to Z; do it if time allows, do not let it block.

Do #20 before capturing any touch location: soft limits and safe zone are raw
coordinates, and the touch location is meant to be captured once and never re-probed.

### Bench session B: touch knee

The first pass is done (see Bench Findings). Remaining: repeat the ladder with the
pulsed Part Off test at 0.025 mm steps (one microstep) on plate, bare FR4, mask, and
wet paste, and 10× at one spot to get σ. Outcomes:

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



## Plan Actions

### M115 Command

```
> M115
FIRMWARE_NAME:Marlin bugfix-2.1.x (Sep 19 2024 13:39:21) SOURCE_CODE_URL:github.com/MarlinFirmware/Marlin PROTOCOL_VERSION:1.0 MACHINE_TYPE:LumenPnP EXTRUDER_COUNT:0 AXIS_COUNT:5
Cap:QUOTED_STRINGS:1
Cap:SERIAL_XON_XOFF:0
Cap:BINARY_FILE_TRANSFER:0
Cap:EEPROM:0
Cap:VOLUMETRIC:0
Cap:AUTOREPORT_POS:0
Cap:AUTOREPORT_TEMP:0
Cap:PROGRESS:0
Cap:PRINT_JOB:1
Cap:AUTOLEVEL:0
Cap:RUNOUT:0
Cap:Z_PROBE:0
Cap:LEVELING_DATA:0
Cap:BUILD_PERCENT:0
Cap:SOFTWARE_POWER:0
Cap:TOGGLE_LIGHTS:0
Cap:CASE_LIGHT_BRIGHTNESS:0
Cap:EMERGENCY_PARSER:0
Cap:HOST_ACTION_COMMANDS:0
Cap:PROMPT_SUPPORT:0
Cap:SDCARD:0
Cap:REPEAT:0
Cap:SD_WRITE:0
Cap:AUTOREPORT_SD_STATUS:0
Cap:LONG_FILENAME:0
Cap:LFN_WRITE:0
Cap:CUSTOM_FIRMWARE_UPLOAD:0
Cap:EXTENDED_M20:0
Cap:THERMAL_PROTECTION:1
Cap:MOTION_MODES:0
Cap:ARCS:1
Cap:BABYSTEPPING:0
Cap:CHAMBER_TEMPERATURE:0
Cap:COOLER_TEMPERATURE:0
Cap:MEATPACK:0
Cap:CONFIG_EXPORT:0
ok
```

### M122 Command

```
> M122
X	Y	Y2	Z	I	J
Address		0	0	0	0	0	0
Enabled		true	true	true	true	true	true
Set current	800	1000	1000	800	200	200
RMS current	795	994	994	795	183	183
MAX current	1121	1402	1402	1121	258	258
Run current	25/31	17/31	17/31	25/31	5/31	5/31
Hold current	12/31	8/31	8/31	12/31	2/31	2/31
CS actual	12/31	8/31	8/31	12/31	2/31	2/31
PWM scale
vsense		1=.18	0=.325	0=.325	1=.18	1=.18	1=.18
stealthChop	false	false	false	true	true	true
msteps		64	64	64	8	8	8
interp		true	true	true	true	true	true
tstep		max	max	max	max	max	max
PWM thresh.
[mm/s]
OT prewarn	false	false	false	false	false	false
pwm scale sum	14	10	10	13	12	12
pwm scale auto	0	0	0	1	0	0
pwm offset auto	36	36	36	30	133	133
pwm grad auto	14	14	14	16	9	9
off time	4	4	4	4	4	4
blank time	24	24	24	24	24	24
hysteresis
-end		2	2	2	2	2	2
-start		1	1	1	1	1	1
Stallguard thrs	0	0	0	0	0	0
uStep count	302	278	814	368	144	112
DRVSTATUS	X	Y	Y2	Z	I	J
sg_result	2	0	0	134	222	224
stst
olb
ola
s2gb
s2ga
otpw
ot
157C
150C
143C
120C
s2vsa
s2vsb
Driver registers:
X	0x80:0C:00:00
Y	0x80:08:00:00
Y2	0x80:08:00:00
Z	0xC0:0C:00:00
I	0xC0:02:00:00
J	0xC0:02:00:00
Testing X connection... OK
Testing Y connection... OK
Testing Y2 connection... OK
Testing Z connection... OK
Testing I connection... OK
Testing J connection... OK
ok

```

