//! UVcore — Universal Vector Core
//!
//! SVG→everything conversion engine for uCode+.
//!
//! ## Output Formats
//!
//! - **Cell/CELX** — Grid-based sprite format for uCode display
//! - **ASCII/Teletext** — Character-based rendering for uCode terminals
//! - **Semantic Description** — AI-readable vector descriptions
//! - **Raster** — PNG/BMP output via tiny-skia
//! - **Spatial** — Spatial vector algebra and scene models beyond 2D grid/layers
//!
//! ## Status
//!
//! Pre-release. API is unstable and subject to change.

pub mod animate;
pub mod bob;
pub mod char_map;
pub mod config;
pub mod formats;
pub mod generate;
pub mod palettes;
pub mod parser;
pub mod provider;
pub mod render;
pub mod svg;
pub mod teletext;
pub mod trace;

/// The current UVcore version
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
