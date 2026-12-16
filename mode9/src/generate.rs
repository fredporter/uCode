//! Core SVG generation logic for uCode+.

use crate::config::ProviderConfig;
use crate::provider::ollama::{DefaultOllamaProvider, OllamaProvider};
use crate::svg::{SvgGenerationParams, SvgGenerationResult, SvgStyle};
use anyhow::{anyhow, Context, Result};

/// Helper to strip optional markdown fences from SVG output.
pub fn clean_svg_output(s: &str) -> String {
    let mut cleaned = s.trim().to_string();
    if cleaned.starts_with("```") {
        if let Some(pos) = cleaned.find('\n') {
            cleaned = cleaned[pos + 1..].to_string();
        }
    }
    if cleaned.ends_with("```") {
        if let Some(pos) = cleaned.rfind("```") {
            cleaned.truncate(pos);
        }
    }
    cleaned.trim().to_string()
}

/// Placeholder for style‑specific post‑processing.
pub fn apply_style_post_process(svg: &str, _style: SvgStyle, _width: u32, _height: u32) -> String {
    svg.to_string()
}

/// Public entry point used by the rest of the crate.
/// It delegates to an `OllamaProvider` implementation.
pub async fn generate_svg(params: &SvgGenerationParams) -> Result<SvgGenerationResult> {
    let cfg = ProviderConfig::from_env();
    let mut provider = DefaultOllamaProvider::default();
    provider.set_endpoint(&cfg.ollama_endpoint);
    provider.set_default_model(&cfg.ollama_default_model);
    provider
        .generate_svg(params, &cfg.ollama_default_model)
        .await
}

/// Internal helper that contains the original implementation logic.
pub(crate) async fn generate_svg_internal(
    params: &SvgGenerationParams,
    ollama_url: &str,
    model: &str,
) -> Result<SvgGenerationResult> {
    let style = SvgStyle::from_str(&params.style);
    let system_prompt = style.system_prompt();

    let mut user_prompt = format!(
        "Generate an SVG image of size {}x{}.\n\nSubject: {}\n\n",
        params.width, params.height, params.prompt
    );
    if !params.extra.is_empty() {
        user_prompt.push_str(&format!("Additional instructions: {}\n\n", params.extra));
    }
    user_prompt.push_str(&format!(
        "IMPORTANT: Output ONLY the raw SVG code starting with <svg and ending with </svg>.\nNo markdown code fences, no explanation, no other text.\nUse viewBox=\"0 0 {} {}\".\nMake sure the SVG is valid and renders correctly.",
        params.width, params.height
    ));

    let client = reqwest::Client::new();
    let response = client
        .post(format!("{}/api/generate", ollama_url))
        .json(&serde_json::json!({
            "model": model,
            "system": system_prompt,
            "prompt": user_prompt,
            "stream": false,
            "options": {
                "temperature": 0.7,
                "top_p": 0.9,
            }
        }))
        .send()
        .await
        .context("Failed to connect to Ollama API")?;

    if !response.status().is_success() {
        return Err(anyhow!("Ollama API returned status: {}", response.status()));
    }

    let body: serde_json::Value = response
        .json()
        .await
        .context("Failed to parse Ollama response")?;
    let raw_svg = body["response"]
        .as_str()
        .ok_or_else(|| anyhow!("No response text in Ollama output"))?;

    let cleaned_svg = clean_svg_output(raw_svg);

    if !cleaned_svg.trim_start().starts_with("<svg") {
        return Err(anyhow!(
            "LLM did not generate valid SVG. Response started with: {}",
            &cleaned_svg.chars().take(100).collect::<String>()
        ));
    }

    let final_svg = apply_style_post_process(&cleaned_svg, style, params.width, params.height);

    let element_count = final_svg.matches("<rect>").count()
        + final_svg.matches("<circle>").count()
        + final_svg.matches("<ellipse>").count()
        + final_svg.matches("<line>").count()
        + final_svg.matches("<polygon>").count()
        + final_svg.matches("<polyline>").count()
        + final_svg.matches("<path>").count()
        + final_svg.matches("<text>").count();

    Ok(SvgGenerationResult {
        svg: final_svg,
        style: style.as_str().to_string(),
        width: params.width,
        height: params.height,
        element_count,
        description: format!("{} — {} style", params.prompt, style.as_str()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_clean_svg_output() {
        let raw = "```svg\n<svg><rect/></svg>\n```";
        let cleaned = clean_svg_output(raw);
        assert!(cleaned.starts_with("<svg"));
        assert!(cleaned.ends_with("</svg>"));
    }

    #[test]
    fn test_apply_style_post_process() {
        let svg = "<svg><circle/></svg>";
        let res = apply_style_post_process(svg, SvgStyle::Simple, 100, 100);
        assert_eq!(res, svg);
    }
}
