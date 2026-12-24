# 3D Print Fit

How to set up a printer, filament, and print profile so that mating parts fit the same way
every time, and how to design parts that care less when they don't. Written for the
[strip feeder](../cad/strip_feeder_adv/strip_feeder_adv_notes.md) dovetails, printed on a Prusa
MK3.5 and a Bambu X1C.

Status: this is a starting procedure. The numeric limits marked *start* are engineering
estimates to replace with measured values from the [log](#log).

## Core Ideas

**Reduce the variation first, then correct the mean.** A consistent 0.1 mm error is one number
in the slicer or CAD. An error that moves with color or plate layout cannot be compensated.
Pick the settings that vary least, even if their average is further off.

**Each error gets one correction.** Otherwise two settings fight, and every change upsets both:

| Error | Corrected by | Stored in |
|---|---|---|
| Axis squareness, belts, wobble | Mechanical service | Printer |
| Bead volume | Flow ratio (extrusion multiplier) | Filament preset |
| Corner bulge, line ends | Pressure advance (flow dynamics K) | Filament preset, per printer |
| Error proportional to length | Shrinkage % | Filament preset |
| Constant error per surface | XY contour and hole compensation | Process preset, per printer |
| Desired looseness | Clearance parameter | CAD |

Do not tune flow to fix a fit, and do not put printer error into the CAD clearance.

**Do not react to one print.** Adjusting after every bad part adds the noise of that part to
the next one. Change a setting only when the shift is larger than the repeat-to-repeat spread.

## Error Budget

For a joint whose profile lies in the XY plane, let every printed surface grow outward by `e`.
The tongue gets wider *and* the slot gets narrower, so the clearance normal to each flank drops
by `2e`, and side-to-side play drops by `4e / sin(angle)`. **Printing both halves with the same
filament does not cancel the error; it doubles it.** It only makes it repeatable.

For a 0.42 mm line at 0.2 mm layers, 1% extra flow widens a bead by about 0.004 mm. If the inner
walls block it, all of that goes outward:

| Change | `e` per surface | Play lost, 60° dovetail |
|---|---|---|
| Filament diameter +0.02 mm (2.3% area) | 0.009 mm | 0.04 mm |
| Flow 5% too high | 0.019 mm | 0.09 mm |
| Compensation wrong by 0.05 mm | 0.05 mm | 0.23 mm |

This counts one bead. Excess from inner walls and infill can push the outer wall further. So an
uncalibrated color can plausibly move a joint from loose to tight.

**Shrinkage is not the main cause at dovetail scale.** The marble PLA data in
[strip_feed_calcs.xlsx](../cad/strip_feeder/strip_feed_calcs.xlsx) (54.80 → 54.65,
120.00 → 119.71) averages to 0.26% if treated as pure scaling. A line through both points gives
0.21% scaling plus a constant −0.03 mm. That is about 0.02 mm over a 10 mm feature. Those two
points are on different axes, so treat the split as a hint; the [dimension plate](#coupons)
separates them properly.

## Known Causes

| Observed change | Likely mechanism | Response |
|---|---|---|
| Color | Pigment changes melt viscosity and shrinkage; diameter differs by spool | [Filament setup](#filament-setup) |
| Printer | Different motion, extruder, slicer, and presets | One process preset per printer |
| Classic or Arachne | Arachne varies line widths, so inner walls push differently | Choose one, then freeze |
| Precise Wall | Removes the outer/inner wall overlap (about 0.04 mm here), so less material pushes outward | Choose one, then freeze |
| More parts | Longer layers run cooler, and cooling slowdown changes wall speed; more travel and seams | [Match layer time](#plate-rules) |
| 90° rotation | Swaps X and Y errors, and an aligned seam can land on a mating face | [Rotate 180°](#plate-rules) |

## Coupons

[print_cal.scad](../cad/print_cal/print_cal.scad) makes three. Set `neck`, `depth`, `angle`, and
`slide` to match the real joint, then:

```bash
cd cad/print_cal
```

```bash
for p in dims ladder_xy ladder_z; do openscad -D "part=\"$p\"" -o $p.stl print_cal.scad; done
```

- **`dims`**: long and short, external and internal, in X and Y. Its flat top also shows surface quality.
- **`ladder_xy`**: one tongue gauge and seven slots, 0.05–0.35 mm clearance *per flank*, with the
  profile in the XY plane, so the flanks are vertical walls.
- **`ladder_z`**: the same joint with the profile standing in Z, so the flanks are stair-stepped slopes.

Use the ladder that matches the print orientation of the real joint. The **fit reading** `R` is
the smallest marked clearance where the gauge slides through the full length with thumb pressure.
Break the gauge's lead edges lightly, use the same gauge end each time, and let parts cool fully.
`R` is a functional measurement, and it is better than calipers for this job: calipers resolve
about 0.02 mm, bridge over ridges, and cannot reach a flank.

### Dimension Math

Measure at mid-height, away from seams and corners. Do X and Y separately. With `M60` and `M10`
the external readings and `H10` the closed 10 mm hole:

```text
scale   k  = (M60 - M10) / 50
outer   eo = (M10 - 10*k) / 2      positive = outside surfaces grew
hole    eh = (10*k - H10) / 2      positive = hole shrank

shrinkage setting    = 100% * k
contour compensation = -eo
hole compensation    = +eh
```

Check with the 30 mm window. Measure the **open 10 mm slots** too: a slicer treats an open slot
as part of the outer contour, so **hole compensation should not affect it**. The same goes for an
open dovetail slot in a feeder.

## Printer Setup

Do this once per printer, and again after belt, nozzle, or hotend work.

1. Service: clean the rails, check belt tension, tighten the nozzle hot, check for wobble.
2. Run the printer's own calibration (vibration/input shaper, bed level).
3. Fit a 0.4 mm nozzle that has not printed abrasives (glitter, glow, wood, carbon). Record its install date.
4. With one reference filament, finish [filament setup](#filament-setup) and [profile setup](#profile-setup).
5. Print **three** `dims` and three ladders in separate jobs. Record the mean and spread of `R`.
6. Compare X and Y. Slicer compensation applies equally to both axes, so if `eo` differs by more
   than 0.03 mm (*start*), fix the mechanics or lock part orientation.
7. Compare the diagonals of the 60 mm square: skew in radians ≈ difference / 85 mm. Skew barely
   affects a narrow dovetail, but it does matter over a long feeder.

If the three repeats spread more than one ladder step (0.05 mm), stop and fix the printer. No
filament tuning will hold on top of that.

**Prefer one printer per mating set.** Both printers can make feeders, but halves should not be
mixed until both printers read the same `R`.

## Filament Setup

Do steps 1–5 for each brand, type, and color, per printer. For a new spool of a known color, do
only step 6.

1. Dry it, and measure the diameter at five places over a meter or so. Reject wide swings.
2. Set the temperature with a tower, then **freeze it**. It affects every later step.
3. Calibrate pressure advance / flow dynamics. Save the value.
4. Calibrate flow by **top-surface smoothness**, coarse then fine. Between two equal results, take the lower flow.
5. Print `dims`. Set shrinkage from `k`. Ignore changes under 0.1%, which is about the caliper limit.
6. Print the ladder. Accept if `R` is within one step of the printer's reference value.

If step 6 fails, recheck flow and drying. If it still fails, do not bend the shared process
preset: save a filament-specific copy, or do not use that color for mating parts.

**Shortcut worth taking:** pick one or two approved colors for feeders, bought in quantity, and
use other colors only for parts that do not mate. Skipping a variable beats calibrating it.

**Automatic calibration:** a flow or dynamics calibration that runs at each print start can apply
a slightly different value every time. For fitted parts, use the saved manual values and turn the
per-print option off. The counterargument is that it catches spool drift, so if you prefer
it, leave it on *always* and let the three-print spread judge it.

## Profile Setup

Make one process preset per printer, such as `Fit-0.2-X1C`, and do not edit it casually. Export it
to this repo after each change so a difference can be diffed.

| Setting | Start | Reason |
|---|---|---|
| Wall generator | Classic | Constant line width. Design walls as whole numbers of lines |
| Precise Wall (X1C) | On | Less push on the outer wall |
| Wall order | Inner/outer/inner if offered, with 3+ walls; otherwise inner/outer | Outer-first is accurate on vertical walls but poor on overhanging flanks |
| Walls | 3–4 | Keeps infill away from the outer wall |
| Outer wall speed | 50–60 mm/s | Low enough that cooling slowdown rarely changes it |
| Layer height | 0.2 mm; 0.12 mm for Z-profile dovetails | See [orientation](#orientation) |
| Elephant-foot compensation | On, plus a chamfer in CAD | First-layer squish varies with the plate |
| Seam | Painted onto a non-mating face | "Aligned" moves when the part rotates |
| XY compensation | 0 until calibrated | Then set from `dims` |

Arachne is the reasonable opposing choice: it fills thin spring fingers better than Classic. If
the fingers come out weak with Classic, test Arachne rather than assuming.

### Choosing Settings

Test each candidate against the variation it must survive, not just once. For each candidate,
print two plates, each with a ladder at 0° and another at 90°:

| Plate | Color | Plate load |
|---|---|---|
| A | Reference | Ladders only |
| B | Worst-behaved color | Full plate |

Four candidates (Classic/Arachne × Precise Wall on/off) take eight plates. **Keep the candidate
with the smallest range of `R` over its four ladders**, not the one whose average is nearest zero.
Color and plate load change together here, so this ranks settings but does not say which factor
caused a shift. To find that out, print the other two combinations.

### Applying Compensation

1. Set contour and hole compensation from the average of X and Y.
2. **Confirm the sign and size.** Reprint `dims`. A change of +0.10 mm should move an external
   dimension by about +0.20 mm if the slicer applies it per side.
3. PrusaSlicer has a single XY size compensation for contours and holes. Set it from `eo`, and
   correct small holes in CAD.
4. Reprint the ladder and record the new `R`. This becomes the reference.

### Plate Rules

- **Rotate 180°, never 90°,** to fit more parts. This keeps each feature on the same axis. If 90°
  is unavoidable, print that way only after the 0° and 90° ladders agree within one step.
- **Match layer time.** In the slicer preview, color by speed. The outer wall should show the same
  speed for one part and for a full plate. If one part is slowed for cooling, print at least two
  or three, or lower the outer wall speed.
- **Put a ladder on the first full plate** of a new layout. If it reads as expected but the parts
  do not fit, the problem is in the design or the part, not the calibration.

## Top Surface

Read the surface before changing anything:

| Look | Cause | Fix |
|---|---|---|
| Ridges or plowed lines everywhere | Flow too high | Redo flow calibration |
| Gaps between lines | Flow too low, or damp filament | Redo flow; dry |
| Rough only near walls and corners | Pressure advance | Redo K |
| Bumps in the infill pattern | Too few top layers over sparse infill | 5–6 top layers (1.0 mm+), 15–20% infill |
| Isolated scars | Nozzle dragging during travel | Z-hop; avoid crossing walls |
| Even, fine line texture | Normal | Accept or iron |

Then try, in order of time cost: monotonic line pattern, one wall on top surfaces, top-surface
speed cut to about half, and top line width of 0.40–0.42 mm. Slowing only the top surface costs
little because it is a few layers.

If ironing is still needed, limit it to the topmost surface and to the parts that need it. Keep it
off tape slots and mating edges, where it can push material over the edge.

**A rough top matters most if it is a mating face.** Ridges hold two halves apart and change the
tape slot width. Redesign that face with [pads](#contact) rather than trying to print it perfectly.

## Design Guidelines

### Separate the Jobs

A dovetail asks one pair of surfaces to locate, clamp, and assemble. That needs clearance to
assemble and no clearance to locate, which is why it is always slightly too loose or too tight.
For the feeder halves, consider splitting these jobs:

- **Locate** across the tape with a flat hard stop: small pads on one half touching the other. The
  tape slot then depends on two pad heights, not on a sliding fit.
- **Align** in the other two directions with two of the 1.5 mm machined pins already in use: one in
  a round hole and one in a slot, so the pin spacing is not critical.
- **Clamp** with the M2/M2.5 cross-screws already in the design. Screws have clearance and locate nothing.

The dovetail can then go, or stay with 0.3 mm or more of clearance as an assembly aid. The cost is
hardware and assembly time. **This is the recommended direction for the halves**; a tool-free joint
is the argument for the alternatives below.

### Absorb the Variation

If a dovetail stays, do not let it be rigid on both sides:

| Approach | Best for | Tradeoff |
|---|---|---|
| Taper, 1° per side | Halves joined once | 0.1 mm of clearance error becomes about 6 mm of slide travel, so end position varies |
| Crush ribs, 0.3–0.4 mm proud | Halves joined once | Loosens after repeated assembly |
| Spring flank | Feeder on rail | PLA creeps under constant load |
| Clamp screw or cam | Feeder on rail | Needs an action per feeder |

For the **rail**, use one fixed flank as the datum and one spring flank that pushes the feeder
against it and down onto the plate. Every feeder then sits against the same surface, and variation
goes into the spring. For a cantilever of thickness `t`, length `L`, and deflection `d`, peak
strain is `1.5*t*d / L²`. A 1.2 mm × 12 mm arm deflected 0.2 mm sees 0.25%, and an 8 mm wide one
pushes about 1.2 N. Keep long-term strain in PLA under about 0.5% (*start*), or print the rail in
PETG, which has its own calibration. Bend the arm within the XY plane, never across layers.

### Orientation

- **Put the critical profile in the XY plane** when possible. This is the same reason the tape
  slots print well as open trenches.
- With the profile standing in Z, a 60° flank becomes stairs 0.12 mm wide at 0.2 mm layers, and
  0.07 mm at 0.12 mm layers. One flank also hangs over air and droops. Loosen these joints, or
  use the ladder to find out by how much.
- **Print both mating parts with the profile in the same plane.** A rail printed flat against a
  feeder slot printed on its side combines two unrelated error sources.
- Splitting a feeder to open the tape slots moves the difficulty into the joint. The joint face
  should be the easy one: flat, stopped by pads, and free of fits.

### Contact

- Touch on short pads, not full length: for example, two 8 mm lands at the ends with the middle
  relieved by 0.3 mm. Less seam, warp, and roughness gets into the fit.
- Locate on the flanks *or* the floor, never both. Leave 0.3 mm at the other.
- Relieve inside corners by 0.5 mm, because printed corners bulge.
- Chamfer bed-side edges 0.4–0.5 mm so elephant foot cannot touch a mating part.
- Add a 1–2 mm lead-in to every sliding joint.
- Give the seam somewhere to go: a shallow groove or non-mating corner.
- Do not cross a mating face with text, holes, or an abrupt change in section.

### Parameters

Name one CAD parameter for each kind of fit, such as `clr_slide` and `clr_locate`, and never type a
clearance into a sketch. Choose it from the measured mean and standard deviation of the ladder reading:

```text
clearance per flank = mean(R) + 2*sigma(R) + minimum play wanted
loosest likely play = 4*sigma(R) + minimum play wanted
```

If the second number is too loose for the job, **no clearance value will work**. Reduce the spread
or [absorb it](#absorb-the-variation). Estimate sigma from at least six ladders covering the colors,
layouts, and printers you will really use. Ladder steps are 0.05 mm, so a sigma below about
0.015 mm is not meaningful. A real joint longer than 12 mm will feel tighter than the coupon
because of warp, so confirm with a full part.

Print the revision, printer, and filament code on each part or bag.

## Suggested Order

1. Freeze colors, printer, and orientation for feeders. Test nothing yet.
2. Print three ladders to get the current spread.
3. Calibrate flow for the feeder filament. This also addresses the rough tops.
4. Rank wall generator and Precise Wall, then set compensation.
5. Redesign the halves around pads, pins, and screws, and add a spring flank to the rail.
6. Qualify the second printer and other colors.

Step 5 probably pays off most in the long run. It does not need steps 3 and 4 to be perfect.

## Log

One row per coupon print. Do not delete failures.

| Date | Printer | Filament / spool | Preset | Plate load | Rotation | k | eo X / Y | eh X / Y | R | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | | |

## Sources

These were read as search summaries, not full pages, so confirm menu names in your slicer version.
Mechanisms and starting values without a source here are engineering judgment.

- [Bambu XY hole and contour compensation](https://wiki.bambulab.com/en/software/bambu-studio/xy-hole-contour-compensation): sign, and a hole 0.5 mm small is corrected by +0.25 mm
- [Bambu shrinkage](https://wiki.bambulab.com/en/knowledge-sharing/3d-prints-shrinkage): the per-filament setting and measured/designed formula
- [Bambu flow calibration](https://wiki.bambulab.com/en/software/bambu-studio/calibration_flow_rate): judged by top surface, after flow dynamics
- [Bambu auto cooling](https://wiki.bambulab.com/en/software/bambu-studio/auto-cooling): short layers are slowed
- [OrcaSlicer Precise Wall](https://www.github.com/SoftFever/OrcaSlicer/wiki/Precise-wall): sets outer/inner overlap to zero
- [OrcaSlicer precision settings](https://www.orcaslicer.com/wiki/print_settings/quality/quality_settings_precision.html): hole and contour compensation, elephant foot
- [Prusa forum on XY size compensation](https://forum.prusa3d.com/forum/prusaslicer/xy-size-compensation-units): fixed amount, same on both axes
