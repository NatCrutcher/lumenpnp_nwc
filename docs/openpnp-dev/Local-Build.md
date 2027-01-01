# Local OpenPnP Build

What is in the OpenPnP build that `bin/pnptest` runs: the upstream base, the upstream pull
requests added on top of it, and my own changes. The process for changing it is in
[Local test install](OpenPnP_Dev_Guidelines.md#local-test-install).

Update this file with every redeploy. The deployed build's own record is
`~/openpnp/local-test/BUILD.txt`.

## Current Build

| | |
|---|---|
| Deployed | 2027-01-01 |
| `local-test` commit | `7bc38a56b2` |
| Upstream base | `upstream/test` at `b8ab44d11a` (2026-08-31), which is 2.6 plus early 2.7 work |
| Previous build | `1f4b748e23`, deployed earlier on 2027-01-01 |
| Stock fallback | 2.6 (`5bd404c`), run with `bin/pnp26`. It cannot load the current live config: see [Cautions](../Placement-Offset.md#cautions) |

## Added Upstream PRs

Merged upstream after the base commit, and brought in individually. They drop out of this list
when the base advances past them.

| PR | Added | What it does |
|---|---|---|
| [#1983](https://github.com/openpnp/openpnp/pull/1983) | 2027-01-01 | Photon feeder Identify works before the slot has a location |
| [#1986](https://github.com/openpnp/openpnp/pull/1986) | 2027-01-01 | Fixes Apply on the Photon feeder panel, which threw `Unwritable` and saved nothing |
| [#1987](https://github.com/openpnp/openpnp/pull/1987) | 2027-01-01 | Gives feeders found by the search a default part and slot location, so the configuration can be saved |

The defaults from #1987 are placeholders: part `FIDUCIAL-HOME` and slot location 0,0,0. OpenPnP
treats 0,0,0 as a configured location, so set the real one before enabling a feeder.

These PRs also bring in one upstream commit, `f79522d005`, which only changes a GitHub build
workflow.

## My Changes

None of these has been submitted upstream. Each branch is backed up on my fork.

| Branch | Added | Issue | What it does | Upstream draft |
|---|---|---|---|---|
| `feature/pipeline-editor-zoom-pan` | 2026-08-30 | [#10](https://github.com/NatCrutcher/lumenpnp_nwc/issues/10) | Zoom and pan in the pipeline editor's result view | [Draft](upstream-drafts/pipeline-editor-zoom-pan.md) |
| `fix/safe-z-before-homing` | 2026-09-09, 2026-09-10 | [#29](https://github.com/NatCrutcher/lumenpnp_nwc/issues/29) | Retracts to Safe Z before homing, with an optional confirmation when unhomed | [Draft](upstream-drafts/pre-home-safe-z-retract.md) |
| `fix/vacuum-check-messages` | 2026-09-13 | [#34](https://github.com/NatCrutcher/lumenpnp_nwc/issues/34) | Shows the measured level and range when a vacuum check fails | [Draft](upstream-drafts/vacuum-check-messages.md) |
| `feature/recycle-on-pick-failure` | 2026-09-13 | [#33](https://github.com/NatCrutcher/lumenpnp_nwc/issues/33) | "Part detection failure" setting, including recycling to the feeder | [Draft](upstream-drafts/recycle-on-pick-failure.md) |
| `feature/part-detection-dialog` | 2026-09-13 | [#34](https://github.com/NatCrutcher/lumenpnp_nwc/issues/34) | Asks what to do when a part-on check fails during a job | [Draft](upstream-drafts/part-detection-dialog.md) |
| `fix/retain-stuck-part` | 2026-09-13 | [#44](https://github.com/NatCrutcher/lumenpnp_nwc/issues/44) | Remembers a part still on the nozzle after place | [Draft](upstream-drafts/stuck-part-recovery.md) |
| `feature/stuck-part-recovery` | 2026-09-13 | [#44](https://github.com/NatCrutcher/lumenpnp_nwc/issues/44) | "Stuck part after place" setting with retry, hand-place, and discard | [Draft](upstream-drafts/stuck-part-recovery.md) |
| `feature/placement-offset` | 2027-01-01 | [#11](https://github.com/NatCrutcher/lumenpnp_nwc/issues/11) | [Placement Offset](../Placement-Offset.md) on the machine, from the unmerged upstream [#1939](https://github.com/openpnp/openpnp/pull/1939), plus an adjustment per nozzle tip | Not written yet |

The five branches from `fix/vacuum-check-messages` to `feature/stuck-part-recovery` are a stack, in
the order shown: each contains the ones above it. The first two of those came in with the
`feature/part-detection-dialog` merge, so they have no merge commit of their own.

## Base Changes

What the upstream base adds to stock 2.6, leaving out build and packaging work:

| PR | What it does |
|---|---|
| [#1950](https://github.com/openpnp/openpnp/pull/1950) | More compact length columns in tables |
| [#1955](https://github.com/openpnp/openpnp/pull/1955) | Fixes macOS camera permissions |
| [#1973](https://github.com/openpnp/openpnp/pull/1973) | Identify button for Photon feeders |
| [#1974](https://github.com/openpnp/openpnp/pull/1974) | Refreshes the feeder table row when a feeder's name changes |
| [#1976](https://github.com/openpnp/openpnp/pull/1976) | Fixes the contact probe sniffle dwell time setting |
| [#1977](https://github.com/openpnp/openpnp/pull/1977) | Updates the FlatLaf user interface library |
| [#1978](https://github.com/openpnp/openpnp/pull/1978) | Shows Photon feeder firmware versions; introduced the Apply bug that #1986 fixes |

## Checking the Build

```bash
cat ~/openpnp/local-test/BUILD.txt      # what is deployed
bin/openpnp-changes                     # everything since stock 2.6
bin/openpnp-changes local-test upstream/test   # upstream work not in the build
```
