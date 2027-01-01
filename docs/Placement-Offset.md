# Placement Offset

The placement offset sets how far above or below the nominal height OpenPnP releases a part. I use
it to press parts slightly into the solder paste, with one number that is easy to change and
compare between runs. Tracked in
[#11](https://github.com/NatCrutcher/lumenpnp_nwc/issues/11).

It is in my [local OpenPnP build](openpnp-dev/Local-Build.md) (`bin/pnptest`), not in stock OpenPnP.

## How It Works

```
nozzle Z = board Z + placement Z + part height + Placement Offset + tip adjustment
```

**Negative is lower.** Both settings default to 0, which places parts as before.

| Setting | Where | Applies to |
|---|---|---|
| Placement Offset | Machine Setup > the machine (top of the tree) > General | Every placement |
| Placement Offset Adjustment | Machine Setup > Nozzle Tips > the tip > Pick & Place | Placements with that tip, added to the machine value |

For example, with a Placement Offset of −0.05 mm and an adjustment of +0.05 mm on N24, parts on N045
are placed 0.05 mm low and parts on N24 at nominal height.

Both values are saved in `config/machine.xml` as `<placement-offset>`, so git shows when they change.

## Tuning

Start with both settings at 0.

1. **Check the part heights.** A wrong height looks just like a wrong offset. Parts with height 0.0
   must be fixed before they are placed: the nozzle would push them into the board by their full
   thickness. `config/parts.xml` has 20 of these, not counting fiducials:

   ```bash
   grep ' height="0.0"' config/parts.xml
   ```

2. **Check the board Z.** Jog the tip down until it just touches the bare board, ending with a
   downward move, and capture that Z. Use the true value, not a lowered one.
3. **Place a few parts** at 0, −0.05 and −0.10 mm, on paste or double-sided tape. Change only the
   machine's Placement Offset.
4. **Keep the smallest offset** that seats every part without pushing paste out from under it.
5. **Adjust a tip only if it needs it.** If one tip presses too hard at that setting, give it a
   positive adjustment. Wide tips on large parts are the likely case, because a slight tilt pushes
   one edge down first.

I have not run this test yet, so there is no recommended value here.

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

- **Do not also lower the board Z.** The two add up, and a false board Z causes parallax errors when
  the camera locates fiducials.
- **Do not use the offset to cancel shaft lift.** Vacuum lifts the nozzle shaft by 50–100 µm while it
  holds a part, but the spring should push it back down at release. See the
  [bench results](Plans/z-height-work2.md#vacuum-forces-on-z).
- **Retries go lower still.** Each retry of a stuck part goes "Place retry Z step" lower. With my
  settings (4 attempts, 0.05 mm each) and an offset of −0.05 mm, the last attempt is 0.25 mm below
  nominal.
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
