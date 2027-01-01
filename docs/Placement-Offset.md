# Placement Offset

The placement offset sets how far above or below the nominal height OpenPnP releases a part. I use
it to control how far parts are pressed into the solder paste, with one number that is easy to change
and compare between runs. Tracked in
[#11](https://github.com/NatCrutcher/lumenpnp_nwc/issues/11).

It is in my [local OpenPnP build](openpnp-dev/Local-Build.md) (`bin/pnptest`), not in stock OpenPnP.

## How It Works

```
nozzle Z = board Z + placement Z + part height + Placement Offset + tip adjustment
```

**Negative is lower.** Both settings default to 0, which places parts as before.

*Placement Z* is the Z stored with each individual placement in the board file. It is almost always 0,
so it can normally be ignored. The placements table does not show it; it can only be set by editing
the board XML, for example to raise or lower one part on one board.

| Setting | Where | Applies to |
|---|---|---|
| Placement Offset | Machine Setup > the machine (top of the tree) > General | Every placement |
| Placement Offset Adjustment | Machine Setup > Nozzle Tips > the tip > Pick & Place | Placements with that tip, added to the machine value |

For example, with a Placement Offset of +0.05 mm and an adjustment of +0.03 mm on N24, parts on N045
are released 0.05 mm above the board and parts on N24 0.08 mm above it.

Both values are saved in `config/machine.xml` as `<placement-offset>`, so git shows when they change.

## Board Height

Enter the true height of the bare board, not the height at which a paper gauge drags.

With a sheet of paper under the tip, the tip stops one paper thickness above the board. To set the
board Z with paper:

1. Measure the paper with a micrometer or calipers. Mine is 0.11 mm.
2. Turn off **Board Protection** in Machine Controls > Safety. Otherwise OpenPnP refuses to jog to or
   below the board Z already stored in the job ("would potentially crash into board").
3. With the vacuum off, lower the nozzle until the paper drags gently, ending with a downward move.
   Use 0.01 mm steps near the board.
4. **Subtract the paper thickness** from the nozzle's Z and enter the result as the board Z. For
   example, 4.22 mm becomes 4.11 mm. In the Job tab's boards table, click the board's row to select
   it, double-click the Z cell, type the value, and press Enter. Then save the job.
5. Raise the nozzle and turn Board Protection back on. It also turns on again when OpenPnP restarts.

If the paper thickness is left in, every part is released 0.11 mm too high. With paste 0.10 to
0.12 mm thick, that only just touches the top of the paste.

An offset could hide the error, since a board Z that is 0.11 mm high with an offset of −0.06 mm gives
the same nozzle Z as the true board Z with +0.05 mm. Use the true board Z anyway: the offset then has
a physical meaning, and can be compared between boards however each one was measured.

## Paste and Squish

With the true board Z and a correct part height, the offset is the gap left between the board and the
bottom of the part:

```
Placement Offset = paste thickness − squish
```

So the offset for wet paste is normally a **small positive number**. For paste 0.11 mm thick:

| Placement Offset | Squish | Result |
|---|---|---|
| +0.11 mm | 0 | The part just touches the paste. Any height error leaves it in the air |
| **+0.05 mm** | 0.06 mm, about half | **Starting point** |
| 0 | 0.11 mm, all of it | The part is sent down to the board. Paste may be pushed out from under it |
| Below 0 | All of it | The nozzle is sent past the board, so its spring compresses and presses on the part |

Half the paste thickness is my starting estimate, not a measured optimum. It leaves about 0.05 mm of
margin each way for board bow, part height and paste thickness.

If in doubt, go lower. A part released too high may not stick at all, while one sent slightly too low
is cushioned by the paste and the nozzle spring. Too much squish does have a cost: solder bridges on
fine-pitch parts, and solder balls beside small ones.

A part height taken from the datasheet maximum has the same effect as a higher offset, because the
real part is thinner. Use nominal or measured heights.

## Tuning

1. **Check the part heights.** A wrong height looks just like a wrong offset. Parts with height 0.0
   must be fixed before they are placed: the nozzle would push them into the board by their full
   thickness. `config/parts.xml` has 20 of these, not counting fiducials:

   ```bash
   grep ' height="0.0"' config/parts.xml
   ```

2. **Set the true board Z**, as in [Board Height](#board-height).
3. **Place a few parts on wet paste** at +0.05 mm. Then try +0.08 and +0.02 mm, changing only the
   machine's Placement Offset. Double-sided tape is fine for checking that parts are released, but not
   for choosing the value, because it does not squish like paste.
4. **Keep the highest offset** that seats every part firmly, with paste visibly wetting every pad or
   lead.
5. **Question the heights before going below 0.** If parts only seat with a negative offset, the board
   Z or a part height is probably wrong.
6. **Adjust a tip only if it needs it.** If one tip presses too hard at that setting, give it a
   positive adjustment. Wide tips on large parts are the likely case, because a slight tilt pushes
   one edge down first.

## First Result

On 2027-01-01 I placed two `r00` resistors with N045 at **+0.06 mm** and both went down well. That is
the value now in `config/machine.xml`. Other values, parts and tips are untested.

The board Z turned out to be the bigger problem. It was stored as 4.00 mm, and the true value was
3.89 mm. The 0.11 mm difference is exactly the paper thickness, so earlier parts on that board were
released about 0.11 mm too high.

## Placement Log

Every placement in a job adds a row to `<job name>.placement-z.csv`, beside the job file. Commit that
file to keep the record of a run. An unsaved job logs to `config/log/unsaved.placement-z.csv`, which
git ignores.

| Column | Meaning |
|---|---|
| `event` | `complete` for a finished placement, `retry` for another attempt at a stuck part |
| `attempt` | Retry number, empty for `complete` |
| `base_z` | Board Z plus placement Z |
| `part_height` | Height from `parts.xml` |
| `machine_offset`, `tip_adjustment` | The two settings |
| `planned_z` | The sum: the Z the nozzle was sent to, in mm |

If a part needed retries, its `complete` row still shows the Z of the first attempt. The last `retry`
row above it shows where the part was released.

The log is written by two scripts in `config/scripts/Events/`: `Job.Placement.Complete.zlog.js` and
`Job.Placement.BeforeRetry.zlog.js`. Delete both to turn it off. An error in them is written to the
OpenPnP log and does not stop the job.

## Cautions

- **Do not set the board Z below its true value** to get more squish. It adds to the offset, and a
  false board Z causes parallax errors when the camera locates fiducials.
- **Do not use the offset to cancel shaft lift.** Vacuum lifts the nozzle shaft by 50–100 µm while it
  holds a part, but the spring should push it back down at release. See the
  [bench results](Plans/z-height-work2.md#vacuum-forces-on-z).
- **Retries go lower still.** Each retry of a stuck part goes "Place retry Z step" lower. With my
  settings (4 attempts, 0.05 mm each) and an offset of +0.05 mm, the last attempt is sent 0.15 mm
  below the board surface.
- **Discards and picks are not shifted.** Nozzle offset calibration, which places a test object, is.
- **Contact probing ignores the offset** when it has probed the part height itself. My nozzles do not
  probe part heights.
- **Event scripts see the Z without the offset.** In `Job.Placement.*` events, add
  `nozzle.getPlacementOffset()` to the Z of `placementLocation`.
- **Stock 2.6 cannot load this config.** `bin/pnp26` stops on settings that my build saves in
  `machine.xml`. That was already so before this change, because of earlier settings such as
  `confirm-homing-unhomed`; the `<placement-offset>` elements are more of the same.

## What We Built

The starting point was [openpnp#1939](https://github.com/openpnp/openpnp/pull/1939) by Toby Dickenson,
which adds the machine-wide setting. As of January 2027 it is open but stalled, and no longer merges
cleanly. One user who ran it for weeks reported that a single value did not suit every nozzle tip: it
made a large module on a large tip worse.

My branch `feature/placement-offset` keeps that commit and adds:

- the adjustment per nozzle tip
- a fix so that discards are not shifted
- corrected help text, and tests

Nothing has been sent upstream. When the base of my build moves to a newer upstream version, the
author's rebased branch
[`placement-compression-merged`](https://github.com/tobydickenson/openpnp/tree/placement-compression-merged)
is the better starting point.
