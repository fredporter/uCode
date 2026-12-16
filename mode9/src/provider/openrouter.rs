// Minimal OpenRouter provider stub for tests and offline environments

use crate::svg::{SvgGenerationParams, SvgGenerationResult};
use anyhow::Result;

/// Placeholder pricing info struct.
#[derive(Debug, Clone)]
pub struct PricingInfo {
    pub model: String,
    pub price_per_token_usd: f64,
}

/// Trait abstracting a remote SVG generation provider.
pub trait RemoteProvider {
    fn generate_svg(
        &self,
        params: &SvgGenerationParams,
        model: &str,
    ) -> Result<SvgGenerationResult>;
    fn get_pricing(&self, model: &str) -> Result<PricingInfo>;
    fn confirm_and_charge(&self, cost_usd: f64) -> Result<()>;
}

/// Mock implementation used in tests and offline environments.
#[derive(Debug, Clone)]
pub struct MockRemoteProvider {
    pub default_model: String,
}

impl Default for MockRemoteProvider {
    fn default() -> Self {
        Self {
            default_model: "mock-model-v1".to_string(),
        }
    }
}

impl RemoteProvider for MockRemoteProvider {
    fn generate_svg(
        &self,
        params: &SvgGenerationParams,
        _model: &str,
    ) -> Result<SvgGenerationResult> {
        let svg = format!(
            "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {} {}\"><circle cx=\"{}\" cy=\"{}\" r=\"{}\" fill=\"red\" /></svg>",
            params.width,
            params.height,
            params.width / 2,
            params.height / 2,
            params.width / 4
        );
        Ok(SvgGenerationResult {
            svg,
            style: params.style.clone(),
            width: params.width,
            height: params.height,
            element_count: 1,
            description: format!("{} — {} style (mock)", params.prompt, params.style),
        })
    }

    fn get_pricing(&self, model: &str) -> Result<PricingInfo> {
        Ok(PricingInfo {
            model: model.to_string(),
            price_per_token_usd: 0.0,
        })
    }

    fn confirm_and_charge(&self, _cost_usd: f64) -> Result<()> {
        Ok(())
    }
}
