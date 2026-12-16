// Provider configuration defaults for uCode+.

use serde::Deserialize;

#[derive(Debug, Deserialize)]
pub struct ProviderConfig {
    pub ollama_endpoint: String,
    pub ollama_default_model: String,
}

impl ProviderConfig {
    /// Load configuration from environment variables, falling back to defaults.
    pub fn from_env() -> Self {
        let endpoint = std::env::var("OLLAMA_ENDPOINT")
            .unwrap_or_else(|_| "http://localhost:11434".to_string());
        let model =
            std::env::var("OLLAMA_DEFAULT_MODEL").unwrap_or_else(|_| "llama3.1".to_string());
        Self {
            ollama_endpoint: endpoint,
            ollama_default_model: model,
        }
    }
}
