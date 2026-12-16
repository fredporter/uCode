//! Ollama provider abstraction for uCode+
//!
//! This module defines a trait that abstracts away the concrete HTTP call to an
//! Ollama server.

use crate::svg::{SvgGenerationParams, SvgGenerationResult};
use anyhow::Result;

/// Trait representing the capabilities required from an Ollama backend.
pub trait OllamaProvider {
    /// Generate an SVG image using the Ollama model.
    fn generate_svg(
        &self,
        params: &SvgGenerationParams,
        model: &str,
    ) -> impl std::future::Future<Output = Result<SvgGenerationResult>> + Send;

    /// Set the base URL of the Ollama server (e.g. "http://localhost:11434").
    fn set_endpoint(&mut self, url: &str);

    /// Set the default model to be used when none is supplied.
    fn set_default_model(&mut self, model: &str);
}

/// Default implementation that talks to a live Ollama server using `reqwest`.
#[derive(Debug, Clone)]
pub struct DefaultOllamaProvider {
    pub endpoint: String,
    pub default_model: String,
}

impl Default for DefaultOllamaProvider {
    fn default() -> Self {
        Self {
            endpoint: "http://localhost:11434".to_string(),
            default_model: "llama3.1".to_string(),
        }
    }
}

impl OllamaProvider for DefaultOllamaProvider {
    async fn generate_svg(
        &self,
        params: &SvgGenerationParams,
        model: &str,
    ) -> Result<SvgGenerationResult> {
        crate::generate::generate_svg_internal(params, &self.endpoint, model).await
    }

    fn set_endpoint(&mut self, url: &str) {
        self.endpoint = url.to_string();
    }

    fn set_default_model(&mut self, model: &str) {
        self.default_model = model.to_string();
    }
}
