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
Verified in the 2.6 source: the field only feeds `coordinatesMatch()` (move needed?
soft-limit hit? position report drifted?), never the command text or the DRO. The DRO
shows the coordinate OpenPnP commanded, not what the firmware did; the only position
read-back is the M114 on enable, and Marlin prints that with two decimals. Marlin parses
axis words with `strtof` and converts to steps with `LROUND(z * steps_per_mm)`, so the
existing `%.4f` format (0.1 µm) already resolves every 6.25 µm step; no fifth digit is
needed. Setting 0.00625 would gain nothing and would make Issues & Solutions propose
`%.3f` for Z (`digitsToExpress()` caps at four digits).

### Data Collection Settings

Settings for the accuracy, repeatability and hysteresis runs:

- Set the length display format to `%.4f` (Machine Setup → Preferences) so the DRO can
  show commanded Z on the 6.25 µm grid.
- Use increments that are multiples of 6.25 µm: 0.0125, 0.025, 0.05. A 0.01 jog is
  1.6 steps, so it physically moves 12.5, 6.25, 12.5, 6.25 … µm in alternation. The jog
  panel increments are fixed, so drive a ladder by typed coordinates or a script.
- Record the physical commanded Z as round(Z × 160) / 160, not the DRO value.
- Confirm with `M503` that the running firmware reports Z160 before the run.

G-code for the ladder, typed into Machine Setup → Driver → GcodeDriver → Console. The
machine must be homed first. Absolute mode is what OpenPnP leaves the controller in, so
either style below works; the relative one is less error-prone for a ladder. Z is 160
steps/mm, so every target that is a multiple of 0.00625 lands on a whole step. Feed
F60 (1 mm/s) keeps each step slow; the firmware's Z cap is 500 mm/s (`M203` is in
units per second), so nothing clamps these feeds.

```
M503                     ; confirm "M92 ... Z160.00"
G90                      ; absolute
G1 Z4.00000 F600          ; start of ladder, arrive from above
M400                     ; finish move
G1 Z3.99375 F60          ; one microstep down (6.25 µm)
M400
G1 Z3.98750 F60          ; two
M400
G1 Z3.98125 F60          ; three
M400
M114                     ; reports Z to 0.01 only; do not use it as the record
```

Relative form, one microstep per line:

```
G91                      ; relative
G1 Z-0.00625 F600
M400                     ; finish move
G1 Z-0.00625 F600
M400
G90                      ; back to absolute before handing control to OpenPnP
```

The console bypasses OpenPnP's coordinate tracking. Finish every ladder by moving to
the exact Z the DRO showed before the first console command (`G1 Z<dro value>` then
`G90`), or by homing, before jogging from the GUI again. `M400` is needed because the
console returns on `ok`, which Marlin sends when the move is queued, not finished.

### Effective Z Motion

`F` in Marlin G-code is always mm per minute (G94 units-per-minute mode is the only
mode Marlin implements), so `F600` is 10 mm/s. `M203` is mm/s and `M204` is mm/s².
OpenPnP keeps its own settings in mm/s and mm/s² and multiplies the feed by 60 when
it builds the `MOVE_TO_COMMAND`. Three layers set what a Z move actually gets; the
tightest wins.

| Layer | Feed | Acceleration |
|---|---|---|
| OpenPnP z1 axis (`machine.xml`) | 200 mm/s = `F12000` | 250 mm/s² = `M204 S250` (1000 until 2026-09-22) |
| OpenPnP stock default for a new axis | 250 mm/s | 500 mm/s² |
| Marlin cap, Z (`DEFAULT_MAX_FEEDRATE`, `DEFAULT_MAX_ACCELERATION`) | 500 mm/s = `F30000` | 10000 mm/s² |
| Marlin default travel accel (only until the first OpenPnP move) | — | 2500 mm/s² |
| **Effective on every OpenPnP Z move** | **200 mm/s, never reached** | **250 mm/s²** |

