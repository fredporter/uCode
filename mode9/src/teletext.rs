//! Teletext page composition for the After Hours collection.
//!
//! Pages are 80 × 24 character cells. Row 1 is the masthead; graphics are drawn
//! in GridCore's dot space, where one character cell carries a 2 × 3 mosaic of
//! six paintable dots. A page keeps three independently reviewable layers —
//! `header`, `scene`, `subject` — in the shape the uCore approvals matrix
//! exports, so an engine result can be compared cell by cell.
//!
//! The mosaic packing, the Bresenham line walk and the sextant codepoint table
//! are ports of `uCode/packages/gridcore` (`src/teletext/graphics.ts` and
//! `src/seeds/render-seed.ts`). The characters are identical on purpose: a
//! repainted cell must serialise to the same sextant the Reader already draws.
//!
//! Masthead slots follow the After Hours map in `docs/AFTER_HOURS_TELETEXT.md`:
//! receiver selector at column 1, service at 6, transmitted page at 22, body
//! headline at 27, artwork status at 51 and a clock right-aligned through
//! column 80.

use serde::{Deserialize, Serialize};
use std::path::Path;

/// Exported page width in character cells.
pub const COLUMNS: usize = 80;
/// Exported page height in character rows.
pub const ROWS: usize = 24;
/// GridCore mosaics span two character columns.
pub const MOSAIC_COLUMNS: usize = 2;
/// GridCore mosaics span three character rows.
pub const MOSAIC_ROWS: usize = 3;
/// The three reviewable layers, in export order.
pub const LAYERS: [&str; 3] = ["header", "scene", "subject"];

/// One-based masthead slot positions.
pub const SLOT_SELECTOR: usize = 1;
pub const SLOT_SERVICE: usize = 6;
pub const SLOT_PAGE: usize = 22;
pub const SLOT_TITLE: usize = 27;
pub const SLOT_STATUS: usize = 51;
pub const SLOT_CLOCK: usize = 65;

/// A decoder-compatible transmission row is 40 characters wide.
pub const BROADCAST_COLUMNS: usize = 40;
/// Column 1 is reserved for a control code, so nothing is authored there.
pub const CONTROL_COLUMN: usize = 1;
/// 40-column masthead slots, one-based: page 2, service 6, title 18, clock 31.
/// The title starts one column after an eleven-character service ends, so they
/// never abut.
pub const SLOT_BROADCAST_PAGE: usize = 2;
pub const SLOT_BROADCAST_SERVICE: usize = 6;
pub const SLOT_BROADCAST_TITLE: usize = 18;
pub const SLOT_BROADCAST_CLOCK: usize = 31;

/// White text on black, the defaults the matrix uses for authored cells.
pub const DEFAULT_FG: u8 = 7;
pub const DEFAULT_BG: u8 = 0;

/// Bit for each of the six mosaic dots, ordered top-left to bottom-right.
const DOT_MASKS: [u8; 6] = [1, 2, 4, 8, 16, 32];

/// Sextant digit strings indexed 0–59, matching U+1FB00–U+1FB3B in order.
/// Digits: 1=TL 2=TR 3=ML 4=MR 5=BL 6=BR.
const SEXTANT_DIGITS: [&str; 60] = [
    "1", "2", "12", "3", "13", "23", "123", "4", "14", "24", "124", "34", "134", "234", "1234", "5",
    "15", "25", "125", "35", "235", "1235", "45", "145", "245", "1245", "345", "1345", "2345",
    "12345", "6", "16", "26", "126", "36", "136", "236", "1236", "46", "146", "246", "1246", "346",
    "1346", "2346", "12346", "56", "156", "256", "1256", "356", "1356", "2356", "12356", "456",
    "1456", "2456", "12456", "3456", "123456",
];

const fn digits_to_pattern(digits: &str) -> u8 {
    let bytes = digits.as_bytes();
    let mut pattern = 0u8;
    let mut index = 0;
    while index < bytes.len() {
        let digit = bytes[index] - b'0';
        pattern |= 1 << (digit - 1);
        index += 1;
    }
    pattern
}

const fn build_pattern_codes() -> [u32; 64] {
    let mut codes = [0u32; 64];
    let mut index = 0;
    while index < SEXTANT_DIGITS.len() {
        let pattern = digits_to_pattern(SEXTANT_DIGITS[index]) as usize;
        codes[pattern] = 0x1fb00 + index as u32;
        index += 1;
    }
    // Patterns with no sextant codepoint of their own.
    codes[21] = 0x258c; // ▌ left half ("135")
    codes[63] = 0x2588; // █ full block
    codes
}

const PATTERN_CODES: [u32; 64] = build_pattern_codes();

/// Convert a 6-bit mosaic pattern to its display character.
pub fn pattern_to_char(pattern: u8) -> char {
    let pattern = pattern & 0x3f;
    if pattern == 0 {
        return ' ';
    }
    // Patterns 61/62 ("all but one dot") have no codepoint; snap to the full
    // block so coarse shapes stay solid rather than showing holes.
    if pattern == 61 || pattern == 62 {
        return '\u{2588}';
    }
    match PATTERN_CODES[pattern as usize] {
        0 => ' ',
        code => char::from_u32(code).unwrap_or(' '),
    }
}

