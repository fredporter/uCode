"""BBC BASIC SDL (Linux) qualification: pins, target pick, honest blocking.

Hermetic: synthetic zips/datasets only. No Depot, no network, no engine
run. The live-Ended drill is scripts/qualify_bbcsdl_linux.py; this file
proves the guard rails (pin drift, wrong ELF, missing keywords, missing
observed target, and that verified is never claimed without execution).
"""
from __future__ import annotations
import hashlib, io, json, zipfile
from pathlib import Path
import pytest
from ucode_runtime.bbcsdl_qualification import EXPECTED_SHA256, assess, check_archive, elf_machine, linux_targets, sha256_bytes
REPO = Path(__file__).resolve().parents[1]
EVIDENCE = REPO / "runtimes/basic/bbcsdl/qualification.json"

def _elf(machine=62, ei_class=2):
    b = bytearray(20); b[0:4] = b"\x7fELF"; b[4] = ei_class; b[5] = 1
    b[18:20] = machine.to_bytes(2, "little"); return bytes(b) + b"\x00" * 8

def _zip_bytes(members):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, data in members.items(): z.writestr(name, data)
    return buf.getvalue()

def _full_members():
    members = {"bbcsdl": _elf(), "examples/keywords.bbc": b"tokenised", "examples/keywords.txt": "Keyword\tMeaning\nPRINT\toutput\n", "install64.txt": "sudo apt-get install libsdl2-2.0-0 libsdl2-ttf-2.0-0 libsdl2-net-2.0-0\n"}
    for i in range(952 - len(members)): members[f"examples/f{i}.bbc"] = b"x"
    return members

def _dataset(rung="unverified"):
    return {"records": [{"id": "dell-2020-pc", "model": "Dell PC (2020)", "class": "desktop", "provisioning": {"profile_fit": ["cinnamon-full"], "flash_eligible": False}, "verification": {"level": rung}}, {"id": "macbook-air", "model": "MacBook Air", "class": "laptop", "provisioning": {"profile_fit": []}, "verification": {"level": "verified"}}]}

def _manifest():
    return {"bbcbasic-sdl-linux": {"sha256": EXPECTED_SHA256, "size_bytes": 22632505, "relative_path": "artifacts/asset/bbclinux.zip"}}

def _archive(tmp_path, members=None):
    raw = _zip_bytes(members or _full_members())
    path = tmp_path / "bbclinux.zip"; path.write_bytes(raw)
    result = check_archive(path)
    # The synthetic zip cannot match the live Depot pin; isolate member logic.
    result["problems"] = [p for p in result["problems"] if "pin mismatch" not in p and "expected 952" not in p]
    return result, raw

def test_elf_machine_header_only():
    assert elf_machine(_elf())["machine"] == 62
    assert elf_machine(b"not an elf pad pad pad") == {"is_elf": False}

def test_linux_targets_picks_only_linux_fit(tmp_path):
    targets = linux_targets(_dataset())
    assert [t["id"] for t in targets] == ["dell-2020-pc"]
    assert targets[0]["rung"] == "unverified"
    assert linux_targets(None) == []
    assert linux_targets({}) == []

def test_archive_checks_engine_and_keywords(tmp_path):
    result, _ = _archive(tmp_path)
    assert result["members"]["bbcsdl"]["is_linux_x86_64"] is True
    assert result["members"]["examples/keywords.txt"]["has_keywords"] is True
    assert result["members"]["install64.txt"]["names_sdl_packages"] is True

def test_archive_missing_keywords_is_problem(tmp_path):
    members = _full_members(); members["examples/keywords.txt"] = "no header here\n"
    result, _ = _archive(tmp_path, members)
    assert result["members"]["examples/keywords.txt"]["has_keywords"] is False
    assert any("Keyword" in p for p in result["problems"])

def test_archive_wrong_arch_is_problem(tmp_path):
    members = _full_members(); members["bbcsdl"] = _elf(machine=183)  # AArch64
    result, _ = _archive(tmp_path, members)
    assert result["members"]["bbcsdl"]["is_linux_x86_64"] is False
    assert any("x86-64" in p for p in result["problems"])

def test_assess_never_verified_without_execution(tmp_path):
    result, raw = _archive(tmp_path)
    # Force pin consistency for the logic test (live pin tested in drill).
    result["pin_matches"] = True
    rec = assess(manifest=_manifest(), dataset=_dataset("observed"), archive=result)
    assert rec["chosen_target"] == "dell-2020-pc"
    assert rec["capture"]["state"] == "observed"
    assert rec["execution"]["state"] == "blocked"
    assert rec["runtime_rung"] == "unverified"
    assert rec["may_teach_dependency"] is False
    assert rec["verdict"] in ("blocked", "restore-reproduced")

def test_assess_unobserved_target_blocks_capture(tmp_path):
    result, _ = _archive(tmp_path); result["pin_matches"] = True
    rec = assess(manifest=_manifest(), dataset=_dataset("unverified"), archive=result)
    assert rec["capture"]["state"] == "pending"
    assert rec["observed_targets"] == []
    assert any("observed rung" in p for p in rec["problems"])

def test_assess_manifest_drift_blocks_restore(tmp_path):
    result, _ = _archive(tmp_path); result["pin_matches"] = True
    bad = {"bbcbasic-sdl-linux": {"sha256": "0" * 64, "size_bytes": 1, "relative_path": "artifacts/asset/bbclinux.zip"}}
    rec = assess(manifest=bad, dataset=_dataset("observed"), archive=result)
    assert rec["manifest_pin_ok"] is False
    assert rec["verdict"] == "blocked"

def test_committed_evidence_is_consistent():
    assert EVIDENCE.is_file(), "run scripts/qualify_bbcsdl_linux.py to record evidence"
    rec = json.loads(EVIDENCE.read_text(encoding="utf-8"))
    assert rec["artifact"] == "bbcbasic-sdl-linux"
    assert rec["expected_sha256"] == EXPECTED_SHA256
    assert rec["pin_matches"] is True and rec["manifest_pin_ok"] is True
    assert rec["file_count"] == 952
    assert rec["engine_is_linux_x86_64"] is True
    assert rec["keywords_reference_present"] is True
    assert rec["chosen_target"] == "dell-2020-pc"
    assert rec["runtime_rung"] == "unverified"
    assert rec["may_teach_dependency"] is False
    assert rec["execution"]["state"] == "blocked"
    assert rec["restore"]["drill"]["byte_identical"] is True
    # Evidence must not smuggle absolute home paths (docs-drift R6 spirit).
    text = EVIDENCE.read_text(encoding="utf-8")
    assert "/Users/" not in text
