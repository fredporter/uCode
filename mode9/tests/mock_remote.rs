// tests/mock_remote.rs
use uvcore::provider::openrouter::{MockRemoteProvider, RemoteProvider};
use uvcore::svg::SvgGenerationParams;

#[test]
fn test_generate_svg_via_mock_remote() {
    let mock = MockRemoteProvider::default();
    let params = SvgGenerationParams {
        prompt: "a red circle".into(),
        style: "monochrome".into(),
        width: 128,
        height: 128,
        extra: "".into(),
    };
    let result = mock
        .generate_svg(&params, &mock.default_model)
        .expect("mock should succeed");
    assert!(result.svg.contains("<svg"));
    assert!(result.svg.contains("<circle"));
    assert!(result.element_count > 0);
}