Neither Marlin cap bites; the z1 axis fields are the real values. An earlier draft of
this section read the Z cap as 500 mm/min. The `M503` header says `units/s` and
`M203` is documented as units per second (`M200-M205.cpp:174`), so it is 500 mm/s.
At 250 mm/s² the axis would need 80 mm to reach 200 mm/s, so a ~22 mm plunge from
the safe zone to a pick Z is triangular: it peaks near 74 mm/s and takes about 0.6 s
(at the old 1000, 148 mm/s and 0.3 s).
Machine speed is 1.0 and no part overrides speed; the speed slider scales feed
linearly and acceleration by its square, so 0.5 gives `M204 S250`.

`M204 S` is Marlin's legacy form and sets both `P` (print) and `T` (travel)
(`M200-M205.cpp`, `GcodeSuite::M204`). With no extruder every block is a travel
block (`planner.cpp:2504`), so `T` is the value in use, and `M204 S`, `M204 T` and
`M204 P… T…` are equivalent here. `M503` reports `P R T` only, never `S`. The `M503`
taken on 2026-09-22:

```
M203 X1500.00 Y1500.00 Z500.00 A50000.00 B50000.00    ; units/s
M201 X10000.00 Y10000.00 Z10000.00 A10000 B10000       ; units/s²
M204 P250.00 R3000.00 T250.00
M205 D20000.00 S0.00 T0.00 J0.01
```

`M204 P250 T250` is not a firmware default (those are 2000 and 2500). It is the last
move OpenPnP sent: 1000 × 0.5². The x and y axes (then both 1000) use
OneSidedPositioning with a `backlash-speed-factor` of 0.5, so the final segment of every X/Y move goes out at
speed factor 0.5 (`AbstractMotionPlanner.java:582`, acceleration scaled by the square
in `Motion.java:292`), and a 50 % jog does the same. Every OpenPnP move re-sends
`M204`, so the console value is only ever the last move's. EEPROM is off in this
build, so nothing set by `M201`, `M203` or `M204` would survive a reset anyway.

For the bench: any acceleration change goes in the axis field in OpenPnP (Machine
Setup → Axes → z1 → Acceleration), not in Marlin. Console `G1` lines without a
preceding `M204` run at whatever the last OpenPnP move set: the z1 value after a
Z-only jog, the X/Y backlash value (500 × 0.5² = 125 since 2026-09-22) after any X/Y
move.

### DTI Session 2026-09-16

Data: `docs/Z-DTI-Tests-2026-09-16.csv` (six tests, N1, dial test indicator reading in
mils to 0.05 mil = 1.27 µm). "Err" in the sheet is DTI travel minus commanded travel, so
a negative Err means the tip ended **lower** than commanded. Each test was re-zeroed
(the DTI reading at Z 0 is 2.4, 2.5, 4.3, 4.9, 15.4 and 9.5 mil across the six tests),
so absolute positions cannot be compared between tests, only within one.

Headline: the axis is far better than the 20 µm mechanical floor assumed above. The
limits now are a slow downward drift of roughly 1 µm per cycle, a 10–30 µm loss on
direction reversal, and a 30 µm transient overshoot at F600.

#### Linearity

Plunge from +1.0 mm to each target in turn, F600.

| Ladder | Steps | Mean step | Step σ | Detrended residual σ |
|---|---|---|---|---|
| 6.25 µm | 14 | 7.0 µm | 2.3 µm | 1.6 µm |
| 12.5 µm | 18 | 12.4 µm | 2.9 µm | 2.5 µm |

Every 6.25 µm command produced a distinct move of 3.8–10.2 µm, so the 1/32 firmware
build resolves single microsteps under load. Microstep non-uniformity is about ±3 µm,
at the DTI's resolution. The 6.25 ladder's mean step of 7.0 µm is not a scale error:
its error column drifts −0.75 µm per cycle, the same drift seen in the repeatability
tests below, and the 12.5 ladder (+0.34 µm per cycle) shows a mean step of 12.4 µm.
Quantisation is no longer a factor in anything downstream.

#### Repeatability

| Test | n | Raw σ | Range | Drift per cycle | Detrended σ |
|---|---|---|---|---|---|
| 1.0 mm plunge to one target | 13 | 2.2 µm | 6.4 µm | −0.53 µm | 0.8 µm |
| 0.5 mm above, 10 × 0.05 mm steps | 12 | 5.5 µm | 17.7 µm | −1.39 µm | 2.3 µm |

