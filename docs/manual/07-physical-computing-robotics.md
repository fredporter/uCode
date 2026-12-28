---
title: "Part 7: Physical Computing & Recycled Robotics"
level: "intermediate"
relevance: 85
category: "uCode Manual"
description: "Byte-stream verbs in BBC BASIC, what hardware support actually ships today, and the planned serial/robotics interface."
---

# Part 7: Physical Computing & Recycled Robotics

Computing is most exciting when code steps out of the screen and
interacts with the physical world. This chapter is honest about where
uCode stands on that road: the **byte-stream verbs ship**, the
**hardware device behind them does not — yet**. Read the status table
first, then learn the stream pattern against a file, which is exactly
the pattern a serial device will use when it lands.

## Status: shipped vs planned

| Piece | State | Evidence in tree |
|---|---|---|
| File byte streams: `OPENIN`/`OPENOUT`/`OPENUP`, `BPUT#`, `BGET#`, `CLOSE#`, `EOF#`, `EXT#`, `PTR#` | Documented verbs | `runtimes/basic/docs/UCODE1_USER_GUIDE.md` (File Operations); `programs/uconstruct/src/uconstruct.bbc` opens a file with `OPENIN` |
| `WAIT frames` (50Hz, 20ms/frame) and `DELAY ms` | Documented verbs | UCODE1 user guide; `WAIT 50` is one second, not 50ms |
| Mode 7 telemetry display (`MODE 7`, `COLOUR`, `PRINT TAB(col,row)`) | Shipped display contract | Part 3 of this manual; 40x25 grid, columns 0–39, rows 0–24 |
| `SER:9600` serial device name | **(planned)** | No `SER:` device, serial, GPIO, motor or sensor code exists in the uCode tree |
| Hardware discovery (serial/Bluetooth ports) and mDNS pairing | **(planned)** | No discovery or networking code in tree; earlier drafts named Sonic Screwdriver / uCore-Networking layers that are not implemented here |
| BBC BASIC for SDL engine as the hardware host | Unverified rung | `runtimes/basic/bbcsdl/README.md`: offline-restorable archive only, target still `unverified`; the normal BASIC Terminal uses the native BBC BASIC Console artifact |

So: do not wire a motor to a `SER:` program and expect it to run
today. Do learn the stream discipline below — it transfers unchanged.

## The byte-stream verbs

A stream is opened, read or written one byte at a time, and closed:

```basic
10 REM Byte-stream shape (file-backed, runs with documented verbs)
20 CH% = OPENUP("telemetry.bin")
30 IF CH% = 0 THEN PRINT "Stream not available": END
40 BPUT#CH%, 180 : REM one byte out, 0-255 only
50 CLOSE#CH%
```

Rules that matter on any stream, file or serial:

- **Validate before you send.** `BPUT#` takes a byte. An angle, a
  speed or a temperature outside 0–255 must be rejected in your
  program, never silently wrapped — on hardware, a wrapped byte is a
  wrong movement, not a wrong number.
- **A zero handle means no stream.** Test the `OPENIN`/`OPENUP`
  result before the first `BGET#`/`BPUT#`, as above.
- **Reads can end or stall.** On a file, `EOF#` tells you the stream
  is finished. A serial sensor has no end-of-file: a planned device
  must define what `BGET#` returns when no byte has arrived (the
  BBC convention is to block, or return -1 on EOF), and your loop
  must survive both.
- **Always `CLOSE#`.** On hardware, closing is also how you tell the
  device to stop: design the device so a closed stream means motors
  off, not motors holding their last command forever.

## Practise today: a file-backed gripper simulator

This is the gripper exercise rewritten against a file, so every verb
in it is a documented one. The only line that changes when the serial
device lands is the `OPENUP` argument.