/// Reverse of [`pattern_to_char`]: sextant or block character to a pattern.
pub fn char_to_pattern(character: &str) -> u8 {
    let code = character.chars().next().map(u32::from);
    let Some(code) = code else { return 0 };
    for (pattern, candidate) in PATTERN_CODES.iter().enumerate() {
        if *candidate == code && code != 0 {
            return pattern as u8;
        }
    }
    0
}


/// One character cell. `mosaic` marks a cell that carries dot art rather than
/// text, exactly as `GridCell` does in GridCore.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cell {
    #[serde(rename = "char")]
    pub character: String,
    pub fg: u8,
    pub bg: u8,
    #[serde(default)]
    pub mosaic: bool,
}

impl Default for Cell {
    fn default() -> Self {
        Cell {
            character: " ".to_string(),
            fg: DEFAULT_FG,
            bg: DEFAULT_BG,
            mosaic: false,
        }
    }
}

impl Cell {
    /// The six-bit pattern this cell draws, or 0 for a text cell.
    pub fn pattern(&self) -> u8 {
        if self.mosaic {
            char_to_pattern(&self.character)
        } else {
            0
        }
    }
}

/// An 80 × 24 grid of cells; the working shape for one layer.
pub type Grid = Vec<Vec<Cell>>;

/// A blank page-sized grid.
pub fn blank_grid() -> Grid {
    blank_grid_width(COLUMNS)
}

/// A blank grid of the requested width. A 40-column decoder edition is narrower
/// than the 80-column master, so width is never assumed.
pub fn blank_grid_width(columns: usize) -> Grid {
    vec![vec![Cell::default(); columns]; ROWS]
}

/// Columns in a grid, taken from its own first row.
fn grid_columns(grid: &Grid) -> usize {
    grid.first().map(Vec::len).unwrap_or(0)
}

/// Set the mosaic dot at dot-space `(x, y)`. Dot space is twice as wide and
/// three times as tall as the character grid.
pub fn paint_mosaic_dot(
    grid: &mut Grid,
    x: i32,
    y: i32,
    colour: u8,
    background: Option<u8>,
    erase: bool,
) -> bool {
    let dots_x = (grid_columns(grid) * MOSAIC_COLUMNS) as i32;
    let dots_y = (ROWS * MOSAIC_ROWS) as i32;
    if x < 0 || y < 0 || x >= dots_x || y >= dots_y {
        return false;
    }

    let cell_x = (x / MOSAIC_COLUMNS as i32) as usize;
    let cell_y = (y / MOSAIC_ROWS as i32) as usize;
    let bit = DOT_MASKS
        [(y % MOSAIC_ROWS as i32) as usize * MOSAIC_COLUMNS + (x % MOSAIC_COLUMNS as i32) as usize];
    let cell = &mut grid[cell_y][cell_x];
    let current = cell.pattern();
    let pattern = if erase { current & !bit } else { current | bit };

    cell.character = pattern_to_char(pattern).to_string();
    cell.fg = colour;
    if let Some(value) = background {
        cell.bg = value;
    }
    cell.mosaic = true;
    true
}

/// Draw a line between two dot-space points, using GridCore's walk.
pub fn draw_mosaic_line(
    grid: &mut Grid,
    from: (i32, i32),
    to: (i32, i32),
    colour: u8,
    background: Option<u8>,
    erase: bool,
) {
    let mut x = from.0;
    let mut y = from.1;
    let end_x = to.0;
    let end_y = to.1;
    let dx = (end_x - x).abs();
    let sx = if x < end_x { 1 } else { -1 };
    let dy = -(end_y - y).abs();
    let sy = if y < end_y { 1 } else { -1 };
    let mut error = dx + dy;

    loop {
        paint_mosaic_dot(grid, x, y, colour, background, erase);
        if x == end_x && y == end_y {
            break;
        }
        let twice = error * 2;
        if twice >= dy {
            error += dy;
            x += sx;
        }
        if twice <= dx {
            error += dx;
            y += sy;
        }
    }
}

/// Is the mosaic dot at dot-space `(x, y)` set?
pub fn dot_is_set(grid: &Grid, x: i32, y: i32) -> bool {
    let dots_x = (grid_columns(grid) * MOSAIC_COLUMNS) as i32;
    let dots_y = (ROWS * MOSAIC_ROWS) as i32;
    if x < 0 || y < 0 || x >= dots_x || y >= dots_y {
        return false;
    }
    let cell_x = (x / MOSAIC_COLUMNS as i32) as usize;
    let cell_y = (y / MOSAIC_ROWS as i32) as usize;
    let bit = DOT_MASKS
        [(y % MOSAIC_ROWS as i32) as usize * MOSAIC_COLUMNS + (x % MOSAIC_COLUMNS as i32) as usize];
    grid[cell_y][cell_x].pattern() & bit != 0
}

/// Draw a rectangle between two dot-space corners; `filled` fills it with rows.
pub fn draw_mosaic_rectangle(
    grid: &mut Grid,
    from: (i32, i32),
    to: (i32, i32),
    colour: u8,
    background: Option<u8>,
    filled: bool,
    erase: bool,
) {
    let left = from.0.min(to.0);
    let right = from.0.max(to.0);
    let top = from.1.min(to.1);
    let bottom = from.1.max(to.1);

    if filled {
        for y in top..=bottom {
            draw_mosaic_line(grid, (left, y), (right, y), colour, background, erase);
        }
        return;
    }

    draw_mosaic_line(grid, (left, top), (right, top), colour, background, erase);
    draw_mosaic_line(grid, (right, top), (right, bottom), colour, background, erase);
    draw_mosaic_line(grid, (right, bottom), (left, bottom), colour, background, erase);
    draw_mosaic_line(grid, (left, bottom), (left, top), colour, background, erase);
}

