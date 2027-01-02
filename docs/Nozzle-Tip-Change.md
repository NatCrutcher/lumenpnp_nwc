# Nozzle Tip Change

How to change a nozzle tip by hand so that OpenPnP always knows which tip is fitted. The tip
is changed with OpenPnP running and the machine homed. For which tips go where, see
[Nozzle Setup](NozzleSetup.md).

**Home first, then change the tip.** If the tip was already swapped with OpenPnP closed, go to
[Already Swapped](#already-swapped) before homing.

## Procedure

The example puts N14 on N2 in place of N24.

1. Start OpenPnP with the old tip still fitted. Enable and home the machine.
2. Make sure neither nozzle is holding a part, and that the head has a clear path to the front
   of the machine and back to the bottom camera.
3. Open **Machine Setup → Heads → H1 → Nozzles → N2 → Nozzle Tips**.
4. Tick **Compatible?** on the *new* tip (N14), if it isn't already. Otherwise OpenPnP refuses the
   next step with "Can't load incompatible nozzle tip".
5. Tick **Loaded?** on the new tip. Don't untick the old one; OpenPnP unloads it as
   part of the same step.
6. The head moves to the nozzle's Manual Change Location, then a box opens that starts "Task
   interrupted". It looks like an error but is expected. **Leave it open.**
7. Swap the tip. Pull the old one straight down, and push the new one straight up until it
   seats against the O-rings. Don't force it. If it is stiff, put a trace of lubricant on the
   O-rings and keep it away from the tip's bore.
8. Take your hands out of the machine and press **OK**. The nozzle moves over the bottom camera
   and OpenPnP calibrates the new tip's runout.
9. Untick **Compatible?** on the old tip (N24), so that a job can't ask for it. See
   [Blocking Tip Changes](NozzleSetup.md#blocking-tip-changes).
10. Do the [checks](#checks).

If you cancel the box instead, OpenPnP still records the new tip as loaded, but doesn't
calibrate it. Fit the tip, then press **Calibrate** on the tip's Calibration tab.

A tip can be on only one nozzle. To move a tip across from the other nozzle, untick it there
first and take it off, then start at step 3.

## Checks

After every change:

- **Loaded?** is ticked for the right tip on both nozzles, and **Compatible?** only for that tip.
- **Machine Setup → Nozzle Tips → the tip → Calibration** shows a completed calibration.
- One test pick and bottom vision alignment works.

The first time a tip is used on a nozzle, also:

- Do the [tip height check](#tip-height-check).
- Set up its vacuum ranges, using [Try It Yourself](Vacuum-Sensing.md#try-it-yourself). Part
  detection is off on every tip except N045 and N24.
- Check that the packages in the job allow the tip. See [compatibility](NozzleSetup.md#nozzle-tip--part-compatibility).

## Tip Height Check

This checks that N2 touches a surface at the same Z as N1. If the new tip is longer or shorter
than the last one, every pick and placement on that nozzle is off by the difference, and
nothing on this machine corrects for it automatically (see [OpenPnP Z Tools](#openpnp-z-tools)).

Measure both nozzles on the same spot in the same session, so that paper thickness and plate
flatness cancel out.

1. Home the machine. Make sure both nozzles are empty and the vacuum is off; vacuum lifts the
   nozzle shaft by up to 0.1 mm.
2. Pick a flat, clear spot on the bare plate that both nozzles can reach, and lay a sheet of
   paper on it.
3. Turn off **Board Protection** in Machine Controls > Safety if a loaded job's board gets in the
   way of jogging.
4. Select N1 and jog it over the spot. Lower it until the paper drags gently, using 0.01 mm steps
   near the plate. **End with a downward move.** If you go too far, raise the nozzle and come back
   down, because reversing direction costs 0.02 to 0.04 mm.
5. Write down N1's Z from the DRO, then raise it to Safe Z.
6. Do the same with N2 on the same spot.
7. Repeat both. If a nozzle's two readings differ by more than about 0.02 mm, keep going until
   they settle.
8. Raise the nozzle and turn Board Protection back on.

Compare the readings:

| Difference | Do |
|---|---|
| Up to 0.03 mm | Nothing. That is about the limit of the paper method |
| 0.03 to 0.1 mm | Correct the offset |
| Over 0.1 mm | Check that the tip is fully seated and clean, and measure again before correcting |

These limits are my judgment, based on the 0.05 mm or so of margin in
[Paste and Squish](Placement-Offset.md#paste-and-squish).

To correct N2, go to **Machine Setup → Heads → H1 → Nozzles → N2**, change the **Z** offset under
Coordinate System, and press **Apply**:

```
new Z offset = old Z offset + (N1 reading − N2 reading)
```

For example, with an old offset of −0.17, N1 at 4.05 and N2 at 3.95, the new offset is −0.07.
Then measure N2 again; it should now match N1.

- **Correct N2, not N1.** N1 is the Z reference for the machine, and its offset stays 0.
- **The offset belongs to the nozzle, not the tip.** Repeat this check whenever N2 gets a different
  tip. If N1's tip changes, compare N1 with its earlier reading on the same spot: a change there
  shifts every board and feeder Z that was taught with N1.
- **Recheck Z values taught with N2** after a correction, such as feeder heights.
- **Don't use the tip's Placement Offset Adjustment for this.** It changes placements but not picks.

For comparison, direct contact on the plate without paper was 3.94 for N1 with N045 and 4.00 for N2
with N24 (see [Z Travel](Motion-Limits.md#z-travel)). With paper, expect readings higher by its
thickness.

### OpenPnP Z Tools

OpenPnP has two related features. Neither replaces the check above on this machine:

- **Issues & Solutions, "Nozzle N2 offsets for the primary fiducial."** You lower N2 onto the
  primary fiducial and press Accept, and it matches N2's Z to N1's. It is meant for first setup: it
  also replaces N2's X and Y offsets with a first approximation, so the precise camera-to-nozzle
  offset calibration has to be redone afterward.
- **Automatic Z calibration.** The nozzle probes a fixed touch location and corrects for each tip's
  length. It needs the nozzles to be `ContactProbeNozzle`, and they are `ReferenceNozzle` here. Using
  it with vacuum sensing is planned in
  [#49](https://github.com/NatCrutcher/lumenpnp_nwc/issues/49).

## Already Swapped

Use this if the tip was changed with OpenPnP closed, so OpenPnP has the old tip recorded.
**Don't home yet.** The example has N14 fitted and N24 recorded.

1. Open **Machine Setup → Nozzle Tips → N24 → Calibration**. That is the *recorded* tip, not the
   fitted one. Untick **Enable?** and press **Apply**.
2. Home the machine. It skips the runout calibration for N2.
3. Follow the [procedure](#procedure) from step 2, ticking **Compatible?** and then **Loaded?** on N14. At the "Task
   interrupted" box the tip is already fitted, so just check that it is seated and press
   **OK**.
4. Go back to N24's Calibration tab, tick **Enable?** and press **Apply**. Otherwise N24 won't be
   calibrated the next time it is used.

Refitting the old tip before homing also works, and needs no settings changed.

## Why Homing First

Two OpenPnP behaviors pull in opposite directions:

- **Homing calibrates the recorded tip.** Every tip here has Auto Recalibration set to
  `NozzleTipChange`, which also recalibrates at each homing. Homing therefore ends by looking at
  both tips in the bottom camera, using the vision settings of the tips OpenPnP *thinks* are
  fitted. With the wrong tip this can miss, and **Fail Homing?** is on, so homing fails too. It
  could also find the wrong circle and store a bad runout. The X, Y and Z homing itself doesn't
  depend on the tip.
- **Changing the recorded tip moves the head.** The automatic changer is off, so ticking or
  unticking **Loaded?** sends the head to the Manual Change Location. OpenPnP refuses that move
  until the machine is homed.

So the recorded tip has to match the fitted one when homing starts, and can only be changed
afterward.

## Allow Unhomed Motion

Leave this driver setting **off**. It would allow the **Loaded?** tick before homing, but
the head would then drive to the change location from a position that hasn't been verified, and
could hit something. It wouldn't finish the job either, because OpenPnP refuses to calibrate a
tip until the machine is homed.
