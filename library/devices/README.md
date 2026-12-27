# Device reference

One entry per uCode target device. A "device" here is a mode surface
with a fixed geometry and input vocabulary that library content is
authored against — not a piece of hardware. Hosts render these
surfaces; Sonic distributes the content; global-knowledge documents
the craft (sync, never duplicate).

| Device | Mode | Geometry | Entry |
| --- | --- | --- | --- |
| Terminal | Mode 1 | 48x27 live default (80x24 legacy, 40x25 PTY pre-resize) | [mode1-terminal.md](mode1-terminal.md) |
| Teletext | Mode 7 | 74x25 reading register; 40x25 classic profile; 80x24 authored page sets | [mode7-teletext.md](mode7-teletext.md) |
| Spatial | Mode 9 | Voxel/vector scene; 40x25 teletext trace export | [mode9-spatial.md](mode9-spatial.md) |

Each entry also carries its surface contract: Mode 1 defaults,
resize clamping, scrollback/history bounds and the PTY resize
rule; Mode 7 edition-wins sizing; Mode 9 manifest register, 40x25 trace
export contract and declared-until-probed discovery status.

Mode ownership and boundaries: [docs/UCODE_MODES.md](../../docs/UCODE_MODES.md).
Machine-readable discovery manifests (`ucode.mode/1`, one per mode,
geometry checked against these entries by drift-guard R9):
[docs/MODE_MANIFESTS.md](../../docs/MODE_MANIFESTS.md).
Catalogued titles declare their runtime, skins and controls in
[catalogue.json](../catalogue.json); a title is only "verified" for a
device when its catalogue entry says so.

Measured register of every declared skin and control (29 skin
declarations / 14 ids, 35 control declarations / 6 ids, 7
path-backed skins, and the `teletext-classic` /
`teletext_classic` spelling split):
[skins-and-controls.md](skins-and-controls.md).
