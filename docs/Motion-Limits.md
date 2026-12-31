# Motion Limits

Where each axis stops, what stops it, and which layer (firmware, OpenPnP soft limit,
mechanism) is the guard. Worked out in
[#20](https://github.com/NatCrutcher/lumenpnp_nwc/issues/20); the level Safe Z is
[#46](https://github.com/NatCrutcher/lumenpnp_nwc/issues/46).

## Firmware Limits

The running firmware is sphawes/Marlin `rev05` (see
[Firmware Update](Plans/z-height-work2.md#firmware-update)). From its `Configuration.h`:

| Setting | Value | Meaning |
|---|---|---|
| `Z_HOME_DIR`, `USE_ZMIN_PLUG` | −1, Z-min switch | G28 drives z1 negative (N1 down) until the switch trips |
| `Z_MIN_POS` / `Z_MAX_POS` | 0 / 63 | The trip point is z1 = 0 |
| `Z_AFTER_HOMING` | 31.5 | After homing Marlin moves to 31.5, where the nozzles are level |
| `X_BED_SIZE` / `Y_BED_SIZE` | 433 / 487 | X 0–433, Y 0–487 |
| `MIN_/MAX_SOFTWARE_ENDSTOPS` | on, all axes | Marlin clamps targets to these ranges |

OpenPnP's home coordinate for z1 is also 31.5, so the `G92` after homing does not shift
Marlin's frame and the firmware ranges apply in OpenPnP coordinates as they are.

Marlin **clamps silently**. A move to z1 = −1 stops at 0 with no error, while OpenPnP
records −1, so Z registration is lost until the next home. The firmware range is a
backstop only. The OpenPnP soft limits must sit inside it and trip first.

## Z Travel

N1 and N2 share one motor through a rocker. z2 is mapped as `63 − z1`, and z1 = 31.5 is
the level point. The adjustment screw sets where the Z-min switch trips. That trip
point is z1 = 0, so turning the screw moves the whole Z frame: for one physical plane,
N1's coordinate moves one way and N2's the other.

Measured before any adjustment (bottoms from 2026-09-24, plate contact from the
[09-23 knee tests](Plans/z-height-work2.md#results-2026-09-23)):

| | Bottom DRO | Raw z1 | Plate contact DRO | Reach below plate |
|---|---|---|---|---|
| N1 (N045) | 1.50 | 1.50 | 3.94 | 2.44 mm |
| N2 (N24) | 0.33 | 62.50 | 4.00 | 3.67 mm |

N2's raw z1 is 63 − (0.33 + 0.17), with the 0.17 coming from N2's −0.17 head-offset Z.
N2 reaches 1.23 mm further, and half of that (0.62 mm of nozzle travel) is the
balancing shift. The screw contacts when N1 is fully down. N2's bottom at z1 62.5 is only
0.5 mm inside Marlin's 63 clamp, so a large shift would make the firmware, not the
mechanism, N2's limit.

Bench results: _pending_.

## Z Soft Limits

z1 soft limits are captured at the measured bottoms, inside the firmware's 0–63:
low ≥ 0.1 and high ≤ 62.9. OpenPnP checks them on z1 for both nozzles, since N2's
mapped moves resolve to z1 (`AbstractMotionPlanner.limitAxesLocation`). A violating move
throws "Can't move z1 …" instead of being clipped.

Values: _pending_.

## Safe Z

Each nozzle's Safe Z is the **lower** edge of the z1 safe zone, in its own frame
(`AbstractHeadMountable.getSafeZ`). With the old zone of 26.5–36.5, N1 retracted to z1 26.5
and N2 to z1 36.5, so the active nozzle always ended 10 mm below the idle one. Dynamic
Safe Z added the part height on top of that, which accounts for the 10–12 mm seen in #46.

The zone is now **31.5–31.5**, and dynamic Safe Z is **off** on both nozzles. Both must
change together: with a zero-width zone, dynamic Safe Z would push the retract target
outside the zone, and `moveToSafeZ` throws. After this change:

- Both nozzles end level at DRO ~31.5, about 27.5 mm above the plate.
- A carried part hangs below the tip. The tallest part (`a16`, 7.7 mm) then clears
  the plate by about 20 mm.
- A nozzle tip's Max Part Height no longer affects Safe Z.

## Rotation Limits

`a` and `b` both have soft limits of ±200° enabled. Before #20, `b` had them disabled,
and `limitRotationAxis()` falls back to ±180° in that case, so N2 had 20° less range
than N1.

## X and Y Limits

X 0–433 and Y 0–487 are enabled in OpenPnP and match the firmware ranges. None of the
four ends has been checked against the physical stops yet. The Y low end depends on the
endstop adjustment in [#21](https://github.com/NatCrutcher/lumenpnp_nwc/issues/21):
until that is confirmed, Y low has no margin.