/// Flood fill the connected region containing `start`, setting dots or clearing
/// them when `erase` is set.
pub fn fill_mosaic_region(
    grid: &mut Grid,
    start: (i32, i32),
    colour: u8,
    background: Option<u8>,
    erase: bool,
) {
    let dots_x = (grid_columns(grid) * MOSAIC_COLUMNS) as i32;
    let dots_y = (ROWS * MOSAIC_ROWS) as i32;
    if start.0 < 0 || start.1 < 0 || start.0 >= dots_x || start.1 >= dots_y {
        return;
    }
    let target = dot_is_set(grid, start.0, start.1);
    // GridCore returns early when the region already holds the replacement.
    if target != erase {
        return;
    }

    let mut pending = vec![start];
    let mut visited = std::collections::HashSet::new();
    while let Some((x, y)) = pending.pop() {
        if !visited.insert((x, y)) {
            continue;
        }
        if x < 0 || y < 0 || x >= dots_x || y >= dots_y {
            continue;
        }
        if dot_is_set(grid, x, y) != target {
            continue;
        }
        paint_mosaic_dot(grid, x, y, colour, background, erase);
        pending.push((x - 1, y));
        pending.push((x + 1, y));
        pending.push((x, y - 1));
        pending.push((x, y + 1));
    }
}

/// Stamp a motif authored as rows of `#` (set) and anything else (unset).
pub fn stamp_mosaic(
    grid: &mut Grid,
    origin: (i32, i32),
    rows: &[&str],
    colour: u8,
    background: Option<u8>,
    erase: bool,
) {
    for (y, row) in rows.iter().enumerate() {
        for (x, character) in row.chars().enumerate() {
            if character == '#' {
                paint_mosaic_dot(
                    grid,
                    origin.0 + x as i32,
                    origin.1 + y as i32,
                    colour,
                    background,
                    erase,
                );
            }
        }
    }
}

/// Write text at a zero-based cell position. A space leaves the cell alone,
/// which is how the approvals matrix composes a banner over existing art.
pub fn write_text(grid: &mut Grid, x: usize, y: usize, value: &str, fg: u8, bg: u8) {
    if y >= ROWS {
        return;
    }
    let columns = grid_columns(grid);
    for (offset, character) in value.chars().enumerate() {
        let column = x + offset;
        if column >= columns {
            break;
        }
        if character == ' ' {
            continue;
        }
        grid[y][column] = Cell {
            character: character.to_string(),
            fg,
            bg,
            mosaic: false,
        };
    }
}

/// A placeable cell, in the shape the approvals matrix exports.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PositionedCell {
    pub x: usize,
    pub y: usize,
    pub cell: Cell,
}

/// One reviewable layer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Layer {
    pub id: String,
    pub cells: Vec<PositionedCell>,
}

/// GridCore mosaic geometry carried in the export.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Mosaic {
    pub columns: usize,
    pub rows: usize,
}

/// The row-1 masthead fields.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct Masthead {
    /// Receiver selector, e.g. `P301`.
    pub selector: String,
    /// Service or channel name, e.g. `AFTER HOURS`.
    pub service: String,
    /// Transmitted page number, e.g. `301`.
    pub page: String,
    /// Body headline, e.g. `FREE FLIGHT`.
    pub title: String,
    /// Artwork status, e.g. `FUEL 03`.
    pub status: String,
    /// Right-aligned clock, e.g. `SAT 00:13/08`.
    pub clock: String,
}

impl Masthead {
    /// Reflow the fields into an 80-column row 1.
    ///
    /// Each field is bounded by the next slot, so a long service name cannot
    /// overwrite the page number and a long title cannot reach the status. The
    /// clock is right-aligned through column 80.
    pub fn reflow(&self) -> String {
        let mut row = [' '; COLUMNS];
        write_slot(&mut row, SLOT_SELECTOR, SLOT_SERVICE, &self.selector);
        write_slot(&mut row, SLOT_SERVICE, SLOT_PAGE, &self.service);
        write_slot(&mut row, SLOT_PAGE, SLOT_TITLE, &self.page);
        write_slot(&mut row, SLOT_TITLE, SLOT_STATUS, &self.title);
        write_slot(&mut row, SLOT_STATUS, SLOT_CLOCK, &self.status);

        let width = COLUMNS - SLOT_CLOCK + 1;
        let clock: Vec<char> = self.clock.chars().take(width).collect();
        let start = COLUMNS - clock.len();
        for (index, character) in clock.iter().enumerate() {
            row[start + index] = *character;
        }
        row.iter().collect()
    }

