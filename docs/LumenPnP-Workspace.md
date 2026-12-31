# LumenPnP workspace

Dimensions and reachable area of this LumenPnP 4.1, for planning where boards, feeders,
and fixtures go on the bed. Collected in December 2026 while laying out the PixelRun
Direct job. Each value is marked with where it came from, because some were read from
`config/machine.xml`, some were measured, and some were eyeballed with a ruler.

This discusses the build plate ("plate"); this refers to Nat's custom 600 x 300 mm plate, but is functionally equivalent to two of the LumenPnP 600 x 150 mm build plates mounted one in front of the other. It is possible to mount one of the LumenPnP plates behind (+Y) the custom build plate. We could also mount a LumenPnP plate in front of the custom build plate, but it would prevent mounting the LumenPnP automatic reel feeders. The reachable areas (top camera, left nozzle, and right nozzle) is larger in the Y direction than the build plate. The extra nozzle reach in the +Y direction is ~30 mm and the extra top camera reach in the -Y direction is ~93 mm.

## Coordinate system

All positions are OpenPnP machine coordinates in mm, as reported for the top camera.

- (0, 0) is the top camera at home, at the front left of its travel.
- +X is to the right. +Y is toward the back of the machine.
- "Plate X" in older notes is measured from the plate's left edge: plate X = machine X + 82.

## Motion and head geometry

| Item | Value | Source |
|---|---|---|
| X travel | 0 to 433.0 | `machine.xml` soft limits |
| Y travel | 0 to 487.0 | `machine.xml` soft limits |
| Left nozzle (N1, "H1") offset from top camera | (-24.59, -62.90) | `machine.xml` head offsets |
| Right nozzle (N2, "H2") offset from top camera | (+22.676, -64.070) | `machine.xml` head offsets |
| Bottom camera center | (218.275, 152.764) | `machine.xml` |
| Primary (homing) fiducial | (218.107, 197.304) | OpenPnP |

The left nozzle normally carries the smaller tip and the right nozzle the larger one.

## Reach

Travel limits plus the nozzle offsets give what each tool can reach.

| Tool | X | Y |
|---|---|---|
| Top camera | 0 to 433.0 | 0 to 487.0 |
| Left nozzle (N1) | -24.6 to 408.4 | -62.9 to 424.1 |
| Right nozzle (N2) | 22.7 to 455.7 | -64.1 to 422.9 |
| Both nozzles | 22.7 to 408.4 | -62.9 to 422.9 |

Planning rules that follow from this:

- **Use a 2 mm margin.** Plan with the camera at X 2 to 431 and Y 2 to 485, which shifts
  every nozzle limit in by 2 mm as well. The PixelRun layout does this.
- **The camera must see anything it has to locate.** That covers board fiducials and the
  sprocket holes of strip feeders, so those stay inside the camera range even where a
  nozzle reaches farther. Allow 3.4 mm (this may vary for other PCBs and could be an argument for keeping fiducials farther from the edge) from a fiducial to the board edge.
- **The outer strips are single-nozzle.** Only the left nozzle reaches X below 22.7, and
  only the right nozzle reaches X above 408.4. Put small-tip parts on the far left and
  large-tip parts on the far right, or keep boards inside X 22.7 to 408.4.
- **Behind the plate the nozzles run out first.** The camera travels 94 mm past the back
  edge of the plate, but the nozzles sit about 63 mm in front of the camera, so they
  reach only about 30 mm past it. As currently designed, the strip feeders can overhang the back edge of the plate by 15 mm, utilizing most of the available nozzle reach.

## Main plate

Custom 6 mm aluminum plate, 600 mm wide and 300 mm deep, with M3 tapped holes.

| Item | Value | Source |
|---|---|---|
| Left and right edges | X = -82 and 518 | hole at X 23 is 105 mm from the left edge |
| Front and back edges | Y = 92.8 and 392.8 | 15 mm outside the first and last hole rows |
| First camera-reachable hole, front row | (23.0, 107.8) | measured with the top camera |
| Hole rows | Y = 107.8 + 15 j, for j = 0 to 18 | |
| Hole columns | X = 23.0 + 15 i | |

The holes form a checkerboard: there is a hole at (23 + 15 i, 107.8 + 15 j) only where
i + j is even. Within a row or a column the holes are therefore 30 mm apart, and
neighboring rows are offset by 15 mm. On even rows (Y = 107.8, 137.8, ...) the holes are
at X = ..., -7, 23, 53, ...; on odd rows (Y = 122.8, 152.8, ...) at X = ..., 8, 38, 68, ....

Ruler checks of the plate against the travel, both eyeballed: about 83 mm from the left
edge to the top camera at X = 0 (82 from the hole measurement), and about 86.4 mm from
the right edge to the top camera at maximum X (85 from the numbers above). They agree to
within about 1.5 mm, which is one more reason for the 2 mm margin.

