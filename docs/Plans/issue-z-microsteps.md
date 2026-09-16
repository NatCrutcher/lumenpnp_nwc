Title: Z axis moves in 25 µm steps; rebuild firmware with 32 microsteps on Z

Labels: scope:lumenpnp-hw, scope:my-config, type:tuning, area:motion, area:calibration, priority:med-high, upstream:opulo-candidate

## Symptom / goal

Jogging Z by 0.01 mm produces no motion two jogs out of three, and the DRO keeps
counting anyway. Z is driven at 8 microsteps and 40 steps/mm, so Marlin can only
command multiples of 25 µm. The DRO shows the coordinate OpenPnP sent, at full
precision, so it drifts from the physical position by up to 12.5 µm on every move.
Goal: 6.25 µm command resolution on Z so the DRO, the sniffle probe ladder (#49) and
the placement offset ladder (#11) are no longer quantised at a quarter of the paste
window.

## Evidence

Running firmware, from `M115`: `Marlin bugfix-2.1.x (Sep 19 2024 13:39:21)`,
`MACHINE_TYPE:LumenPnP`, `Cap:EEPROM:0`. That is the head of
https://github.com/sphawes/Marlin/tree/rev05 (commit 7776c73, 2024-09-19), which
Opulo's firmware guide names as the current source.

`M122` on the machine agrees with that branch's config line for line:

| Driver | msteps | current | stealthChop |
|---|---|---|---|
| X | 64 | 800 | off |
| Y, Y2 | 64 | 1000 | off |
| Z | 8 | 800 | on |
| I, J | 8 | 200 | on |

Config lines in rev05: `DEFAULT_AXIS_STEPS_PER_UNIT { 320, 320, 40, 4.44, 4.44 }`
(`Configuration.h:1221`), `Z_MICROSTEPS 8` (`Configuration_adv.h:2892`),
`INTERPOLATE true`, `STEALTHCHOP_Z`, `//#define EEPROM_SETTINGS`
(`Configuration.h:2314`). The TMC2209s are on UART, so Marlin's `M350` is not
compiled in (it requires MS pins), and with EEPROM off `M92` does not survive a
power cycle. Microstepping is compile-time on this build.

Bench DTI figures (2026-09-14, N1 near Z 4 mm): repeatability 3–14 µm on
0.1–0.4 mm moves, 0–5 µm on ~1 mm moves; hysteresis 22–43 µm depending on move
length. With a mechanical floor that low the 25 µm quantisation (7.2 µm RMS) is a
visible term. OpenPnP's axis Resolution field cannot help: it only decides whether
two coordinates are equal, and setting it to 0.025 would make sub-step jogs silently
no-ops.

## Ideas so far

1. **Recommended: fork sphawes/Marlin rev05, change two lines, build
   `Opulo_Lumen_REV5`, flash by DFU.**
   - `Configuration_adv.h`: `Z_MICROSTEPS 8` → `32`.
   - `Configuration.h`: Z entry of `DEFAULT_AXIS_STEPS_PER_UNIT` 40 → 160.
   - `STRING_CONFIG_H_AUTHOR` set to identify the build in `M115`.
   - Step rate: 160 steps/mm × 500 mm/s firmware max = 80 kHz; OpenPnP limits z1
     to 200 mm/s, so 32 kHz in use. No concern on the STM32F407.
   - Homing, soft endstops and every OpenPnP coordinate are in mm; nothing in
     `machine.xml` changes. The z1 axis Resolution can be set to 0.00625 afterwards
     so OpenPnP's "same position" test matches the hardware.
2. 64 microsteps: rejected for now. The driver already interpolates to 256
   internally, so beyond 32 the only effect is a doubled step rate for a
   sub-2 µm quantisation gain against a 5 µm mechanical floor.
3. `M350`/`M92` at connect time via OpenPnP's `CONNECT_COMMAND`: rejected. `M350` is
   not compiled in for UART TMC drivers, and sending `M92` alone would mis-scale Z.
4. Keep stealthChop, Z current and EEPROM unchanged in this build so the before/after
   DTI comparison isolates the microstep change. If the hysteresis loop later points
   at velocity-dependent lag, a second build can enable `HYBRID_THRESHOLD` or move Z
   to spreadCycle. Enabling `EEPROM_SETTINGS` is also a candidate for that build.
5. Build on the Windows laptop (PlatformIO and STM32CubeProgrammer already set up).
   Linux setup deferred until a second firmware change is needed.

## OpenPnP Axis Resolution

Opulo ships every axis at Resolution 0.0001 mm, including X and Y, whose physical
step is 3.125 µm. The field is not a rounding step for commands or the DRO. In 2.6
it feeds only `coordinatesMatch()`, which is used in three places: deciding whether
a move is needed at all, checking a coordinate against a soft limit, and detecting
whether an `M114` position report disagrees with where OpenPnP thinks the axis is.

Leave it at 0.0001 (Opulo default):

- Zero risk, and consistent with X and Y, which also do not carry their physical
  resolution.
- `MOVE_TO_COMMAND` prints `%.4f`; 0.0001 is exactly what that format can express.
  0.00625 cannot be expressed in four decimals (it prints as 0.0063), and the axis
  tooltip warns against that mismatch.
- Sub-step jogs still send a move, which is harmless: Marlin rounds to the nearest
  microstep and the next jog may cross a boundary.
- Cost: a move smaller than a microstep is sent and does nothing, and the DRO can
  differ from the physical position by up to half a microstep (3 µm at 32
  microsteps, 12.5 µm today). That is small once the firmware change lands.

Change it to 0.00625:

- OpenPnP's "same position" test matches the hardware, so no-op moves are skipped
  and a position report that differs by less than a microstep is not treated as
  drift.
- Cost: requires `%.5f` in `MOVE_TO_COMMAND` to express the value exactly, so it is
  two settings, not one, and Z would be the only axis configured this way. The
  practical benefit is a few skipped no-op moves per job.

Decision for this issue: leave Resolution at 0.0001 on all axes. Revisit only if
position-report drift resets show up in the log after the flash.

## Acceptance

- Fork branch pushed with the two config changes and the author string; commit
  referenced here.
- `M115` on the machine shows the new build; `M122` shows Z `msteps 32`,
  X/Y/I/J unchanged.
- Homing, a full-travel N1 and N2 jog, and one 9LED job run behave identically;
  Z DRO agrees with the DTI to within ±5 µm over a 0.01 mm jog ladder.
- DTI repeatability and hysteresis loops re-run and recorded in
  `docs/Plans/z-height-work2.md` before and after.
- Decision on the z1 Resolution field recorded (see below); default is to leave it
  at 0.0001.
- Numbers reported to Opulo as a suggested default (upstream:opulo-candidate).