    /// Reflow the fields into a 40-column decoder row.
    ///
    /// Column 1 stays blank for a control code, so a decoder can set colour and
    /// alpha before the first glyph. The service gives up the `AFTER HOURS`
    /// spacing and the clock loses its day prefix to fit 39 usable columns.
    pub fn reflow_broadcast(&self) -> String {
        let mut row = [' '; BROADCAST_COLUMNS];
        write_slot(&mut row, SLOT_BROADCAST_PAGE, SLOT_BROADCAST_SERVICE, &self.page);
        write_slot(&mut row, SLOT_BROADCAST_SERVICE, SLOT_BROADCAST_TITLE, &self.service);
        write_slot(&mut row, SLOT_BROADCAST_TITLE, SLOT_BROADCAST_CLOCK, &self.title);

        let short = match self.clock.split_once(' ') {
            Some((_, time)) => time.to_string(),
            None => self.clock.clone(),
        };
        let width = BROADCAST_COLUMNS - SLOT_BROADCAST_CLOCK + 1;
        let clock: Vec<char> = short.chars().take(width).collect();
        let start = BROADCAST_COLUMNS - clock.len();
        for (index, character) in clock.iter().enumerate() {
            row[start + index] = *character;
        }
        row.iter().collect()
    }
}

fn write_slot<const N: usize>(row: &mut [char; N], start: usize, end: usize, value: &str) {
    let offset = start - 1;
    let width = end.saturating_sub(start);
    for (index, character) in value.chars().take(width).enumerate() {
        row[offset + index] = character;
    }
}

/// Per-slot colours for the masthead, carried as data so a page can restyle.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct MastheadColours {
    pub selector: u8,
    pub service: u8,
    pub page: u8,
    pub title: u8,
    pub status: u8,
    pub clock: u8,
}

impl Default for MastheadColours {
    fn default() -> Self {
        MastheadColours {
            selector: 3,
            service: 6,
            page: DEFAULT_FG,
            title: DEFAULT_FG,
            status: 3,
            clock: DEFAULT_FG,
        }
    }
}

fn header_grid(masthead: &Masthead, colours: &MastheadColours) -> Grid {
    let mut grid = blank_grid();
    let row: Vec<char> = masthead.reflow().chars().collect();
    let slots: [(usize, usize, u8); 5] = [
        (SLOT_SELECTOR, SLOT_SERVICE, colours.selector),
        (SLOT_SERVICE, SLOT_PAGE, colours.service),
        (SLOT_PAGE, SLOT_TITLE, colours.page),
        (SLOT_TITLE, SLOT_STATUS, colours.title),
        (SLOT_STATUS, SLOT_CLOCK, colours.status),
    ];
    for (start, end, colour) in slots {
        for column in start - 1..end - 1 {
            let character = row.get(column).copied().unwrap_or(' ');
            if character == ' ' {
                continue;
            }
            grid[0][column] = Cell {
                character: character.to_string(),
                fg: colour,
                bg: DEFAULT_BG,
                mosaic: false,
            };
        }
    }
    for column in (SLOT_CLOCK - 1)..COLUMNS {
        let character = row.get(column).copied().unwrap_or(' ');
        if character == ' ' {
            continue;
        }
        grid[0][column] = Cell {
            character: character.to_string(),
            fg: colours.clock,
            bg: DEFAULT_BG,
            mosaic: false,
        };
    }
    grid
}

/// The After Hours page export, compatible with the approvals matrix.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Page {
    pub version: u8,
    pub task: String,
    pub runner: String,
    pub page: u16,
    pub columns: usize,
    pub rows: usize,
    pub mosaic: Mosaic,
    pub layers: Vec<Layer>,
}

impl Page {
    /// An empty page carrying the three layers in export order.
    pub fn new(page: u16) -> Self {
        Page {
            version: 1,
            task: "after-hours-teletext".to_string(),
            runner: "teletext-grid".to_string(),
            page,
            columns: COLUMNS,
            rows: ROWS,
            mosaic: Mosaic {
                columns: MOSAIC_COLUMNS,
                rows: MOSAIC_ROWS,
            },
            layers: LAYERS
                .iter()
                .map(|id| Layer {
                    id: (*id).to_string(),
                    cells: Vec::new(),
                })
                .collect(),
        }
    }

    /// Compose the layers into one grid; a later layer wins, as in the matrix.
    pub fn compose(&self) -> Grid {
        let mut grid = blank_grid_width(self.columns);
        for layer in &self.layers {
            for placed in &layer.cells {
                if placed.x < COLUMNS && placed.y < ROWS {
                    grid[placed.y][placed.x] = placed.cell.clone();
                }
            }
        }
        grid
    }

    /// Serialise the export the approvals matrix downloads.
    pub fn to_json(&self) -> anyhow::Result<String> {
        Ok(serde_json::to_string_pretty(self)?)
    }
}

/// Which art layer a broadcast grid is being built for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum BroadcastLayer {
    Scene,
    Subject,
}

/// Turn a finished grid into exported cells, dropping untouched blanks.
fn layer_from_grid(id: &str, grid: &Grid, columns: usize) -> Layer {
    let mut cells = Vec::new();
    for (y, row) in grid.iter().enumerate() {
        for (x, cell) in row.iter().enumerate() {
            if x >= columns {
                break;
            }
            if cell.character == " " && !cell.mosaic {
                continue;
            }
            cells.push(PositionedCell {
                x,
                y,
                cell: cell.clone(),
            });
        }
    }
    Layer {
        id: id.to_string(),
        cells,
    }
}

/// Sample every second cell column, leaving column 1 free for a control code.
fn resample_half(source: &Grid) -> Grid {
    let mut grid = blank_grid_width(BROADCAST_COLUMNS);
    for y in 0..ROWS {
        // Zero-based index of the first column after the reserved control column.
        for x in CONTROL_COLUMN..BROADCAST_COLUMNS {
            let source_x = x * 2;
            if source_x < COLUMNS {
                grid[y][x] = source[y][source_x].clone();
            }
        }
    }
    grid
}