Same-direction arrival repeats to about 1 µm once the drift is removed, which is at
the DTI's resolution. The stepped approach is noisier, 2.3 µm, and drifted almost three
times faster. Both tests were monotonic in the same direction: the tip sat lower every
cycle. Rows were about 15 s apart and the tests were run in file order, so the drift
is also 2–6 µm per minute if it is time-based rather than per-move.

The plunge-vs-ladder offset the earlier plan asked for is not extractable from this
session because the DTI was re-zeroed between the two tests.

#### Drift

Four of the six tests show a monotonic downward creep of 0.5–1.4 µm per cycle (the
6.25 ladder, both repeatability runs, and the zero readings of the hysteresis loop,
which fell 15 µm over 19 moves). The 12.5 ladder, run second and straight after the
first, does not, which argues against a steady thermal ramp. Candidates, in the order
worth testing:

- **The DTI mount.** The indicator is stuck to the 6 mm aluminium build plate with
  thin double-sided tape. Adhesive tape under a side load creeps for hours, and the
  direction (indicator sinking, reading as the tip going lower) fits. This is the
  cheapest thing to rule out and the most likely.
- **Hold-current sag.** See Hold Current below. It settles within seconds of each
  stop, so it cannot accumulate across cycles on its own, but it would show as the
  needle creeping for the first few seconds after every arrival, and a reading taken
  at a variable moment after the stop adds noise.
- **Thermal.** Motor and driver warm the rocker arm or belt. A 100 mm aluminium arm at
  23 µm/m/K needs only ~0.5 K per µm, but the non-drifting second test makes a steady
  ramp unlikely.
- The compliance spring or shaft slide settling under repeated impacts at F600.

Placement consequence if the axis really moves: a 20-minute job could see the tip
20–40 µm lower than at calibration, comparable to the whole squish window in #11, and
sniffle at MachineHome would not catch it. The drift test below decides this.

#### Hold Current

The TMC2226 drops from run current to hold current after standstill. In this build
(`trinamic.cpp`): `TPOWERDOWN(128)`, about 2 s after the last step, then the current
ramps down in steps set by `iholddelay(10)`. Z hold is `HOLD_MULTIPLIER 0.5`, and the
M122 above confirms it: run 25/31, hold 12/31. With the head's spring load on the
rocker, half the current means twice the load angle, so the rotor sags toward the
load by a few µm, which is what the needle shows over the 30 s after a stop.

There is no runtime G-code for it: `M906` sets run current, hold stays at the
multiplier. The fork's `Configuration_adv.h:2896` already carries a commented
`Z_HOLD_MULTIPLIER`; setting it to `1.0` is a one-line rebuild in the #60 style. Cost
is Z motor and driver heat at standstill, which the thermal candidate above argues
against. The 2026-09-17 static test showed no settling term (first reading 28 s after arrival
equalled the arrival reading), but the 2026-09-23 vacuum ladders, with the tip loaded
near the plate, did show about 0.3 mil (7.6 µm) of relaxation within 5–10 s of every
stop, before a reading could be taken. It is real, small, and a constant for any
reading taken relaxed, while a job acts within the 2 s full-current window. Treat it
as a constant; the multiplier stays at 0.5 unless a #60-style rebuild is happening
anyway, in which case `Z_HOLD_MULTIPLIER 1.0` removes it.

Where it matters even if small: any Z captured by hand after a pause (feeder Z, board
Z, touch location) embeds the sagged position, while a job arrives and acts within
the 2 s window at full current. That is a constant, absorbed by whatever reference
was captured the same way, so it only bites if references are captured inconsistently.

#### Hysteresis

Loop at F60: 0 → −Δ → 0 → +Δ for Δ = 6.25 µm to 200 µm, no plunge, direct moves. Lost
motion per move, computed from consecutive DTI readings:

| Move | Same direction as previous | Reversal |
|---|---|---|
| 6–12 µm | 4–5 µm | 6–17 µm |
| 25–37 µm | 6 µm | 12–13 µm |
| 50–75 µm | 7 µm | 17–18 µm |
| 100–150 µm | 4 µm | 21–23 µm |
| 200–300 µm | 0 µm | 30–31 µm |