### What the plate offers

- **Camera-visible plate area:** X 0 to 433 by Y 92.8 to 392.8, about 433 mm by 300 mm.
- **Unreachable sides:** the left 82 mm and right 85 mm of the plate. The left nozzle can
  still place into the first 25 mm of the left strip, but the camera cannot see there.
- **Front center keep-out:** the bottom camera, homing fiducial board, and custom tool
  changer take about 120 mm by 120 mm, roughly X 158 to 278 and Y 92.8 to 212.8. This
  outline is an estimate from the plate layout, not measured in machine coordinates.
- **In front of the plate:** Y 0 to 92.8 is where the powered LumenPnP feeders mount, at
  the front left. There are five 8 mm feeders. The space to their right, roughly 330 mm by
  85 mm, could hold strip feeders or fixtures on a custom added plate (perhaps a stock plate cut shorter in the X direction).
- **Behind the plate:** a spare plate could add depth, but see the nozzle limit above.

## Modular strip feeders

Dovetail rails screw to the plate, and one holder per tape slides onto them. The CAD and
notes are in `cad/strip_feeder_adv`. See also `docs/ReferenceStripFeeder.md`.

| Item | Value |
|---|---|
| Holder length | 127 mm: a 7 mm label area, then 120 mm of tape |
| Holder width | as printed and mounted: 10.61 mm for 8 mm tape, 14.45 mm for 12 mm, 18.5 mm for 16 mm (the CAD says tape width + 2.5 mm) |
| Top of tape above the plate | 10 mm nominal |
| Reference hole Z as taught in OpenPnP | 3.7 to 4.4 on the 9LED job |
| Rail centerlines | 37 mm and 97 mm from the label end, 60 mm apart |
| Rail holes | every 15 mm |
| Alignment braces | 8 mm wide (6 mm would work), screwed through the rail holes into the plate |
| Sprocket holes | on the left when the label is at the top; centers about 3.0 mm from the holder edge |

Loading convention: the cut end of the tape sits on the line between the label and the
tape area. Cut tape is cut midway between pockets, so the first part is half a pitch from
that line, and on 4 mm pitch the cut bisects a sprocket hole. OpenPnP's
`ReferenceStripFeeder` takes the first part to be 2 mm before the reference hole, so the
reference hole to teach is the first whole hole after the first part: 4 mm from the cut
end on 4 mm pitch.

Placement notes:

- Both rails must land on plate hole rows, so the label end sits 37 mm from a hole row.
  Rows 60 mm apart have their holes at the same X positions, which is where braces go.
- With the label toward the front and the back rail on the last hole row (Y 377.8), the
  holders span Y 280.8 to 407.8 and overhang the back edge by 15 mm. Spare cut tape hangs
  off the back and is pulled forward as it is used.
- Ten 8 mm lanes (106.1 mm) fit between braces 120 mm apart.
- The PixelRun Direct setup instead has the rails on the rows at Y 257.8 and 317.8, so the
  holders span Y 220.8 to 347.8 and leave room for boards in front of them.
- The holders can be mounted in either direction; the 9LED job has both.

## Board holders

3D-printed holders bolt to the plate. The holder outline matches the outline of the
boards it carries, and its mounting holes are on a 7.5 mm grid, so a holder can be
shifted in 7.5 mm steps against the plate holes.

| Holder | Size | Board position |
|---|---|---|
| PixelRun node, four boards | 112 mm by 112 mm | four 50.8 mm square boards in a 2 by 2 grid with 10.0 mm gaps |
| PixelRun splitter | 120 mm by 163 mm, the board outline | one 120 mm by 163 mm board |

## Worked example and tooling

The PixelRun Direct job uses all of the above in one setup: four strip-feeder sections
across the middle of the plate, the splitter holder at the front left, an SOIC-8 tray to
the right of the bottom camera, and the four-board node holder at the front right.

- Layout file: `C:/data/proj/loomis/PixelRun_LED/repo/sch_pcb/pnp/direct_layout.toml`,
  with its slot map `direct_feeders.xlsx` and scale drawing `direct_layout.png`.
- Generator: `C:/data/proj/nwc/parts/repo/make_openpnp_feeders.py`. It checks a layout
  against the reach limits and hole grid above, draws it, and writes the
  `ReferenceStripFeeder` entries into `machine.xml`.

For a new project, copy the `[machine]` and `[strip]` tables from that layout file; they
hold the same numbers as this document in machine-readable form.

## Still to confirm

- The keep-out outline around the bottom camera and tool changer, in machine coordinates.
- Where the sprocket holes sit across the holder. The 3.0 mm figure assumes the tape is
  centered. The PixelRun slot map now carries the jogged hole position of every lane.
- Positions of the five powered feeders in machine coordinates.