fn default_fg() -> u8 {
    DEFAULT_FG
}

/// A text primitive at a zero-based cell position.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TextPrimitive {
    pub x: usize,
    pub y: usize,
    pub value: String,
    #[serde(default = "default_fg")]
    pub fg: u8,
}

/// One drawing instruction. Dot-space coordinates address the 2 × 3 mosaic
/// grid; `text` addresses cells. Instructions run in the order they appear, so
/// a headline can be laid over art.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
pub enum Primitive {
    /// A single mosaic dot.
    Dot {
        at: (i32, i32),
        colour: u8,
        /// Clear the dot instead of setting it, for knockouts.
        #[serde(default)]
        erase: bool,
    },
    /// A dot-space segment.
    Line {
        from: (i32, i32),
        to: (i32, i32),
        colour: u8,
        #[serde(default)]
        erase: bool,
    },
    /// A dot-space rectangle, outline or filled with rows.
    Rect {
        from: (i32, i32),
        to: (i32, i32),
        colour: u8,
        #[serde(default)]
        filled: bool,
        #[serde(default)]
        erase: bool,
    },
    /// Flood fill the connected region containing `at`.
    Fill {
        at: (i32, i32),
        colour: u8,
        #[serde(default)]
        erase: bool,
    },
    /// A motif authored as rows, where `#` is a set dot.
    Stamp {
        at: (i32, i32),
        colour: u8,
        rows: Vec<String>,
        /// Clear the motif's dots instead of setting them, for knockouts.
        #[serde(default)]
        erase: bool,
    },
    /// Cells, not dots.
    Text {
        x: usize,
        y: usize,
        value: String,
        #[serde(default = "default_fg")]
        fg: u8,
    },
}

/// One layer of art, in the order the instructions run.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArtLayer {
    #[serde(default)]
    pub primitives: Vec<Primitive>,
}

impl ArtLayer {
    /// Render the instructions onto a blank page grid.
    pub fn render(&self) -> Grid {
        self.render_width(COLUMNS)
    }

    /// Render the instructions onto a grid of the requested width.
    pub fn render_width(&self, columns: usize) -> Grid {
        let mut grid = blank_grid_width(columns);
        for primitive in &self.primitives {
            match primitive {
                Primitive::Dot { at, colour, erase } => {
                    paint_mosaic_dot(&mut grid, at.0, at.1, *colour, None, *erase);
                }
                Primitive::Line {
                    from,
                    to,
                    colour,
                    erase,
                } => {
                    draw_mosaic_line(&mut grid, *from, *to, *colour, None, *erase);
                }
                Primitive::Rect {
                    from,
                    to,
                    colour,
                    filled,
                    erase,
                } => draw_mosaic_rectangle(&mut grid, *from, *to, *colour, None, *filled, *erase),
                Primitive::Fill { at, colour, erase } => {
                    fill_mosaic_region(&mut grid, *at, *colour, None, *erase);
                }
                Primitive::Stamp {
                    at,
                    colour,
                    rows,
                    erase,
                } => {
                    let rows: Vec<&str> = rows.iter().map(String::as_str).collect();
                    stamp_mosaic(&mut grid, *at, &rows, *colour, None, *erase);
                }
                Primitive::Text { x, y, value, fg } => {
                    write_text(&mut grid, *x, *y, value, *fg, DEFAULT_BG);
                }
            }
        }
        grid
    }
}

/// Where a fixture's placement comes from, so a run can be reproduced.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Provenance {
    pub source: String,
    pub brief: String,
    #[serde(default)]
    pub reference_capture: Option<serde_json::Value>,
    #[serde(default)]
    pub known_gaps: Option<String>,
}

/// Art authored specifically for the 40-column decoder edition.
///
/// A fixture without these layers falls back to resampling the 80-column master,
/// which halves horizontal detail. A page whose art spans the full width needs its
/// own composition here.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct BroadcastEdition {
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub scene: Option<ArtLayer>,
    #[serde(default)]
    pub subject: Option<ArtLayer>,
}

/// A P301/P302 compatibility fixture: reference metadata plus art primitives.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CompatibilityFixture {
    pub schema: String,
    pub page: u16,
    pub task: String,
    pub runner: String,
    pub columns: usize,
    pub rows: usize,
    pub mosaic: Mosaic,
    pub masthead: Masthead,
    #[serde(default)]
    pub masthead_colours: MastheadColours,
    pub provenance: Provenance,
    /// Row-1 placements the uCore matrix writes today, kept for the parity test.
    #[serde(default)]
    pub reference_header: Vec<TextPrimitive>,
    #[serde(default)]
    pub scene: ArtLayer,
    #[serde(default)]
    pub subject: ArtLayer,
    /// Optional 40-column art; absent means resample the master.
    #[serde(default)]
    pub broadcast: Option<BroadcastEdition>,
}

impl CompatibilityFixture {
    /// Load and validate a fixture; the page geometry must match the export.
    pub fn load(path: &Path) -> anyhow::Result<Self> {
        let text = std::fs::read_to_string(path)?;
        let fixture: CompatibilityFixture = serde_json::from_str(&text)?;
        anyhow::ensure!(
            fixture.columns == COLUMNS && fixture.rows == ROWS,
            "{} is not an 80 × 24 page",
            path.display()
        );
        anyhow::ensure!(
            fixture.mosaic.columns == MOSAIC_COLUMNS && fixture.mosaic.rows == MOSAIC_ROWS,
            "{} does not use 2 × 3 mosaics",
            path.display()
        );
        Ok(fixture)
    }

