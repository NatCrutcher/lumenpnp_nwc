# lumenpnp_nwc

Nathaniel W. Crutcher - Broomfield, Colorado, USA

This is my personal repo for my [LumenPnP](https://opulo.io/) (v4.1) pick-and-place machine, my
[OpenPnP](https://openpnp.org/) 2.6 configuration, plus field notes, tuning lessons, printable accessories, and an issue tracker for everything I want to fix, tune, or contribute upstream.

This is primarily for me, but I hope it may be of some value to others and some of it may turn into
contributions to OpenPnP and Opulo. I'm using AI to help.

> ⚠️ The XML under `config/` is **my machine's** live config. Offsets, calibration values,
> and positions are specific to my unit — treat them as examples, do not use them directly on your machine.

## Layout

| Path | What |
|---|---|
| `config/` | OpenPnP config (machine.xml, parts, packages, vision settings, scripts) |
| `docs/` | Notes and guides (see below) |
| `cad/` | 3D printable accessories (strip feeders, wire guide, adjustable legs) and print calibration coupons |
| `jobs/` | My OpenPnP job files |
| `feeder-sets/` | Feeders parked out of machine.xml, one file per project (see [Feeder Sets](docs/Tools.md#feeder-sets)) |
| `bin/` | Helper scripts — see [Repo Tools](docs/Tools.md) |

## Docs

- [LumenPnP Pick and Place Notes](docs/LumenPnP-Pick-and-Place-Notes.md) — install, calibration, feeders, fixes, enhancement ideas
- [LumenPnP 4.1 Setup Checklist](docs/lumenpnp-4.1-setup-checklist.md)
- [Nozzle Setup](docs/NozzleSetup.md) 
- [Nozzle Tip Change](docs/Nozzle-Tip-Change.md) — changing a tip by hand, and what to do if it was swapped with OpenPnP closed
- [Motion Limits](docs/Motion-Limits.md) 
- [Placement Offset](docs/Placement-Offset.md) — setting the board height, how far parts are pressed into the paste, and the placement Z log
- [ReferenceStripFeeder](docs/ReferenceStripFeeder.md)
- [3D Print Fit](docs/3D-Print-Fit.md) — printer, filament, and profile setup for parts that mate, plus design guidelines
- [Issue Tracking](docs/Issue-Tracking.md) — how the [Issues](https://github.com/NatCrutcher/lumenpnp_nwc/issues) here are organized (they span LumenPnP hardware, my config, and OpenPnP software)
- [OpenPnP Dev Guidelines](docs/openpnp-dev/OpenPnP_Dev_Guidelines.md) — rules for my OpenPnP fork work and selective upstream PRs
- [Local OpenPnP Build](docs/openpnp-dev/Local-Build.md) — the OpenPnP version I run, with the upstream PRs and local changes added to it
- [Config Tutorial Capture](docs/Config-Tutorial-Capture.md) — method for turning the config git history into a tuning tutorial
- [Repo Tools](docs/Tools.md) — the helper scripts in `bin/`: launching OpenPnP, feeder sets, fork workflow, bottom-vision measurement

## License

Code and scripts are under the [MIT License](LICENSE). Documentation (`docs/`) is under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) — share and adapt with attribution.
