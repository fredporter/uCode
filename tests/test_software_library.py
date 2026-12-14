import hashlib
import json

import ucode_runtime.software_library as software_library
from ucode_runtime.software_library import (
    catalogue_titles,
    launch_plan,
    load_catalogue,
    probe_capsule,
    title_detail,
    verify_capsule,
)


MEDIA_POLICIES = {"catalogue-owned", "user-supplied", "research-only"}
CLOSEOUT_RECORD = "docs/LIBRARY_CLOSEOUT_2026-12.md"


def _closeout_gaps(titles: list[dict]) -> list[str]:
    """Every record must answer the Library closeout review before it is handed off.

    The six reviewed facts map onto fields the catalogue already carried (runtime,
    mediaPolicy, evidence) plus the three this guard requires: the exact edition,
    what the edition cannot yet do, and who owns it next.
    """
    gaps: list[str] = []
    for title in titles:
        title_id = title.get("id", "<no id>")
        edition = title.get("edition")
        if not isinstance(edition, str) or not edition.strip():
            gaps.append(f"{title_id}: no exact edition")
        owner = title.get("nextOwner")
        if not isinstance(owner, str) or not owner.strip():
            gaps.append(f"{title_id}: no next owner")
        missing = title.get("missingCapabilities")
        if missing is not None and not isinstance(missing, list):
            gaps.append(f"{title_id}: missingCapabilities must be a list")
            missing = []
        missing = missing or []
        if not all(isinstance(item, str) and item.strip() for item in missing):
            gaps.append(f"{title_id}: missing capabilities must be statements")
        elif len(set(missing)) != len(missing):
            gaps.append(f"{title_id}: duplicate capability statements")
        if not str(title.get("runtime", "")).strip():
            gaps.append(f"{title_id}: no launch adapter")
        if title.get("mediaPolicy") not in MEDIA_POLICIES:
            gaps.append(f"{title_id}: media source is not declared")
        if title.get("launchable") and missing:
            gaps.append(f"{title_id}: a launchable title still records missing capabilities")
        if not title.get("launchable") and not missing:
            gaps.append(f"{title_id}: a blocked title must name what is missing")
        if not title.get("evidence") and not any(
            "compatibility evidence" in item.lower() for item in missing
        ):
            gaps.append(f"{title_id}: compatibility evidence is neither recorded nor listed")
    return gaps


def test_every_title_answers_the_closeout_review() -> None:
    titles = catalogue_titles()
    assert _closeout_gaps(titles) == []

    record = (software_library.REPO_ROOT / CLOSEOUT_RECORD).read_text(encoding="utf-8")
    for title in titles:
        assert title["id"] in record, f"{title['id']} is missing from {CLOSEOUT_RECORD}"


def test_closeout_guard_rejects_a_record_without_a_next_owner(tmp_path, monkeypatch) -> None:
    payload = json.loads(software_library.CATALOGUE_PATH.read_text(encoding="utf-8"))
    del payload["titles"][0]["nextOwner"]
    library = tmp_path / "library"
    library.mkdir()
    (library / "catalogue.json").write_text(json.dumps(payload), encoding="utf-8")
    monkeypatch.setattr(software_library, "CATALOGUE_PATH", library / "catalogue.json")

    gaps = _closeout_gaps(catalogue_titles())
    assert any("no next owner" in gap for gap in gaps)


def test_catalogue_is_versioned_and_honest() -> None:
    catalogue = load_catalogue()
    assert catalogue["format"] == "ucode-library/1"
    titles = catalogue_titles()
    ids = {title["id"] for title in titles}
    assert ids >= {"eamon", "repton", "elite", "nethack-basic-prototype", "nethack-upstream"}
    assert len(ids) == len(titles), "catalogue ids must be unique"
    assert next(title for title in titles if title["id"] == "elite")["launchable"] is False
    # The BASIC prototype and the upstream edition are separate identities.
    prototype = next(title for title in titles if title["id"] == "nethack-basic-prototype")
    upstream = next(title for title in titles if title["id"] == "nethack-upstream")
    assert prototype["runtime"] == "bbc-console"
    assert prototype["treatment"] == "adapted"
    assert upstream["runtime"] == "container"
    assert upstream["status"] == "research"
    assert upstream["launchable"] is False


def test_list_probe_and_launch_plan_agree_for_every_title() -> None:
    for title in catalogue_titles():
        plan = launch_plan(title["id"])
        assert title["launchable"] == plan["launchable"], title["id"]
        assert probe_capsule(title["id"])["launchable"] == title["launchable"], title["id"]
        if not title["launchable"]:
            assert title["launchBlockedReason"] == plan["reason"], title["id"]


