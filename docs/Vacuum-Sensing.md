# Vacuum Sensing on the LumenPnP

The LumenPnP's vacuum sensor is a 24-bit pressure sensor. The stock OpenPnP config reads
**eight bits of it**. On this machine that left an 0402 with **6 counts** of signal, part
detection that failed whenever a pick landed in the 3-count gap, and part-off detection
switched off entirely.

Reading two bytes instead of one gives **256× the resolution**, and the same 0402 now shows
**1400 counts** of signal. Along the way this turned up a torn-read bug, a pick dwell that had
never once let the vacuum settle, and enough margin to turn on stuck-part detection, which has
already caught three real stuck 0402s.

![One-byte versus two-byte vacuum readings on the same nozzle tip](img/vacuum/vacuum-before-after.png)

The working history is in issues
[#22](https://github.com/NatCrutcher/lumenpnp_nwc/issues/22) (the read) and
[#23](https://github.com/NatCrutcher/lumenpnp_nwc/issues/23) (part-off detection).

## Short Version

- **Change `M261 A109 B1 S2` to `B2 S2`** in both vacuum read commands. Not `B3`.
- **Trigger a conversion before each read** so the two bytes always come from the same
  measurement. The full read command is in [The Config](#the-config).
- **Re-derive every threshold.** The old numbers are meaningless on the new scale, and "Low"
  is now the *high-vacuum* end, because more vacuum reads more negative.
- **Look at the settling curve before you pick a dwell.** The stock 400 ms pick dwell ended
  every recorded pick while the vacuum was still falling.

## The Sensor

Each head has a digital pressure sensor at I²C address **0x6D** (`A109`) behind a multiplexer
at **0x70** (`A112`; control byte `B1` selects VAC1, `B2` selects VAC2). The register map
matches CFSensor's **XGZP6857D** family:

| Register | Contents |
|---|---|
| `0x06` / `0x07` / `0x08` | Pressure, MSB / CSB / LSB: a signed 24-bit value |
| `0x30` | Command: sleep time, start-of-conversion, measurement mode |
| `0xA6` | Oversampling and gain, factory-set (leave it alone) |

OpenPnP reaches it through Marlin's `M260` (I²C write) and `M261` (I²C read). The value
OpenPnP sees is whatever `M261` prints after `data:`, parsed as a plain number with no scaling.

## One Byte

The stock read command:

```gcode
M260 A112 B1 S1  ; select VAC1 on the multiplexer
M260 A109 B6 S1  ; point at register 0x06 (pressure MSB)
M261 A109 B1 S2  ; read one byte, print in style 2
```

Style 2 in Marlin's `TWIBus::echodata` assembles a **signed int16 from two bytes**. With `B1`
it gets only one, fills in the low half, and prints the MSB alone as 0–255. So OpenPnP saw
the top 8 bits of a 24-bit sensor. Across 34 log files there were **29 distinct values in
total**, and the byte **wraps at atmosphere**: 0 with the pump off, then 255, 254, … as vacuum
builds. That's why every "before" curve above starts near 255, after a run of zeros left off
the chart.

## Two Bytes

```gcode
M261 A109 B2 S2  ; read MSB + CSB as a signed int16
```

The sensor auto-increments its register pointer, so a two-byte read from `0x06` returns MSB and
CSB, and style 2 prints them as a proper signed number. Atmosphere now reads about +50, and
vacuum goes smoothly negative with no wraparound. Each new count is 1/256 of an old one: the
old reading was simply the new one's high byte.

**Don't use `B3`.** Style 2 keeps only the *last two* bytes it receives, so `B3` returns CSB and
LSB, silently dropping the MSB.

Nothing else in OpenPnP needs to change. The stock regex `^.*data:(?<Value>.*)` keeps the minus
sign, and negative thresholds work fine in the range checks and graphs.

## Torn Reads

The stock `CONNECT_COMMAND` puts the sensor in *sleep-mode conversion*: it measures on its own
every 62.5 ms. (We measured a 47 ms period, about 21 samples/s.) That's coarse enough to turn
the settling curve into a staircase, so the obvious next step was sleep time 0: back-to-back
conversions, about 200/s.

That caused a new problem. When a conversion finishes *between* the two bytes of a read, you
get the old MSB glued to the new CSB:

```
reading  -6389   -6152   -6408
hex       E70B   E7|F8    E6F8     ← high byte from one conversion, low byte from the next
```

The error is up to ±255 counts, which is small on the graph but not harmless. The tears cluster
on the ramp, where the high byte changes most often, and that is exactly where Establish Level
decides whether the part is on. At sleep time 0 we logged six tears in six picks.

The datasheet's alternative is single-shot: write `0x0A` to the command register to start one
combined conversion, wait, then read. Once the conversion is done, nothing changes the data
registers, so the read can't tear. A 10 ms wait (the datasheet suggests "poll the done bit or
hold 20 ms"; conversions measured under 5 ms) gives **62 samples/s**, with no torn reads and no
stale ones.

| Mode | New data every | Torn reads |
|---|---|---|
| Stock, sleep-mode 62.5 ms | 47 ms (21/s) | possible, none seen |
| Sleep-mode, sleep time 0 | ~5 ms | ~1 per pick |
| **Triggered, `G4 P10`** | **16 ms (62/s)** | **none** |

`bin/vacuum-log` in this repo flags tears automatically: an out-and-back spike that differs
from a neighbour by almost exactly a multiple of 256.

## The Config

In **Machine Setup → Driver → GcodeDriver → Gcode**, the `ACTUATOR_READ_COMMAND` for VAC1 (use
`B2` on the first line for VAC2):

```gcode
M260 A112 B1 S1  ; select VAC1 on the multiplexer
M260 A109 B48    ; command register 0x30
M260 B10 S1      ; 0x0A: start one combined conversion
G4 P10           ; wait for it to finish
M260 A109 B6 S1  ; point at register 0x06 (pressure MSB)
M261 A109 B2 S2  ; read MSB + CSB as a signed int16
```

In `CONNECT_COMMAND`, change each sensor's `M260 B27` (sleep-mode, 62.5 ms) to `M260 B10` (one
conversion), since every read now starts its own.

The `ACTUATOR_READ_REGEX` stays `^.*data:(?<Value>.*)`.

## What the Numbers Mean

Levels are raw counts: the top 16 bits of the 24-bit reading. If your sensor is the
±100 kPa variant, the datasheet's scale factor makes one count about 4 Pa, so −7400 is roughly
−30 kPa. That's unverified here, and only the relative numbers matter for part detection.

Levels on this machine, after 2 s of vacuum:

| | Open | 0402 | 0603 | k05 (VQFN-24) | Finger |
|---|---|---|---|---|---|
| **N045** (VAC1) | −5353 | −6764 | −7268 | — | −7390 |
| **N24** (VAC2) | −1056 | — | — | −6865 | −7237 |

N14 on N2 (VAC2), measured 2027-01-01. The open and finger values are manual sensor reads; the
parts are three picks each with a 2 s dwell:

| | End of dwell, tip on part | After-pick check | Reaches −3500 | At 250 ms |
|---|---|---|---|---|
| Open | −1070 … −1091 | — | never | — |
| `n15` (6.6 × 6.4 mm inductor) | −5154 … −5637 | −7048 … −7101 | 127–236 ms | −3742 … −4733 |
| `u04` (2410 fuse) | −6595 … −6765 | −6932 … −7000 | 114–197 ms | −4474 … −5312 |
| `a1B` (1210) | −6214 … −6274 | −6267 … −6284 | 93–142 ms | −4783 … −5236 |
| Finger | −7149, −7157 | — | — | — |

`n15` leaks while the tip is down in the pocket, then gains about 1500–1900 counts once lifted. The tip
may not be pressing fully on the part, so its pick height is worth checking.

- **Noise** is about σ 4–8 counts, up to 14 for the 0402, the leakiest seal. The smallest
  signal, 0402 against open, is 1400 counts.
- **Atmosphere** reads +21 … +66, a small positive offset that differs slightly between the
  two sensors.
- **Dead time:** 20–85 ms from the valve/pump command to the first sign of vacuum, longest
  with an open tip.
- **Settling** (within 100 counts of final) is slow: ~590 ms for an open N045, ~770 ms for an
  0603, ~1100 ms for an 0402. An open N24 is done in ~175 ms, since its big orifice barely
  holds any vacuum.
- **Venting:** after a place, the reading is back at atmosphere within 150 ms of the valve
  closing.

That settling time is the second finding. The old 400 ms pick dwell never saw a plateau, so
every old reading was a sample off a moving ramp. Across 68 full-dwell N045 picks, the final
reading ranged from 231 to 237: a 6-count spread, as big as the 0402's entire signal.

## Part-On Detection

Part-on detection lives in **Machine Setup → Nozzle Tips → *tip* → Part Detection**. The
settings on this machine:

| Tip | Method | Vacuum Range (Low … High) | Establish Level | Pick dwell |
|---|---|---|---|---|
| N045 | Absolute | −7900 … −5800 | on | 800 ms |
| N14 | Absolute | −7800 … −3500 | on | 500 ms |
| N24 | Absolute | −7800 … −3500 | on | 500 ms |

The N045 High comes from ten 0402 picks. The after-pick check read −6302 … −6949 (σ ≈ 256:
seal quality varies from pick to pick), and a pick with no part read −5325. −5800 sits roughly
midway between the worst 0402 and no part. The first High, −6050, was set midway between the
2 s plateaus of a single 0402 pick and an open tip. That looked like 700 counts of margin each
side, but it left the worst real pick only 252 counts inside. **One pick's plateau isn't the
spread of many.**

The N14 values come from the nine 2 s picks in [What the Numbers Mean](#what-the-numbers-mean). The
dwell is about twice the slowest time to reach High (236 ms). Checked with these settings on
2027-01-01, using `a1B` only:

| Test | After-pick check | Result |
|---|---|---|
| Three normal picks | −6222, −6224, −6242 | Passed. In range after 146–212 ms |
| Empty pocket | −1115 | Failed, as it should |

The midpoint between the empty pocket's lowest reading (−1129) and the worst pick (−6222) is −3680.
High stays at −3500, which is 2371 counts from the first and 2722 from the second. `n15` and `u04`
have only been picked with the 2 s dwell.

The 0402 enters range at 409–581 ms, well inside the 800 ms timeout.

**Low and High are numeric, not "low vacuum" and "high vacuum".** More vacuum is more
negative, so **Low is the sealed end**. It's easy to enter these backwards.

With Establish Level on, OpenPnP stops waiting as soon as the level enters the range. This
graph from OpenPnP shows it:

![OpenPnP Part Detection graph: 0603 on N045 with Establish Level](img/vacuum/openpnp-establish-0603-n045.png)

The curve stops at about 400 ms, the moment the 0603 crossed −6050 (the High at the time). The
straight line out to
about 820 ms isn't data: it's OpenPnP joining that point to the after-pick check, a single
read taken once the nozzle has retracted to safe Z. By then the vacuum has kept building. On N24,
the k05 crosses at about 183 ms:

![OpenPnP Part Detection graph: k05 (VQFN-24) on N24 with Establish Level](img/vacuum/openpnp-establish-k05-n24.png)

## Establish Level

Establish Level turns a fixed dwell into a **dwell with an early exit**.

- **On the pick side, use it.** The pick dwell becomes a timeout: good seals finish early
  (0603 ~400 ms, k05 ~200 ms), and slow seals get the whole window. You only pay the full
  timeout on a failed pick, so be generous with it. It also records the Part Detection graph.
- **On the place side, leave it off.** OpenPnP uses the *same* PartOff range for two different
  measurements: the vacuum decaying during the place (valve closed), and the part-off probe
  (valve open, described next). A range tuned for the probe is reached during the place decay
  while the line still holds thousands of counts of vacuum, so the nozzle would lift early.
  Use a fixed place dwell instead. The reading is back at atmosphere in under 150 ms.

## Part-Off Detection

Part-off asks the opposite question after a place: *did the part actually leave?* A part stuck
to the tip is otherwise invisible, and the job carries on placing with it attached.

The check is an active probe, not a passive read. At safe Z after the place, OpenPnP **reopens
the valve** for *Probing Time*, closes it, waits *Dwell Time*, and reads. It's tempting to
treat this as a leak-down test, where you close the valve and see whether the vacuum holds.
**On the LumenPnP that doesn't work:** once the valve closes, the sensor reads atmosphere within
~150 ms whether a part is on the tip or not, even with the nozzle still pressed onto the part
during a place. So set **Dwell Time to 0**. OpenPnP then decides on the last reading
taken with the valve open: an open tip reads "no part", a sealed one reads "part".

![Part-off probe: open tip versus a stuck 0402](img/vacuum/vacuum-part-off-probe.png)

The orange curves are three real stuck 0402s, all caught; the blue ones are ten clean places.
A sealed tip starts pulling vacuum sooner (37–68 ms after the valve opens, against 53–123 ms for
an open tip), so the two separate early. These probes were recorded at 500 ms; 300 ms is enough.

| Tip | Method | Vacuum Range (Low … High) | Probing Time | Dwell Time | Checked |
|---|---|---|---|---|---|
| N045 | Absolute | −5150 … 500 | 300 ms | 0 | after place |
| N14 | Absolute | −2500 … 500 | 250 ms | 0 | after place, before pick |
| N24 | Absolute | −2500 … 500 | 250 ms | 0 | after place, before pick |

N045 has the smallest margin, so its probe time came from the data. At each candidate time,
the threshold goes midway between the worst stuck and the worst open sample:

| Probe | Threshold | Worst open | Worst stuck | Open mean from threshold |
|---|---|---|---|---|
| 250 ms | −4850 | 387 above | 372 below | 3.7σ |
| **300 ms** | **−5150** | **451 above** | **443 below** | **5.8σ** |
| 500 ms | −5600 | 440 above | 476 below | 13.5σ |

300 ms keeps the full margin of the 500 ms probe and saves 200 ms per placement. Before that,
the spread in when an open tip starts pulling vacuum dominates. The probe costs its full
length on every placement, so it's worth trimming.

For N14 at 250 ms, −2500 is 1409 counts below the worst open reading and 1242 above the weakest
part. The part figure comes from pick curves, not from real stuck parts. Checked on 2027-01-01:

- **Open tip:** all eight probes passed, settling at about −1100.
- **Sealed tip:** Kapton tape over the tip read −5331 and failed the check before the pick, as it
  should. The pump had been off for over two minutes, so this was a cold probe. Tape seals better
  than most parts.
- **Don't shorten the N14 probe much.** Right after a place, an open tip dips to about −2050 at
  50–110 ms, then recovers to about −1100 by 250 ms. A much shorter probe would read that dip, which
  is close to the −2500 limit.

**The probe depends on how long the pump has been off.** All of the N045 data above was measured on
probes 1.5–2 s after the place cut the pump, while it was still spinning down. A probe of the
same open tip 12–15 s after the pump last ran reads about 1000 counts weaker (−3884 against
−4670 to −4856 on 2026-09-13, both with the range temporarily raised). The retry and discard
checks of [#44](https://github.com/NatCrutcher/lumenpnp_nwc/issues/44) are such late probes, and
so is a before-pick check at the start of a job. Until the cold-pump curves are characterised,
assume a stuck part can read above −5150 on them. Candidates: a longer probe for margin, or
*Vacuum pump control* set to *KeepRunning* on the head during jobs. Tracked in
[#57](https://github.com/NatCrutcher/lumenpnp_nwc/issues/57).

The N14 picks hint at the same effect: the three made after the pump had been off for 21 s or more
took 197–236 ms to reach −3500, and the other six, after 7–17 s, took 93–168 ms. The −2500
threshold is set from the slow ones.

**Where's the graph?** The Part Detection tab only shows the part-off graph when Establish
Level (part-off) is ticked or the method is Difference. With Absolute and Establish Level off,
which is the right setting as explained above, the graph is hidden even though OpenPnP still
records it. `bin/vacuum-log` gets the probe curves back out of the log.

## When to Check

OpenPnP offers five check points. Each part-on check is a single read, about 16 ms. A part-off
check is a full probe.

| Check | Where the nozzle is | Cost | Catches |
|---|---|---|---|
| Part-on after pick | Retracted from the feeder | 1 read | Missed picks: the essential one |
| Part-on after alignment | Stopped at the bottom camera | 1 read | Parts lost on the way to the camera, or knocked off during vision |
| Part-on before place | About to move to the board | 1 read | Parts lost while another nozzle placed |
| Part-off after place | Retracted from the board | 1 probe | Parts stuck to the tip |
| Part-off before pick | Before going to the feeder | 1 probe | Leftovers from aborted jobs or manual moves |

A job cycle picks with every nozzle, aligns every part, then places each one. So the
before-place check on the second nozzle comes after the first nozzle has gone to the board and
back.

**Can it check while moving to bottom vision?** Not in stock OpenPnP. Each check is one read
at a fixed step, and the vacuum actuators are set to wait for the machine to stop before
reading. (In 2.6 that wait actually comes from the *Coordinated Before Actuate* setting,
because *Coordinated Before Read* is ignored: see [#38].) But the after-alignment check happens
while the nozzle is already stopped at the camera, and a read now takes only 16 ms, so it's
close to free. Turning it on is a good cheap upgrade.

Part-off is the expensive one: a full probe per placement. It earns its time on small parts,
which is where sticking is both likeliest and hardest to spot.

## OpenPnP Gotchas

These apply to OpenPnP 2.6 and are true on any machine, not just a LumenPnP:

- **Difference mode still range-checks the baseline** against the *Absolute* range. Leave that
  at `0 … 0` and every check fails before the difference is even looked at.
- **Difference ranges are signed.** Picking a part makes the reading go *down*, so the range is
  negative.
- **One PartOff range serves both the place dwell and the probe**, so you can't tune Establish
  Level and the probe independently. See [Establish Level](#establish-level).
- **The part-off graph is hidden** with Absolute and Establish Level off. The probe also decides
  whether to record at all using the part-on settings, not the part-off ones.
- **A failed part-on check costs the part.** Stock 2.6 re-picks, discards, and only then
  pauses with an OK-only box that doesn't say what was measured. The local-test build fixes
  all three: the message carries the reading and the range, the part can be recycled to its
  feeder instead of discarded, and with Alert error handling the job asks what to do before
  doing anything. See [Part Detection Failures](NozzleSetup.md#part-detection-failures),
  [#33](https://github.com/NatCrutcher/lumenpnp_nwc/issues/33) and
  [#34](https://github.com/NatCrutcher/lumenpnp_nwc/issues/34).
- **A detected stuck part isn't discarded or retried.** `place()` clears the nozzle's part
  *before* the part-off check runs, so OpenPnP believes the nozzle is empty. The job stops,
  which is the point, but you clear the part by hand. Still true on current `upstream/test`.
  The local-test build keeps the part and offers to re-place it lower, hand-place, discard or
  skip: see [Part Detection Failures](NozzleSetup.md#part-detection-failures) and [#44].
- **Nothing shears the part loose at release.** A part that sticks is a mechanical problem, not
  a sensing one: the vacuum is cut, the dwell expires, and the nozzle lifts straight up. A
  sideways jog against the tape pocket fixes it on recycle — see
  [Peel Jog](NozzleSetup.md#peel-jog) and #45.

## Sensor Setup

Do this once per machine. Change the read command and `CONNECT_COMMAND` as in
[The Config](#the-config), and set **Measurement Method** to *None* on every tip until it has been
through [Tip Setup](#tip-setup), because the old ranges will fail every pick.

## Tip Setup

Do this for each tip before using part detection with it. Make the changes in the GUI, in
**Machine Setup → Nozzle Tips → *tip* → Part Detection**: OpenPnP overwrites edits to `machine.xml`
while it is running.

1. **Take static readings.** In **Machine Controls → Actuators**, read the nozzle's sensor (VAC1
   or VAC2) a few times each with the pump off, the tip open, and a finger over the tip. Expect
   about +50 with the pump off, about −7000 or lower with a finger, and the open tip in between
   (−1100 for N14, −5350 for N045).
2. **Record seal curves.**
   - Set part-off to *None* and part-on to *Difference*.
   - Turn part-on **Establish Level** off and tick **After Pick**.
   - Set both part-on ranges, Vacuum and Difference, to −32000 … 32000.
   - Set the pick dwell to 2000 ms and the log level to Trace.
   - Pick at least three parts, three times each, with **Feeders → Pick...** and then **Recycle**.
     Include the smallest or narrowest part and the heaviest. For a small-bore tip such as N045,
     also pick from an empty pocket, because its open tip takes much longer to settle.
3. **Read the curves.** `bin/vacuum-log --min 1` lists every run, with each after-pick check as a
   run of one sample. `--csv HH:MM:SS` exports one curve.
4. **Work out and enter the settings** from the *weakest* curve, then set both methods to
   *Absolute* (this will hide the Difference Range entry fields).

   | Setting | Value |
   |---|---|
   | Part-on Vacuum Range, Low Value | About 600 below the finger reading |
   | Part-on Vacuum Range, High Value | Midway between open and the weakest after-pick reading. Provisional until step 5 |
   | Part-on Establish Level | On |
   | Pick dwell | At least twice the time the slowest part takes to reach High |
   | Part-off valve open | A time at which the weakest part is well clear of an open tip |
   | Part-off Vacuum Range, Low Value | Midway between open and the weakest part at that time |
   | Part-off Vacuum Range, High Value | 500 |
   | Part-off valve close | 0 |
   | Part-off Establish Level | Off |

   Each pick starts with the pump off, so its curve also stands in for a stuck part on a cold pump.
5. **Verify part-on.** Make about ten normal picks across the same parts. Then take a part out of
   its pocket by hand and pick from the empty pocket, which must fail. Move High to midway between
   open and the *worst* after-pick reading. Picks that stop early read weaker than the 2 s ones.
6. **Verify part-off**, with both **After Place** and **Before Pick** ticked for the test.
   - **Open tip:** every pick and recycle probes the open tip, and all of them should pass.
   - **Stuck part:** put Kapton tape over the tip and press **Pick...**. It should stop with "Part
     vacuum-detected on nozzle before pick" before the nozzle goes down. Remove the tape, and set
     the feeder's feed count back by one.
7. **Record the results** in the tables above and in [Nozzle Tip Setup](NozzleSetup.md).

## Still Open

- **Confirm the −5800 part-on High** in normal use. The estimate that it puts the worst 0402
  ~350 counts inside comes from a curve, not from picks at that setting.
  `bin/vacuum-log --messages` lists every failed check.
- **Place dwell** ([#25]), currently a temporary 1000 ms. The reading is back at atmosphere in
  under 150 ms, and a longer wait doesn't help a part that's sticking for some other reason.
- **N14 on N2** ([#41]): confirm with normal picks of `n15` and `u04`, and check the `n15` pick height.
- **Cross-checks** ([#41]): N045 on N2 and N24 on N1, plus N08, N40 and N75.
- **Reporting it to Opulo** ([#42]), since the one-byte read came with the LumenPnP 4.1 config.
- **OpenPnP fixes:** the hidden part-off graph ([#43]), and stuck parts that are neither
  discarded nor retried ([#44]).

[#22]: https://github.com/NatCrutcher/lumenpnp_nwc/issues/22
[#25]: https://github.com/NatCrutcher/lumenpnp_nwc/issues/25
[#38]: https://github.com/NatCrutcher/lumenpnp_nwc/issues/38
[#41]: https://github.com/NatCrutcher/lumenpnp_nwc/issues/41
[#42]: https://github.com/NatCrutcher/lumenpnp_nwc/issues/42
[#43]: https://github.com/NatCrutcher/lumenpnp_nwc/issues/43
[#44]: https://github.com/NatCrutcher/lumenpnp_nwc/issues/44

---

*Figures are regenerated from the CSVs in [`img/vacuum/data/`](img/vacuum/data/SOURCES.md)
by `img/vacuum/make_figures.py`. `bin/vacuum-log` lists every vacuum run in an OpenPnP log.*