Same-direction moves lose nothing beyond drift and DTI resolution. A reversal loses
10–30 µm, and the loss grows with the length of the move, matching the 22 µm short /
43 µm long observation from the previous session. Pure backlash would be a constant, so
the length dependence is unexplained; it may be the drift adding to a constant of
about 10 µm, since the longer moves were also the later ones. This does not change
the Direction Of Approach conclusion: everything that matters arrives downward.

#### Speed And Overshoot

1.0 mm plunge at each feed, DTI needle watched for the transient past the final
reading:

| Feed | mm/s | Overshoot |
|---|---|---|
| F30–F200 | 0.5–3.3 | none seen |
| F400 | 6.7 | 7.6 µm |
| F600 | 10 | 30 µm |
| F600, 10 mm plunge | 10 | 23 µm |
| F600, 0.1 mm plunge | 10 | 30 µm |
| F200, 0.1 mm plunge | 3.3 | 3.8 µm |

Final positions were the same at all speeds within the drift, so the overshoot is a
transient, not a settling error. It does not depend on move length, so it is not a
planner effect; it is the head's kinetic energy at 10 mm/s going into the belt,
rocker and compliance spring after a near-instant stop. Two things bear on real
placements:

- The console tests ran with whatever acceleration the last OpenPnP move had set:
  1000 mm/s² after a Z-only jog, 250 after any X/Y move (see Effective Z Motion).
  Which one the F600 rows saw was not recorded, so the 30 µm belongs to one of the
  two and the sweep must set `M204` explicitly. Real plunges are much faster than any
  row here, about 150 mm/s peak on a 22 mm plunge, with the same 1000 mm/s² stop. The
  last 10 ms of every stop, 10 mm/s to rest over 50 µm, are identical whatever the
  approach speed; what a real plunge adds is 140 ms of constant-force deceleration
  before that. Whether the F600 rows stand in for a placement is a row in the sweep.
- 30 µm at 10 mm/s is 3 ms of extra travel. Whether that presses the part 30 µm
  deeper into paste or drives the tip into a part at impact depends on where the
  compliance spring is on its stroke, which the DTI on the tip cannot see.

Agree that acceleration, not feed, is the knob. The impulse the belt sees is set by
the deceleration; halving the feed only quarters the energy while a ten-fold lower
deceleration stretches the stop over 100 ms, longer than any plausible belt/rocker
resonance period. The overshoot column was read from 240 fps slow-motion video, so
the peak is real to about one frame (4 ms). Caveat: the DTI plunger has its own mass
and spring, and a 10 mm/s stop can bounce the needle on its own. The acceleration
sweep below separates the two, because a DTI artefact would not respond to `M204`.

#### Next Data

Requested, in priority order. All on N1 with the same DTI setup, zero **not** reset
between tests that are meant to be compared.

1. **Drift, no motion.** Done 2026-09-17 with a clamped DTI; see the next session.
2. **Acceleration sweep.** Done 2026-09-22 as far as needed; see Acceleration
   Tuning.
3. **Plunge vs ladder, interleaved.** Alternate: 1.0 mm plunge, read; up 0.5 mm,
   10 × 0.05 mm steps down, read. Ten pairs, no re-zero. Drift cancels in the pairwise
   difference, which is the Final Adjustment value for sniffle.
4. **Reversal at fixed length.** Dropped 2026-09-22: every Z that matters arrives
   downward (see Direction Of Approach), so the length dependence is academic.

Record a timestamp per row in future sheets. The 10 × 0.05 mm test ran rows 1–5 at
F600 and rows 6–12 at F60 for both the 0.5 mm rise and the steps; no offset appears at
the switch, so the stepped arrival is feed-independent between 1 and 10 mm/s within
the drift. Next session: the DTI moves from tape to a steel clamp before anything
else is measured.

### DTI Session 2026-09-17

Data: `docs/Z-DTI-Tests-2026-09-16.csv` from row 106 (the earlier rows repeat the
09-16 tests). DTI clamped to the build plate, no tape. Readings estimated between
0.5 mil marks. Plunge from +10 mm to Z 0 at F300, then three phases:

