---
title: "Part 2: Flow of Control, Loops & Logic"
level: "basic"
relevance: 90
category: "uCode Manual"
description: "Reference for BBC BASIC control-flow constructs: conditionals, loops, procedures, functions, and local variables. Assumes familiarity with Manual §4 BASIC Fundamentals."
---

# Part 2: Flow of Control, Loops & Logic

> **See also:** Manual §4 "BASIC Fundamentals" for the first worked examples of every construct below. This chapter is a structured reference that deepens and cross-references §4; it does not re-teach the basics.

Modern BBC BASIC is renowned for its elegant structured programming features. Unlike early Dartmouth BASIC dialects that relied heavily on `GOTO`, BBC BASIC provides full structured constructs including `IF..THEN..ELSE`, `FOR..NEXT`, `REPEAT..UNTIL`, `WHILE..ENDWHILE`, and named `PROC`s.

---

## 1. Conditionals: Making Decisions

The `IF` statement evaluates a logical condition. If true, it executes the statements following `THEN`; if false, it skips to `ELSE` (if present).

> **First introduction:** Manual §4 "Making Decisions"

```bbcbasic
INPUT "Enter player health (0-100): ", hp%
IF hp% <= 0 THEN
  PRINT "Player has fallen! Game Over."
ELSE
  PRINT "Player survives with "; hp%; " HP remaining."
ENDIF
```

**Single-line form:** `IF condition THEN action ELSE other_action` (no `ENDIF` needed).

### Relational & Logical Operators

> **First introduction:** Manual §4 "Relational & Logical Operators"

| Operator | Meaning | Example |
|---|---|---|
| `=` | Equal to | `IF score% = 100` |
| `<>` | Not equal to | `IF name$ <> ""` |
| `<` / `>` | Less than / Greater than | `IF x% < 0 OR x% > 39` |
| `<=` / `>=` | Less than or equal / Greater or equal | `IF level% >= 5` |
| `AND` | Logical conjunction (both true) | `IF hp% > 0 AND mana% > 10` |
| `OR` | Logical disjunction (either true) | `IF key$ = "Q" OR key$ = "q"` |
| `NOT` | Logical negation | `IF NOT game_over%` |

---

## 2. Counted Loops: `FOR ... NEXT`

When you know in advance how many times a block of code should repeat, use `FOR ... NEXT`:

> **First introduction:** Manual §4 "Loops"

```bbcbasic
REM Print the 7 times table
FOR i% = 1 TO 10
  PRINT i%; " x 7 = "; i% * 7
NEXT i%
```

You can specify a custom increment or decrement with `STEP`:

> **First introduction:** Manual §4 "Loops" (STEP example)

```bbcbasic
REM Rocket countdown
FOR countdown% = 10 TO 1 STEP -1
  PRINT countdown%; "..."
NEXT countdown%
BEEP
PRINT "BLAST OFF!"
```

---

## 3. Conditional Loops: `REPEAT` and `WHILE`

### The `REPEAT ... UNTIL` Loop
The statements inside a `REPEAT` block are executed at least once. The loop checks the exit condition at the bottom:

> **First introduction:** Manual §4 "Loops"

```bbcbasic
score% = 0
REPEAT
  INPUT "Enter a number to add (0 to finish): ", num%
  score% = score% + num%
  PRINT "Current total: "; score%
UNTIL num% = 0
PRINT "Final score: "; score%
```

### The `WHILE ... ENDWHILE` Loop
The `WHILE` loop tests its condition at the top before running any code. If the condition is initially false, the loop body never runs:

> **First introduction:** Manual §4 "Loops"

```bbcbasic
power% = 100
WHILE power% > 10
  PRINT "System operational. Power at "; power%; "%"
  power% = power% - 25
ENDWHILE
PRINT "Warning: Emergency reserves engaged!"
```

---

## 4. Named Procedures (`PROC`)

Procedures allow you to break your program into modular, reusable blocks. A procedure is defined with `DEF PROC_name` and ended with `ENDPROC`. Call it with `PROC_name`.

> **First introduction:** Manual §4 "Procedures and Functions"

```bbcbasic
CLS
PROC_banner("THE DUNGEON ENTRANCE")
PRINT "You stand before a carved obsidian gateway."
PROC_banner("CHOOSE YOUR PATH")
END

DEF PROC_banner(title$)
  PRINT STRING$(40, "=")
  PRINT "  "; title$
  PRINT STRING$(40, "=")
ENDPROC
```

**Note:** The `STRING$` function (`STRING$(n, ch$)`) repeats a character `n` times — useful for drawing lines and borders.

### Local Variables with `LOCAL`
To prevent procedures from accidentally modifying variables in the main program, declare variables as `LOCAL`:

> **First introduction:** Manual §4 "Local Variables with `LOCAL`"

```bbcbasic
DEF PROC_draw_box(w%, h%)
  LOCAL row%, col%
  FOR row% = 1 TO h%
    FOR col% = 1 TO w%
      PRINT "#";
    NEXT col%
    PRINT
  NEXT row%
ENDPROC
```

---

## 5. Named Functions (`FN`)

Functions are similar to procedures, but they return a value directly. A function definition begins with `DEF FN_name` and returns with an assignment `= result`:

> **First introduction:** Manual §4 "Procedures and Functions"

```bbcbasic
CLS
INPUT "Enter weapon base damage: ", base%
INPUT "Enter strength bonus: ", str%
total_dmg% = FN_calculate_damage(base%, str%)
PRINT "Total inflicted damage: "; total_dmg%
END

DEF FN_calculate_damage(base%, str%)
  LOCAL bonus%
  bonus% = INT(str% * 1.5)
  = base% + bonus%
```

---

## Summary & Hands-On Exercise

In this part you learned (as introduced in Manual §4):
- How to branch execution using `IF..THEN..ELSE`.
- How to iterate with `FOR..NEXT`, `REPEAT..UNTIL`, and `WHILE..ENDWHILE`.
- How to structure modular code with `DEF PROC` and `DEF FN`.
- How to protect variable scope using `LOCAL`.

**Exercise 2.1 — Guess the Number (extends the §4 worked example):**
The §4 worked example "Number Guessing Game" uses a `REPEAT..UNTIL` loop with multiple `IF` statements. Extend it to:
1. Count how many guesses the player took (declare a `guesses%` counter before the loop).
2. Display the count when they win.
3. Add a `WHILE` loop wrapper that asks "Play again? (Y/N)" and restarts the game if they answer `Y`.

> **Reference program:** The §4 guessing game is the starting point. No separate catalogue entry exists for this exercise — it is a modification of the illustrative example in §4.