def test_configured_adaptation_requires_compatibility_evidence(tmp_path, monkeypatch) -> None:
    library = tmp_path / "library"
    programs = tmp_path / "programs"
    library.mkdir()
    programs.mkdir()
    (programs / "ok.bbc").write_text("PRINT 1\n", encoding="utf-8")
    (library / "catalogue.json").write_text(
        json.dumps(
            {
                "format": "ucode-library/1",
                "titles": [
                    {
                        "id": "bare",
                        "status": "verified",
                        "runtime": "bbc-console",
                        "entry": "programs/ok.bbc",
                        "mediaPolicy": "catalogue-owned",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(software_library, "REPO_ROOT", tmp_path)
    monkeypatch.setattr(software_library, "CATALOGUE_PATH", library / "catalogue.json")

    plan = launch_plan("bare")
    assert plan == {
        "id": "bare",
        "launchable": False,
        "reason": "Compatibility evidence is not recorded",
    }


def test_research_capsule_refuses_to_pretend_it_is_playable() -> None:
    plan = launch_plan("elite")
    assert plan == {
        "id": "elite",
        "launchable": False,
        "reason": "User-supplied media required",
    }


def test_verified_fixture_has_matching_compatibility_evidence() -> None:
    probe = probe_capsule("basic-lab")
    assert probe == {
        "id": "basic-lab",
        "state": "available",
        "runtime": "bbc-console",
        "entry": True,
        "evidence": True,
        "launchable": True,
    }
    verification = verify_capsule("basic-lab")
    assert verification["verified"] is True
    assert verification["evidenceRecord"]["smoke"]["assertions"][-1] == "CAPSULE_SMOKE_OK"


def test_tampered_capsule_refuses_a_launch_plan(tmp_path, monkeypatch) -> None:
    library = tmp_path / "library"
    programs = tmp_path / "programs"
    library.mkdir()
    programs.mkdir()
    (programs / "tampered.bbc").write_text("PRINT 42\n", encoding="utf-8")
    (library / "evidence.json").write_text(
        json.dumps({"entrySha256": "not-the-entry-hash"}),
        encoding="utf-8",
    )
    (library / "catalogue.json").write_text(
        json.dumps(
            {
                "format": "ucode-library/1",
                "titles": [
                    {
                        "id": "tampered",
                        "status": "verified",
                        "runtime": "bbc-console",
                        "entry": "programs/tampered.bbc",
                        "evidence": "library/evidence.json",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(software_library, "REPO_ROOT", tmp_path)
    monkeypatch.setattr(software_library, "CATALOGUE_PATH", library / "catalogue.json")

    verification = verify_capsule("tampered")
    assert verification["verified"] is False
    assert launch_plan("tampered") == {
        "id": "tampered",
        "launchable": False,
        "reason": "Entry checksum does not match compatibility evidence",
    }


def test_title_detail_exposes_bounded_source_learning_and_evidence() -> None:
    detail = title_detail("basic-lab")
    assert detail["format"] == "ucode-library-title/1"
    assert detail["source"]["available"] is True
    assert "CAPSULE_SMOKE_OK" in detail["source"]["text"]
    assert detail["evidence"]["entrySha256"]
    assert detail["media"]["state"] == "ready"

    eamon = title_detail("eamon")
    assert eamon["learning"][0]["path"].endswith("eamon_research.md")


def test_user_supplied_media_detail_never_exposes_a_host_path() -> None:
    elite = title_detail("elite")
    assert elite["source"] is None
    assert elite["media"]["state"] == "edition-required"
    assert elite["media"]["acceptedExtensions"] == [".ssd", ".dsd"]


def _launchable_catalogue(tmp_path, monkeypatch, lens_connector_yaml: str | None) -> None:
    """Install a verified, evidence-backed title whose only gate is its LENS connector."""
    library = tmp_path / "library"
    programs = tmp_path / "programs"
    library.mkdir()
    programs.mkdir()

    entry = programs / "ok.bbc"
    entry.write_text("PRINT 1\n", encoding="utf-8")
    entry_hash = hashlib.sha256(entry.read_bytes()).hexdigest()
    (library / "evidence.json").write_text(json.dumps({"entrySha256": entry_hash}), encoding="utf-8")

    lens_dir = programs / "demo" / "lens"
    lens_dir.mkdir(parents=True)
    if lens_connector_yaml is not None:
        (lens_dir / "demo.lens.yaml").write_text(lens_connector_yaml, encoding="utf-8")

    (library / "catalogue.json").write_text(
        json.dumps(
            {
                "format": "ucode-library/1",
                "titles": [
                    {
                        "id": "demo",
                        "status": "verified",
                        "runtime": "bbc-console",
                        "entry": "programs/ok.bbc",
                        "evidence": "library/evidence.json",
                        "lens": {
                            "coverage": "state-observed",
                            "connector": "programs/demo/lens/demo.lens.yaml",
                        },
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(software_library, "REPO_ROOT", tmp_path)
    monkeypatch.setattr(software_library, "CATALOGUE_PATH", library / "catalogue.json")


def test_invalid_referenced_connector_blocks_launch(tmp_path, monkeypatch) -> None:
    _launchable_catalogue(
        tmp_path,
        monkeypatch,
        "format: ucode-lens/1\nid: demo\nname: Demo\nversion: '1.0'\ncoverage: not-a-level\nextractor: {}\n",
    )
    title = software_library.catalogue_title("demo")
    assert title["launchable"] is False
    assert title["launchBlockedReason"] == "LENS connector does not validate against ucode-lens/1"


def test_mismatched_connector_edition_blocks_launch(tmp_path, monkeypatch) -> None:
    _launchable_catalogue(
        tmp_path,
        monkeypatch,
        (
            "format: ucode-lens/1\n"
            "id: demo\n"
            "name: Demo\n"
            "version: '1.0'\n"
            "coverage: state-observed\n"
            "extractor:\n"
            "  module: demo_lens\n"
            "compatible_editions:\n"
            "  - edition: other-title\n"
            "    version: '1.0'\n"
        ),
    )
    title = software_library.catalogue_title("demo")
    assert title["launchable"] is False
    assert title["launchBlockedReason"] == "LENS connector does not match this edition"


def test_valid_connector_keeps_a_verified_title_launchable(tmp_path, monkeypatch) -> None:
    _launchable_catalogue(
        tmp_path,
        monkeypatch,
        (
            "format: ucode-lens/1\n"
            "id: demo\n"
            "name: Demo\n"
            "version: '1.0'\n"
            "coverage: state-observed\n"
            "extractor:\n"
            "  module: demo_lens\n"
            "compatible_editions:\n"
            "  - edition: demo\n"
            "    version: '1.0'\n"
        ),
    )
    title = software_library.catalogue_title("demo")
    assert title["launchable"] is True


def test_title_detail_exposes_skin_and_lens_status() -> None:
    detail = software_library.title_detail("basic-lab")
    assert detail["lens"]["coverage"] == "input-aware"
    assert detail["lens"]["originalAvailable"] is True
    assert detail["skins"]
    for skin in detail["skins"]:
        assert "id" in skin

    apple = software_library.title_detail("apple-panic")
    assert apple["lens"]["valid"] is True
    assert apple["lens"]["editionMatch"]["matched"] is True
    skinned = [s for s in apple["skins"] if s.get("path")]
    assert skinned and all(s["valid"] is True for s in skinned)


def test_media_import_verifies_extension_and_checksum() -> None:
    import hashlib as _hashlib

    data = b"fake elite image"
    wrong_ext = software_library.media_import_result("elite", "elite.zip", data)
    assert wrong_ext["extensionOk"] is False
    assert wrong_ext["ready"] is False

    result = software_library.media_import_result("elite", "elite.SSD", data)
    assert result["format"] == "ucode-library-media/1"
    assert result["extensionOk"] is True
    assert result["sha256"] == _hashlib.sha256(data).hexdigest()
    assert result["bytes"] == len(data)
    assert result["licenceNotice"]
    assert result["checksumState"] == "not-pinned"
    assert result["ready"] is False
    assert "No checksum is pinned" in result["reason"]
    assert "/" not in result["filename"] or result["filename"].count("/") == 0


def test_media_import_refuses_catalogue_owned_title() -> None:
    result = software_library.media_import_result("basic-lab", "x.ssd", b"data")
    assert result["ready"] is False
    assert "not user-supplied" in result["reason"]


def test_oversized_connector_permissions_block_launch(tmp_path, monkeypatch) -> None:
    """Sprint 10: a shape-valid LENS asking beyond the policy ceiling is refused.

    The connector validates (``ucode-lens/1``) and matches the edition, so the
    only thing standing between it and a launch is the permissions policy —
    exactly the enforcement ``validate_lens`` alone never provided. The title
    detail still reports the effective grant and the violation.
    """
    _launchable_catalogue(
        tmp_path,
        monkeypatch,
        (
            "format: ucode-lens/1\n"
            "id: demo\n"
            "name: Demo\n"
            "version: '1.0'\n"
            "coverage: state-observed\n"
            "extractor:\n"
            "  module: demo_lens\n"
            "compatible_editions:\n"
            "  - edition: demo\n"
            "    version: '1.0'\n"
            "permissions:\n"
            "  filesystem: read_only\n"
            "  network: false\n"
            "  max_memory_mb: 4096\n"
            "  timeout_sec: 30.0\n"
        ),
    )
    title = software_library.catalogue_title("demo")
    assert title["launchable"] is False
    assert title["launchBlockedReason"].startswith("LENS connector permissions exceed policy")
    assert "max_memory_mb 4096 exceeds the connector policy ceiling" in title["launchBlockedReason"]

    detail = software_library.title_detail("demo")
    assert detail["lens"]["valid"] is True
    assert detail["lens"]["permissions"]["max_memory_mb"] == 4096
    assert detail["lens"]["permissionsPolicy"]["withinPolicy"] is False
    assert [v["path"] for v in detail["lens"]["permissionsPolicy"]["violations"]] == [
        "/permissions/max_memory_mb"
    ]


def test_title_detail_reports_effective_connector_permissions() -> None:
    detail = software_library.title_detail("apple-panic")
    assert detail["lens"]["permissionsPolicy"]["withinPolicy"] is True
    assert detail["lens"]["permissions"]["filesystem"] == "read_only"
    assert detail["lens"]["permissions"]["network"] is False
    file_backed = [s for s in detail["skins"] if s.get("path")]
    assert file_backed
    for skin in file_backed:
        assert skin["permissionsPolicy"]["withinPolicy"] is True
        assert skin["permissions"]["max_memory_mb"] == 64