```basic
10 REM Gripper controller, file-backed simulator
20 GRIPPER% = OPENUP("gripper.bin")
30 IF GRIPPER% = 0 THEN PRINT "Error: stream not available": END
40 PRINT "Calibrating gripper (simulated)..."
50 BPUT#GRIPPER%, 180 : REM 180 = fully open
60 WAIT 50 : REM 50 frames at 50Hz = 1 second to settle
70 REPEAT
80   PRINT "Gripper angle (0=closed, 180=open, -1=exit): ";
90   INPUT ANGLE%
100   IF ANGLE% >= 0 AND ANGLE% <= 180 THEN
110     BPUT#GRIPPER%, ANGLE%
120     PRINT "Command sent: "; ANGLE%
130   ELSE
140     IF ANGLE% >= 0 THEN PRINT "Rejected: outside 0-180"
150   ENDIF
160 UNTIL ANGLE% < 0
170 CLOSE#GRIPPER%
180 PRINT "Gripper stream closed safely."
```

Note `WAIT 50`, not a millisecond delay: `WAIT` counts 50Hz frames.
Use `DELAY ms` when you mean milliseconds.

## Framing: one byte is not a protocol (planned)

A single raw byte per command works for a classroom gripper and fails
everywhere else: one dropped or garbled byte desynchronises every
reading after it, and a two-byte value (a 0–1023 sensor reading, a
signed temperature) does not fit at all. Before any real device
ships, the planned serial interface needs a framing contract, for
example:

1. A start marker byte that cannot appear in the payload, or an
   escaped payload.
2. A length or fixed record size per message type.
3. A checksum byte, so a corrupted frame is dropped, not obeyed.
4. A device-side timeout: no valid frame within the window means
   stop, the same fail-safe as `CLOSE#`.

Until that contract exists and is tested against a real device,
treat every serial example — including older drafts of this chapter
that opened `SER:9600` directly — as a sketch of intent, not a
program.

## Mirroring sensors on a Mode 7 display

The display half of telemetry does ship. This loop reads byte pairs
from a file (distance, then temperature) and paints them on the
40x25 Mode 7 grid; swap the `OPENIN` target for the planned device
later and the display code is unchanged. Colours use `COLOUR` as in
Part 3 — `CHR$(131)` and friends are teletext control codes that
occupy a character cell, not free colour switches.

```basic
10 MODE 7: CLS
20 SENSOR% = OPENIN("telemetry.bin")
30 IF SENSOR% = 0 THEN PRINT "No telemetry stream": END
40 COLOUR 3
50 PRINT TAB(2,1); "ROBOTIC SENSOR TELEMETRY"
60 REPEAT
70   DIST% = BGET#SENSOR%
80   TEMP% = BGET#SENSOR%
90   COLOUR 1
100   PRINT TAB(2,5); "Distance: "; DIST%; " cm   "
110   COLOUR 2
120   PRINT TAB(2,7); "Temp:     "; TEMP%; " C    "
130   WAIT 20 : REM 20 frames = 0.4s between refreshes
140 UNTIL EOF#SENSOR%
150 CLOSE#SENSOR%
```

The trailing spaces matter: without them, a shorter new value leaves
digits from the previous reading on screen. The `EOF#` exit matters
too — an earlier draft looped `UNTIL FALSE` and could never end
cleanly or close its stream.

## Safety, before anything moves

- **Power is separate.** Motors and servos draw far more than a
  logic pin or USB port should supply. Recycled robotics still needs
  a proper supply, a common ground, and a fuse or current limit.
- **A physical stop beats a software stop.** Keep a switch or
  unplug within reach; a hung program cannot `CLOSE#` anything.
- **Never obey an unvalidated byte.** Range-check commands on the
  device side as well as in BASIC, and default to stopped on reset,
  on stream close, and on frame timeout.
- **Bench-test unloaded.** First runs with wheels off the ground,
  gripper empty, arm unable to reach anything breakable — including
  fingers.

## Where this goes next

The queued work, in order: a framing contract, one real serial
device behind the stream verbs on a named host, a device-library
entry recording that host at the `observed` then `verified` rung
(the same ladder the BBC SDL runtime is climbing), and only then
discovery/pairing. When the first device lands, this chapter's
simulator becomes the hardware example by changing one line — and
the status table at the top gets updated in the same commit.