| Phase | Duration | Head | Drift | Rate | Residual σ |
|---|---|---|---|---|---|
| Static | 34 min | sitting at Z 0 | −33 µm | 0.94 µm/min | 0.8 µm |
| Lift 3 s, plunge, read | 13 min | at Z 0 except 3 s per minute | −9 µm | 0.74 µm/min | 0.9 µm |
| Lift, wait, plunge, read | 27 min | at Z +10 between reads | −6 µm | 0.30 µm/min | 0.3 µm |

Total over 75 minutes: −52 µm, tip lower.

#### What It Says

- **The tape was most of the 09-16 drift.** Per-cycle drift on 09-16 was 2–6 µm/min;
  with the clamp it is under 1 µm/min. The mount is now good enough.
- **Hold-current sag is negligible.** The first reading, 28 s after the plunge, was
  identical to the arrival reading and the next was 1.3 µm lower, on the same line as
  the rest. There is no fast settling term to see. `Z_HOLD_MULTIPLIER` stays at 0.5;
  drop that item.
- **The drift is linear, not settling.** 67 points over 34 min fit a straight line
  with 0.8 µm residual, which is the reading resolution. Nothing exponential, so it
  is not a spring, belt, or plastic part relaxing after the plunge. A steady rate over
  half an hour is what a slow temperature ramp or a continuously loaded polymer
  creeping looks like.
- **Roughly two thirds of it depends on the head being down.** Parking at +10 mm
  between reads cut the rate from 0.9 to 0.3 µm/min. The clean split candidates are
  the loads that differ between Z 0 and Z +10: the belt and rocker holding against
  the return spring at full extension, and the DTI plunger pushing up on the tip and
  its compliance spring. The remaining 0.3 µm/min is there either way: frame,
  extrusions, plate support post, bench, or a morning warm-up curve that had not
  finished. Time-of-day is a confound, since the lifted phase was also the latest.
- **Repeatability is unchanged.** Plunge-to-plunge scatter about the drift line is
  under 1 µm in both plunge phases, the same as 09-16.

#### Consequence

A placement job does not sit at Z 0; it spends most of its time at Safe Z and plunges
for a fraction of a second. So the job-time rate is the 0.3 µm/min figure or below,
which is 10 µm over a 30 minute job, plus whatever the slow term does across a day.
That is inside the ±50 µm squish window in #11 by a wide margin **as long as the Z
reference is fresh at job start.** What the data cannot say is the day-to-day term:
whether a feeder Z taught on Monday is still right on Friday. That is the number that
decides how much sniffle has to do.

The "more drift than I'd want" reading is right for hand-taught references that are
hours or days old, and wrong for within-job drift, which is already small. The
machine's stiffness is not the issue; the age of the references is.

#### Recommendations

