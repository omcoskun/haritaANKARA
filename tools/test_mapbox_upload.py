"""Tests for tools/mapbox_upload.py. Run: python -m pytest tools/"""
import json
import pytest

import mapbox_upload as mu


def catalog(tmp_path, layers, user="tester"):
    path = tmp_path / "layers.json"
    path.write_text(json.dumps({"_about": "x", "mapboxUser": user, "layers": layers}, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8")
    return path


def layer(id, tileset, file, raw=True, source="mapbox://someone.abc", name=None):
    return {"id": id, "displayName": name or id, "type": "map", "source": source, "minzoom": 0, "maxzoom": 22,
            "tileset": tileset, "file": file, "fromRawScan": raw}


def tif(path):
    path.write_bytes(b"II*\x00" + b"\x00" * 64)        # little-endian TIFF header
    return path


@pytest.mark.parametrize("name,ok", [("ankara-1924", True), ("ankara_1957-uybadin", True), ("a" * 32, True),
                                     ("a" * 33, False), ("Ankara-1924", False), ("ankara 1924", False),
                                     ("ankara.1924", False), ("", False)])
def test_tileset_name_rules(name, ok):
    assert mu.valid_tileset_name(name) is ok


def test_redact_hides_token_everywhere():
    token = "sk.secret123"
    assert "secret123" not in mu.redact(f"GET https://api.mapbox.com/x?access_token={token} failed", token)


def test_plan_skips_missing_files_derived_and_already_uploaded(tmp_path):
    data = tmp_path / "data"; data.mkdir()
    tif(data / "a.tif"); tif(data / "b.tif"); tif(data / "c.tif")
    cat = mu.load_catalog(catalog(tmp_path, [
        layer("a", "ankara-a", "a.tif"),
        layer("b", "ankara-b", "b.tif", raw=False),                                   # derived from published tiles
        layer("c", "ankara-c", "c.tif", source="mapbox://tester.ankara-c"),           # already uploaded
        layer("d", "ankara-d", "missing.tif"),
    ]))
    plan, skipped = mu.make_plan(cat, data, user="tester")
    assert [p.layer["id"] for p in plan] == ["a"]
    reasons = {s[0]["id"]: s[1] for s in skipped}
    assert set(reasons) == {"b", "c", "d"}


def test_plan_options_include_derived_force_and_only(tmp_path):
    data = tmp_path / "data"; data.mkdir()
    for n in "abc":
        tif(data / f"{n}.tif")
    cat = mu.load_catalog(catalog(tmp_path, [
        layer("a", "ankara-a", "a.tif"),
        layer("b", "ankara-b", "b.tif", raw=False),
        layer("c", "ankara-c", "c.tif", source="mapbox://tester.ankara-c"),
    ]))
    plan, _ = mu.make_plan(cat, data, user="tester", include_derived=True, force=True)
    assert [p.layer["id"] for p in plan] == ["a", "b", "c"]
    plan, _ = mu.make_plan(cat, data, user="tester", include_derived=True, force=True, only=["ankara-b"])
    assert [p.layer["id"] for p in plan] == ["b"]


def test_plan_rejects_bad_tileset_name_and_non_tiff(tmp_path):
    data = tmp_path / "data"; data.mkdir()
    tif(data / "a.tif"); (data / "b.tif").write_bytes(b"not a tiff")
    cat = mu.load_catalog(catalog(tmp_path, [layer("a", "Bad Name", "a.tif"), layer("b", "ankara-b", "b.tif")]))
    plan, skipped = mu.make_plan(cat, data, user="tester")
    assert plan == []
    assert {s[0]["id"] for s in skipped} == {"a", "b"}


class FakeUploads:
    """Stands in for the Mapbox Uploads API + S3 staging."""

    def __init__(self, fail_on=None):
        self.fail_on = fail_on
        self.calls = []

    def credentials(self):
        return {"bucket": "bkt", "key": "k1", "accessKeyId": "A", "secretAccessKey": "S", "sessionToken": "T"}

    def stage(self, path, creds, progress):
        self.calls.append(("stage", path.name))
        progress(1.0)

    def create(self, url, tileset, name):
        self.calls.append(("create", url, tileset, name))
        return {"id": "up-" + tileset, "complete": False, "error": None, "progress": 0}

    def status(self, upload_id):
        if self.fail_on and upload_id.endswith(self.fail_on):
            return {"id": upload_id, "complete": False, "error": "bad tiff", "progress": 0}
        return {"id": upload_id, "complete": True, "error": None, "progress": 1}


def test_run_uploads_and_records_new_source_in_catalog(tmp_path):
    data = tmp_path / "data"; data.mkdir()
    tif(data / "a.tif"); tif(data / "b.tif")
    path = catalog(tmp_path, [layer("a", "ankara-a", "a.tif", name="1924 Kızılay"), layer("b", "ankara-b", "b.tif")])
    cat = mu.load_catalog(path)
    plan, _ = mu.make_plan(cat, data, user="tester")
    api = FakeUploads()
    done = mu.run(plan, cat, path, api, user="tester", poll_seconds=0, log=lambda *a: None)
    assert done == 2
    saved = json.loads(path.read_text(encoding="utf-8"))
    assert [l["source"] for l in saved["layers"]] == ["mapbox://tester.ankara-a", "mapbox://tester.ankara-b"]
    assert saved["layers"][0]["displayName"] == "1924 Kızılay"            # other fields untouched, UTF-8 kept
    assert ("create", "https://bkt.s3.amazonaws.com/k1", "tester.ankara-a", "1924 Kizilay") in api.calls
    assert "Kızılay" in path.read_text(encoding="utf-8")                  # not escaped as ı


@pytest.mark.parametrize("display,name", [("1937 jansen 1/2k", "1937 jansen 1-2k"),          # Mapbox: HTTP 422 on "/"
                                          ("1957 uybadin - yücel", "1957 uybadin - yucel"),
                                          ("1939 Kızılay", "1939 Kizilay"), ("İstanbul Çarşı Ğ Ö Ş", "Istanbul Carsi G O S"),
                                          ("a" * 80, "a" * 64), ("///", "upload")])
def test_upload_name_is_safe_for_mapbox(display, name):
    assert mu.upload_name(display) == name


def test_run_stops_at_first_failure_and_keeps_earlier_results(tmp_path):
    data = tmp_path / "data"; data.mkdir()
    for n in "abc":
        tif(data / f"{n}.tif")
    path = catalog(tmp_path, [layer(n, f"ankara-{n}", f"{n}.tif") for n in "abc"])
    cat = mu.load_catalog(path)
    plan, _ = mu.make_plan(cat, data, user="tester")
    api = FakeUploads(fail_on="ankara-b")
    with pytest.raises(mu.UploadFailed):
        mu.run(plan, cat, path, api, user="tester", poll_seconds=0, log=lambda *a: None)
    saved = json.loads(path.read_text(encoding="utf-8"))
    assert [l["source"] for l in saved["layers"]] == ["mapbox://tester.ankara-a", "mapbox://someone.abc",
                                                      "mapbox://someone.abc"]
    assert ("stage", "c.tif") not in api.calls


def test_token_check():
    with pytest.raises(SystemExit):
        mu.check_token("")
    with pytest.raises(SystemExit):
        mu.check_token("pk.public")                                     # a public token cannot upload
    assert mu.check_token("sk.abc") == "sk.abc"