    /// Build the page: the header reflows the masthead, the art replays primitives.
    pub fn page(&self) -> Page {
        Page {
            version: 1,
            task: self.task.clone(),
            runner: self.runner.clone(),
            page: self.page,
            columns: COLUMNS,
            rows: ROWS,
            mosaic: Mosaic {
                columns: MOSAIC_COLUMNS,
                rows: MOSAIC_ROWS,
            },
            layers: vec![
                layer_from_grid("header", &header_grid(&self.masthead, &self.masthead_colours), COLUMNS),
                layer_from_grid("scene", &art_grid(&self.scene), COLUMNS),
                layer_from_grid("subject", &art_grid(&self.subject), COLUMNS),
            ],
        }
    }

    /// The 40 × 24 decoder-compatible edition.
    ///
    /// The masthead reflows into the decoder slots and the art is resampled to
    /// half width, because a 40-column page cannot carry the 80-column master's
    /// dot grid. Column 1 stays free for a control code on every row, so art that
    /// needs the left edge has to be authored again at 40 columns.
    pub fn broadcast_page(&self) -> Page {
        Page {
            version: 1,
            task: self.task.clone(),
            runner: self.runner.clone(),
            page: self.page,
            columns: BROADCAST_COLUMNS,
            rows: ROWS,
            mosaic: Mosaic {
                columns: MOSAIC_COLUMNS,
                rows: MOSAIC_ROWS,
            },
            layers: vec![
                layer_from_grid("header", &self.broadcast_header_grid(), BROADCAST_COLUMNS),
                layer_from_grid("scene", &self.broadcast_grid(BroadcastLayer::Scene), BROADCAST_COLUMNS),
                layer_from_grid(
                    "subject",
                    &self.broadcast_grid(BroadcastLayer::Subject),
                    BROADCAST_COLUMNS,
                ),
            ],
        }
    }

    /// Authored 40-column art when the fixture has it, otherwise a resample.
    fn broadcast_grid(&self, which: BroadcastLayer) -> Grid {
        let authored = self
            .broadcast
            .as_ref()
            .and_then(|edition| match which {
                BroadcastLayer::Scene => edition.scene.as_ref(),
                BroadcastLayer::Subject => edition.subject.as_ref(),
            });
        match authored {
            Some(layer) => layer.render_width(BROADCAST_COLUMNS),
            None => {
                let source = match which {
                    BroadcastLayer::Scene => self.scene.render(),
                    BroadcastLayer::Subject => self.subject.render(),
                };
                resample_half(&source)
            }
        }
    }

    fn broadcast_header_grid(&self) -> Grid {
        let mut grid = blank_grid_width(BROADCAST_COLUMNS);
        let row: Vec<char> = self.masthead.reflow_broadcast().chars().collect();
        let slots: [(usize, usize, u8); 3] = [
            (SLOT_BROADCAST_PAGE, SLOT_BROADCAST_SERVICE, self.masthead_colours.page),
            (SLOT_BROADCAST_SERVICE, SLOT_BROADCAST_TITLE, self.masthead_colours.service),
            (SLOT_BROADCAST_TITLE, SLOT_BROADCAST_CLOCK, self.masthead_colours.title),
        ];
        let mut place = |start: usize, end: usize, colour: u8| {
            for column in (start - 1)..(end - 1) {
                let character = row.get(column).copied().unwrap_or(' ');
                if character == ' ' {
                    continue;
                }
                grid[0][column] = Cell {
                    character: character.to_string(),
                    fg: colour,
                    bg: DEFAULT_BG,
                    mosaic: false,
                };
            }
        };
        for (start, end, colour) in slots {
            place(start, end, colour);
        }
        place(SLOT_BROADCAST_CLOCK, BROADCAST_COLUMNS + 1, self.masthead_colours.clock);
        grid
    }

    /// The row-1 grid the approvals matrix draws today.
    pub fn reference_header_grid(&self) -> Grid {
        let mut grid = blank_grid();
        for text in &self.reference_header {
            write_text(&mut grid, text.x, text.y, &text.value, text.fg, DEFAULT_BG);
        }
        grid
    }
}

fn art_grid(layer: &ArtLayer) -> Grid {
    layer.render()
}