Decision 2026-09-22: the Z reference will be a sniffle calibration before each job
(#49). That makes items 4 and 5 below moot and they are dropped; no more drift
measurements. Items 1–3 stand. The next bench work is Vacuum Forces On Z.

1. **Stop chasing the drift mechanically for now.** 0.3–0.9 µm/min is well inside
   what a fresh per-session reference absorbs. A beefier frame would reduce a term
   that is not yet the limiting one.
2. **Make the Z reference per session, not per machine.** That is #49 as already
   planned: `ContactProbeNozzle`, VacuumSense, trigger `MachineHome`, touch location
   on the build plate. The probe senses the same chain as placement (motor, belt,
   rocker, tip, compliance spring, plate), so it tracks whichever of these is
   drifting. Every hand-taught Z then only needs to be right relative to the plate at
   the moment it was taught, and the probe at home carries the rest.
3. **Periodic re-probe exists only by script.** The 2.6 triggers are `Manual`,
   `MachineHome`, and `NozzleTipChange` (`ReferenceNozzleTip.java:149`); there is no
   interval trigger. `ContactProbeNozzle.calibrateZ(ReferenceNozzleTip)` is public
   (`ContactProbeNozzle.java:689`), so a `Job.Placement.Complete` script can call it
   when more than N minutes have elapsed since the last probe. At 12 s per probe and
   the measured rates, every 30 minutes is plenty; `NozzleTipChange` as the trigger
   gives a similar cadence for free on jobs that swap tips. Write the script after
   #49 passes its 20-home validation, not before.
4. **Dropped 2026-09-22.** Measure the day-to-day term. Same clamp, head parked at Safe Z, machine
   enabled but idle: read the DTI at start, after 1 h, and next morning. Then one
   plunge and read. If the overnight change is under 30 µm the daily re-probe covers
   it; if it is 100 µm or more, feeder and board Z need re-teaching against the probe
   more often than once per session and #51 (board probing) moves up the list.
5. **Dropped 2026-09-22.** One more split, cheap. 20 min static with the DTI on the rocker arm or nozzle
   holder casting instead of the tip. If the 0.9 µm/min survives, the tip and
   compliance spring are cleared and the belt/rocker or frame own it; if it drops to
   0.3, the DTI load on the compliance spring is creeping the tip and placement (no
   sustained load) does not see the extra term at all.
6. **Acceleration.** Done 2026-09-22, z1 at 250 mm/s², overshoot 6.4 µm. See
   Acceleration Tuning.

### Acceleration Tuning

**Done 2026-09-22.** z1 acceleration 1000 → 250 in the axis field. Overshoot at
F600 fell from 30 µm to about 6.4 µm (0.25 mil, the DTI's reading limit) on 0.1, 1.0
and 10 mm plunges alike. Not zero, but inside the drift and hysteresis terms, so it
is good enough for now; the cost is about 1.2 s per placement (see Cost). The
remaining sweep rows (2500, 500, 100, the real-plunge row and the head-casting row)
were not run. Getting the time back, by sneak-up or a different motion control type,
is tracked as [#61](https://github.com/NatCrutcher/lumenpnp_nwc/issues/61); see Sneak-Up. y went 1000 → 500 in the same
session because 1000 felt abrupt on 1 mm steps.

The placement-Z term this addressed was the 30 µm transient at F600. Acceleration is
the knob, and it lives in OpenPnP, per axis, not in Marlin (see Effective Z Motion).
The sweep measures it; the two sections after it, Axis Field and Sneak-Up, are the
ways to apply the result.

#### Sweep

Console, DTI on the tip, N1, no re-zero. Use a 1.0 mm plunge, not 0.1 mm: at
1000 mm/s² the axis needs 50 µm to reach 10 mm/s, so a 0.1 mm move is already
triangular at 1000 and at lower accelerations never gets near F600, which would
confound the acceleration rows with the feed rows already taken. A 1.0 mm plunge
reaches 10 mm/s at every acceleration down to 100 (0.5 mm needed).

```
G90
M204 S1000               ; row value; S sets P and T, T is the one in use
G1 Z<target+1.0> F600
M400
G1 Z<target> F600
M400                     ; overshoot from video, final from the DTI
```

Rows: `M204 S` at 2500, 1000, 500, 250, 100, three plunges each. Then two rows
outside the console:

- **Real plunge.** Head at Safe Z over the DTI, machine speed 100 %, type the target
  into the Z DRO. This is the move a placement makes: 1000 mm/s², ~150 mm/s peak,
  22 mm. If its overshoot matches the console row at 1000, the console rows stand in
  for placements. If it is worse, repeat the sweep as DRO plunges with the z1
  acceleration field changed between rows.
- **DTI on the head casting**, real plunge, to see how much of the transient is the
  compliance spring rather than belt and rocker.

Pass: overshoot under 10 µm with the final position unchanged from the 1000 row
within drift.

#### Cost

A plunge from the safe zone to a pick Z is about 22 mm and, with a 200 mm/s feed, is
triangular at every acceleration below about 1800 mm/s²:

| z1 acceleration | Peak speed | One 22 mm move | Added per placement (4 Z moves) |
|---|---|---|---|
| 1000 (until 2026-09-22) | 148 mm/s | 0.30 s | — |
| 500 | 105 mm/s | 0.42 s | +0.5 s |
| 250 (now) | 74 mm/s | 0.59 s | +1.2 s |
| 100 | 47 mm/s | 0.94 s | +2.6 s |

#### Axis Field

Machine Setup → Axes → z1 → Acceleration. One field, every Z move including retracts
and sniffle steps. Cheap down to 500; 250 costs more than a second per placement.

#### Sneak-Up

`DirectionalSneakUp` on z1 keeps the plunge at 1000 and slows only the last segment.
Verified in `AbstractMotionPlanner.java:500-610`: the move is split `sneak-up-offset`
before the target, the first part runs at the commanded speed and the second at
`backlash-speed-factor`, which scales feed linearly and acceleration by its square.
It needs a non-zero `backlash-offset` or the whole branch is skipped (`:504`); one
microstep, 0.00625 mm, is enough, and it is absorbed by the capture rule because it
is added to every move in that direction alike. N2 moves the opposite way on z1, so
the offset lands on N2's retracts rather than its plunges; the sneak-up itself runs
in both directions for both nozzles.

Sizing, last segment 0.5 mm, from z1's 200 mm/s and 1000 mm/s²:

| Speed factor | Last-segment accel | Peak speed in last 0.5 mm | Time per segment |
|---|---|---|---|
| 0.1 (the field's current value) | 10 mm/s² | 2.2 mm/s | 0.45 s |
| 0.3 | 90 mm/s² | 6.7 mm/s | 0.15 s |
| 0.5 | 250 mm/s² | 11 mm/s | 0.09 s |

The sneak-up also ends every retract, so a placement pays four segments: 0.6 s at
0.3, comparable to the axis field at 500, but the arrival is an order of magnitude gentler
than anything in the sweep. The two moves are sent back to back and `M400` follows
the pair (`NullMotionPlanner.java:50`), so Marlin junction-blends them; the slow
block's entry speed is capped at its own feed, so the slow segment stays slow.
Confirm on the DTI before trusting it.

The axis field at 250 was taken without running 500 (see the top of this section),
so sneak-up is the candidate for buying the 1.2 s back if placement time ever
matters, alongside a look at the driver's motion control type. Deferred to
#61. z1 currently holds `DirectionalCompensation`, factor 0.1, offset 0,
which is inert.

#### Y Axis

Y is 1000 mm/s² in the same field on the y axis (x and y both run 200 mm/s). The Y
feel is unrelated to the Z work and can be changed on its own. A coordinated move is
limited by whichever axis reaches its own limit first, so lowering y also softens
diagonal moves while x can stay at 1000; the x and y backlash segments already run
at 250 (factor 0.5). No firmware setting is involved: the `M201` caps of 10000 never
bite, `S_CURVE_ACCELERATION` is not compiled in, and `M205 J` junction deviation only
acts between queued moves, which the null planner never leaves queued. Set to 500 on
2026-09-22 and kept. Cost at 200 mm/s: a 20 mm feeder-to-feeder move goes from 0.28 s to 0.40 s, a
200 mm move from 1.2 s to 1.4 s, so 0.25–0.4 s per placement over its two X/Y moves.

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

#### Results 2026-09-23

Data: `docs/Z-DTI-Tests-2026-09-16.csv` rows 192–245. DTI on the tip end face for the
lift test, on the shaft collar for the pull-down and knee ladders. Vacuum readings are
steady state with the valve open. The DRO steps were 0.01 mm, which the 6.25 µm grid
turns into alternating 6.25/12.5 µm moves (±2.5 µm on any single row; corrected below
where it matters). Readings were taken after the hold-current relaxation of about
0.3 mil (7.6 µm), see Hold Current.

**Lift (test 1).** Tip in free air, vacuum off → on with the tip open → on with the
tip taped shut:

| Tip | Open tip | Sealed | Sealed vacuum |
|---|---|---|---|
| N045 | 4 µm up | **53 µm up** | −7350 |
| N24 | 0 | **107 µm up** | −7180 |

Far above the 10 µm line. Lift is not proportional to vacuum: the open tip reads
about 73 % of the sealed level yet lifts almost nothing, so the compliance spring's
preload is close to 70 % of the sealed force and only the last 30 % moves the shaft.
The two tips are on different nozzles, so the 2× between them is two springs, not tip
geometry (a tip-aperture force would differ 28× between N045 and N24). Implied spring
rate is under 1 N/mm. With the tip sealed against the plate (ladder rows 3.94–3.92),
N045 lifted only 13–18 µm at −7060: the shaft rises until the seal leaks, then hovers.

**Pull-down (test 2).** N24 at 0.06 to 0 mm above the plate, vacuum on: the shaft
moved 1–2.5 µm **up**, never down, at −4500 to −4970 (the tip does not seal on the
plate; the taped value is −7180). Belt and rocker compliance under this load is below
the DTI's resolution. N75 not tested; N24 is the widest tip in use, so drop it.

**Vacuum knee, N045.** Plateau −5350 ± 10 from 0.35 mm above the plate down to
0.10 mm, a gentle rise to −5916 at 3.97, a jump to −6882 at 3.96, saturation at
−7050..−7090 from 3.95. Mechanical contact (collar stops following the DRO) at
3.93–3.94. The part-on-high threshold of −5800 is crossed between 3.98 (−5745) and
3.97 (−5916): 17 counts per µm against ±10 counts of plateau noise, so the sniffle
trigger point is repeatable to about 1 µm at steady state. It sits 35–45 µm above
mechanical contact, a per-tip constant the probe reference absorbs.

**Vacuum knee, N24.** No plateau. The reading climbs from −1121 at 0.23 mm above
contact to −1892 at 0.06 mm, then −2577, −2994, −3528, −4518 over the next 40 µm,
and reaches −4971 at contact (4.00). The wide annulus throttles flow long before it
seals. The part-on-high threshold of −3500 is crossed at about 4.035, on the steepest
part of the ramp (about 50 counts per µm), 35 µm above contact. Usable, and the
0.3 mm start offset is safe: at 0.13 mm above the tip still reads −1277, inside the
part-off range (low −2500), while 0.05 mm above (−2577) would already fail the
first-step part-off check.

#### What It Means

- **Shaft lift moves the part only while the vacuum holds it.** Every hand-taught Z
  (feeder, board, head offset) is captured with the vacuum off and the shaft on its
  lower stop. When the head stops at placement Z with a sealed part, the part is
  50–100 µm above the taught depth. Then the valve opens, the spring pushes the shaft
  back toward its stop at about 0.2 N, and the part goes with it until the shaft
  lands on the stop or the paste pushes back harder. Paste yields far below 0.2 N on
  a 1414-sized footprint, so the part ends at the taught depth and the lift becomes
  placement **force**, not a position error. Squish is then set by the taught Z, and
  it is independent of how well the part seals.
- **So no Z correction.** A per-nozzle offset of −40/−80 µm would be added to a
  position the release already restores, and would over-squish by that amount.
  Dropped. This also means the lift does not explain "parts placed slightly high";
  the zero part heights in #11 and references captured after an upward jog remain
  the candidates for that.
- **Two conditions to verify, cheap.** (a) The shaft returns fully: repeat the lift
  test and read the DTI after vacuum off; the shaft seal's friction could hold it
  up, and the spring force at the stop is only the preload. (b) It returns within
  the 1000 ms place dwell: same test with the valve switched and the needle watched.
  If either fails, the preload shim below becomes the fix; if both pass, the #11
  squish ladder on the 9LED board is the only remaining check.
- **Sniffle is unaffected.** The probe fires with the tip open (N045 at −5350, 5 µm
  of lift), so it references the vacuum-off geometry, which is the geometry the part
  ends up in after release.
- **Preload shim, only if the return test fails.** Raising the preload above the
  sealed force zeroes the lift outright, at the cost of a higher force before the
  tip yields on contact, from ~0.2 N toward ~0.3 N.
- **Both nozzles' knees pass.** Sharp for N045, a steep ramp for N24; both trigger
  30–45 µm above contact and both are inside the "sharp knee, σ ≤ 50 µm" gate. #49
  can proceed with the thresholds as they are; the remaining caveat is the pulsed,
  cold-pump reading in the loop, which the Part Off test button at 0.3 mm above the
  plate should confirm before the 20-home validation.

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

Firmware ranges, the travel split, soft limits and the level Safe Z (#46) are in
[Motion Limits](../Motion-Limits.md).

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

Done for N045 and N24 on the plate at steady state (Vacuum Forces On Z, Results
2026-09-23): both pass. Remaining, and optional: the pulsed Part Off test at 0.3 mm
above the plate to confirm the first-step part-off read with a cold pump, and a
spot check on mask or wet paste if #49's validation shows a surface dependence.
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

