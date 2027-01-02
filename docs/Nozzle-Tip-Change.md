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
4. Tick **Loaded?** on the *new* tip (N14). Don't untick the old one; OpenPnP unloads it as
   part of the same step.
5. The head moves to the nozzle's Manual Change Location, then a box opens that starts "Task
   interrupted". It looks like an error but is expected. **Leave it open.**
6. Swap the tip. Pull the old one straight down, and push the new one straight up until it
   seats against the O-rings. Don't force it. If it is stiff, put a trace of lubricant on the
   O-rings and keep it away from the tip's bore.
7. Take your hands out of the machine and press **OK**. The nozzle moves over the bottom camera
   and OpenPnP calibrates the new tip's runout.
8. Do the [checks](#checks).

If you cancel the box instead, OpenPnP still records the new tip as loaded, but doesn't
calibrate it. Fit the tip, then press **Calibrate** on the tip's Calibration tab.

A tip can be on only one nozzle. To move a tip across from the other nozzle, untick it there
first and take it off, then start at step 3.

## Checks

After every change:

- **Loaded?** is ticked for the right tip on both nozzles.
- **Machine Setup → Nozzle Tips → the tip → Calibration** shows a completed calibration.
- One test pick and bottom vision alignment works.

The first time a tip is used on a nozzle, also:

- Check its plate contact height against the value in [Z Travel](Motion-Limits.md#z-travel).
  Nothing in OpenPnP corrects for tips of different length on this machine, because Z
  calibration is set to Manual.
- Set up its vacuum ranges, using [Try It Yourself](Vacuum-Sensing.md#try-it-yourself). Part
  detection is off on every tip except N045 and N24.
- Check that the packages in the job allow the tip, and that none list a tip that isn't
  fitted. See [compatibility](NozzleSetup.md#nozzle-tip--part-compatibility).

## Already Swapped

Use this if the tip was changed with OpenPnP closed, so OpenPnP has the old tip recorded.
**Don't home yet.** The example has N14 fitted and N24 recorded.

1. Open **Machine Setup → Nozzle Tips → N24 → Calibration**. That is the *recorded* tip, not the
   fitted one. Untick **Enable?** and press **Apply**.
2. Home the machine. It skips the runout calibration for N2.
3. Follow the [procedure](#procedure) from step 2, ticking **Loaded?** on N14. At the "Task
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