/// The first row of a grid as an 80-column string.
pub fn row_text(grid: &Grid, row: usize) -> String {
    grid.get(row)
        .map(|cells| cells.iter().map(|cell| cell.character.chars().next().unwrap_or(' ')).collect())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    const PAGES: [u16; 6] = [300, 301, 302, 303, 304, 305];

    fn fixture(name: &str) -> CompatibilityFixture {
        let path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("fixtures/teletext")
            .join(name);
        CompatibilityFixture::load(&path).expect("fixture loads")
    }

    fn after_hours(title: &str, status: &str) -> Masthead {
        Masthead {
            selector: "P301".to_string(),
            service: "AFTER HOURS".to_string(),
            page: "301".to_string(),
            title: title.to_string(),
            status: status.to_string(),
            clock: "SAT 00:13/08".to_string(),
        }
    }

    #[test]
    fn pattern_characters_round_trip() {
        for pattern in 1u8..64 {
            let character = pattern_to_char(pattern);
            let round_trip = char_to_pattern(&character.to_string());
            // 61 and 62 have no codepoint and snap to the full block.
            let expected = if pattern == 61 || pattern == 62 { 63 } else { pattern };
            assert_eq!(round_trip, expected, "pattern {pattern} via {character:?}");
        }
        assert_eq!(pattern_to_char(0), ' ');
        assert_eq!(char_to_pattern(" "), 0);
        assert_eq!(char_to_pattern("\u{1fb00}"), 1);
        assert_eq!(char_to_pattern("\u{258c}"), 21);
    }

    #[test]
    fn masthead_uses_the_after_hours_slots() {
        let row: Vec<char> = after_hours("FREE FLIGHT", "FUEL 03").reflow().chars().collect();
        assert_eq!(row.len(), COLUMNS);
        assert_eq!(row[0..4].iter().collect::<String>(), "P301");
        assert_eq!(row[5..16].iter().collect::<String>(), "AFTER HOURS");
        assert_eq!(row[21..24].iter().collect::<String>(), "301");
        assert_eq!(row[26..37].iter().collect::<String>(), "FREE FLIGHT");
        assert_eq!(row[50..57].iter().collect::<String>(), "FUEL 03");
        // The clock is right-aligned through column 80.
        assert_eq!(row[68..80].iter().collect::<String>(), "SAT 00:13/08");
        assert_eq!(row[64..68].iter().collect::<String>(), "    ");
    }

    #[test]
    fn masthead_reflows_into_forty_columns() {
        let row: Vec<char> = after_hours("FREE FLIGHT", "FUEL 03").reflow_broadcast().chars().collect();
        assert_eq!(row.len(), BROADCAST_COLUMNS);
        // Column 1 is held back for a control code.
        assert_eq!(row[CONTROL_COLUMN - 1], ' ');
        assert_eq!(row[1..4].iter().collect::<String>(), "301");
        assert_eq!(row[5..16].iter().collect::<String>(), "AFTER HOURS");
        assert_eq!(row[16], ' ');
        assert_eq!(row[17], 'F');
        // The day prefix is dropped and the clock is right-aligned through 40.
        assert_eq!(row[32..40].iter().collect::<String>(), "00:13/08");
    }

    #[test]
    fn broadcast_edition_fits_a_decoder() {
        for page in PAGES {
            let file = format!("p{page}.json");
            let loaded = fixture(&file);
            let edition = loaded.broadcast_page();
            assert_eq!((edition.columns, edition.rows), (BROADCAST_COLUMNS, ROWS));
            assert_eq!(
                (edition.mosaic.columns, edition.mosaic.rows),
                (MOSAIC_COLUMNS, MOSAIC_ROWS)
            );

            let grid = edition.compose();
            for (y, row) in grid.iter().enumerate() {
                let control = &row[CONTROL_COLUMN - 1];
                assert_eq!(control.character, " ", "{file} row {y} control column");
                assert!(!control.mosaic, "{file} row {y} control column art");
            }

            let header = row_text(&grid, 0);
            assert_eq!(header.chars().count(), BROADCAST_COLUMNS, "{file} row 1 width");
            assert!(
                header.contains(&loaded.masthead.page),
                "{file} row 1 lost the page number: {header:?}"
            );
            assert!(
                edition.layers[1].cells.len() > 10,
                "{file} lost its scene art at 40 columns"
            );
        }
    }

    #[test]
    fn authored_decoder_art_declares_a_scene_and_a_reason() {
        // Authored art is a composition decision, so it must be complete (a scene to
        // draw) and explained (a note saying what the 40-column fit cost).
        for page in PAGES {
            let file = format!("p{page}.json");
            let loaded = fixture(&file);
            let Some(edition) = loaded.broadcast.as_ref() else {
                continue;
            };
            assert!(edition.scene.is_some(), "{file} has no decoder scene");
            assert!(
                edition.note.is_some(),
                "{file} does not say why it was re-composed"
            );
        }
    }

    #[test]
    fn the_wide_pages_are_composed_rather_than_resampled() {
        // Resampling halves horizontal detail, which only passes where art sits inside
        // the width. Every After Hours page spans it, so every page commits to its own
        // 40-column art; resampling remains the fallback for a page that has none.
        for page in PAGES {
            let file = format!("p{page}.json");
            let loaded = fixture(&file);
            assert!(
                loaded.broadcast.is_some(),
                "{file} lost its authored decoder art"
            );
        }
    }

    #[test]
    fn reflow_is_bounded_by_the_next_slot() {
        let mut masthead = after_hours("FREE FLIGHT", "FUEL 03");
        masthead.service = "A VERY LONG SERVICE NAME".to_string();
        let row: Vec<char> = masthead.reflow().chars().collect();
        // 16 service columns, then the page number is untouched.
        assert_eq!(row[5], 'A');
        assert_eq!(row[20], 'V');
        assert_eq!(row[21..24].iter().collect::<String>(), "301");
        assert_eq!(row[26], 'F');
    }

    #[test]
    fn six_dots_pack_into_one_cell() {
        let mut grid = blank_grid();
        for y in 0..MOSAIC_ROWS as i32 {
            for x in 0..MOSAIC_COLUMNS as i32 {
                assert!(paint_mosaic_dot(&mut grid, x, y, 3, None, false));
            }
        }
        assert!(grid[0][0].mosaic);
        assert_eq!(grid[0][0].pattern(), 63);
        assert_eq!(grid[0][0].character, "\u{2588}");
        assert_eq!(grid[0][0].fg, 3);

        assert!(paint_mosaic_dot(&mut grid, 1, 2, 3, None, true));
        assert_eq!(grid[0][0].pattern(), 63 & !32);

        assert!(!paint_mosaic_dot(&mut grid, COLUMNS as i32 * 2, 0, 3, None, false));
    }

    #[test]
    fn line_walks_dot_space() {
        let mut grid = blank_grid();
        draw_mosaic_line(&mut grid, (0, 0), (5, 5), 2, None, false);
        // Dot (0,0) is the top-left bit; dot (5,5) is the bottom-right bit of
        // the cell at column 2, row 1.
        assert_eq!(grid[0][0].pattern() & 1, 1);
        assert_eq!(grid[1][2].pattern() & 32, 32);
        assert_eq!(grid[1][2].fg, 2);
    }

    #[test]
    fn rectangles_fill_and_outline() {
        let mut outline = blank_grid();
        draw_mosaic_rectangle(&mut outline, (0, 0), (7, 8), 2, None, false, false);
        assert!(dot_is_set(&outline, 0, 0));
        assert!(dot_is_set(&outline, 7, 8));
        assert!(!dot_is_set(&outline, 4, 4));

        let mut filled = blank_grid();
        draw_mosaic_rectangle(&mut filled, (0, 0), (7, 8), 2, None, true, false);
        assert!(dot_is_set(&filled, 4, 4));
    }

    #[test]
    fn fill_region_respects_an_outline() {
        let mut grid = blank_grid();
        draw_mosaic_rectangle(&mut grid, (0, 0), (7, 8), 2, None, false, false);
        fill_mosaic_region(&mut grid, (4, 4), 3, None, false);
        // Inside is filled, and the outline still bounds it.
        assert!(dot_is_set(&grid, 4, 4));
        assert_eq!(grid[1][1].fg, 3);
        assert!(!dot_is_set(&grid, 40, 40));
    }

    #[test]
    fn stamp_paints_only_hash_dots() {
        let mut grid = blank_grid();
        stamp_mosaic(&mut grid, (2, 3), &["#.", ".#"], 5, None, false);
        assert!(dot_is_set(&grid, 2, 3));
        assert!(!dot_is_set(&grid, 3, 3));
        assert!(dot_is_set(&grid, 3, 4));
        assert_eq!(grid[1][1].fg, 5);

        // A knockout stamp clears the same dots again.
        stamp_mosaic(&mut grid, (2, 3), &["#.", ".#"], 5, None, true);
        assert!(!dot_is_set(&grid, 2, 3));
        assert!(!dot_is_set(&grid, 3, 4));
    }

    #[test]
    fn text_leaves_spaces_alone() {
        let mut grid = blank_grid();
        write_text(&mut grid, 0, 0, "A B", 3, 0);
        assert_eq!(grid[0][0].character, "A");
        assert_eq!(grid[0][1].character, " ");
        assert!(!grid[0][1].mosaic);
        assert_eq!(grid[0][2].character, "B");
        assert_eq!(grid[0][2].fg, 3);
    }

    #[test]
    fn every_page_keeps_the_export_shape() {
        for page in PAGES {
            let file = format!("p{page}.json");
            let loaded = fixture(&file);
            assert_eq!(loaded.page, page);
            let artifact = loaded.page();
            assert_eq!(artifact.version, 1);
            assert_eq!((artifact.columns, artifact.rows), (COLUMNS, ROWS));
            assert_eq!(
                (artifact.mosaic.columns, artifact.mosaic.rows),
                (MOSAIC_COLUMNS, MOSAIC_ROWS)
            );
            let ids: Vec<&str> = artifact.layers.iter().map(|layer| layer.id.as_str()).collect();
            assert_eq!(ids, LAYERS, "{file} layer ids");
            assert!(!artifact.layers[0].cells.is_empty(), "{file} has no header");
            assert!(!artifact.layers[1].cells.is_empty(), "{file} has no scene art");
            assert!(!artifact.layers[2].cells.is_empty(), "{file} has no subject art");
            assert!(artifact.to_json().expect("serialises").contains("\"columns\": 80"));
        }
    }

    #[test]
    fn engine_header_matches_the_matrix() {
        for page in PAGES {
            let file = format!("p{page}.json");
            let loaded = fixture(&file);
            let engine = loaded.page().compose();
            let reference = loaded.reference_header_grid();
            assert_eq!(row_text(&engine, 0), row_text(&reference, 0), "{file} row 1");
            for column in 0..COLUMNS {
                assert_eq!(
                    engine[0][column].fg, reference[0][column].fg,
                    "{file} colour at column {column}"
                );
            }
        }
    }

    #[test]
    fn compose_stacks_layers_in_order() {
        let mut page = Page::new(301);
        page.layers[0].cells.push(PositionedCell {
            x: 1,
            y: 1,
            cell: Cell {
                character: "A".to_string(),
                fg: 7,
                bg: 0,
                mosaic: false,
            },
        });
        page.layers[2].cells.push(PositionedCell {
            x: 1,
            y: 1,
            cell: Cell {
                character: "B".to_string(),
                fg: 7,
                bg: 0,
                mosaic: false,
            },
        });
        let grid = page.compose();
        assert_eq!(grid[1][1].character, "B");
        assert_eq!(grid[0][0].character, " ");
        assert!(!grid[0][0].mosaic);
    }
}
