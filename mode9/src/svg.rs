//! Minimal SVG types for uCode+

use serde::{Deserialize, Serialize};

/// Parameters for SVG generation.
#[derive(Debug, Deserialize, Serialize)]
pub struct SvgGenerationParams {
    pub width: u32,
    pub height: u32,
    pub prompt: String,
    pub extra: String,
    pub style: String,
}

/// Result returned from SVG generation.
#[derive(Debug, Deserialize, Serialize)]
pub struct SvgGenerationResult {
    pub svg: String,
    pub style: String,
    pub width: u32,
    pub height: u32,
    pub element_count: usize,
    pub description: String,
}

/// Simple style enum used by the generator.
#[derive(Debug, Clone, Copy)]
pub enum SvgStyle {
    Simple,
    Fancy,
}

impl SvgStyle {
    pub fn from_str(s: &str) -> Self {
        match s.to_lowercase().as_str() {
            "fancy" => Self::Fancy,
            _ => Self::Simple,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Simple => "simple",
            Self::Fancy => "fancy",
        }
    }

    pub fn system_prompt(&self) -> String {
        // Placeholder – in real code this would be a detailed prompt.
        format!("You are generating an SVG in {} style.", self.as_str())
    }
}
