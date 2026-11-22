"""Upload map GeoTIFFs to a Mapbox account and record the new tileset IDs in the layer catalog.

Each layer in mapui/src/layers.json names its GeoTIFF ("file") and the tileset to create ("tileset").
For every layer whose file is in --data, the script uploads it through the Mapbox Uploads API
(stage the file on Mapbox's S3 bucket, create the upload, wait until Mapbox has processed it) and then
writes "source": "mapbox://<user>.<tileset>" back into the catalog. Re-running skips layers that are
already done, so an interrupted run can simply be started again.

    export MAPBOX_SECRET_TOKEN=sk....          # secret token, scopes uploads:write + uploads:read
    python tools/mapbox_upload.py --data localdata/fixed --dry-run
    python tools/mapbox_upload.py --data localdata/fixed

Layers with "fromRawScan": false were rebuilt from the published tiles, not from a scan in rawImages/;
they are skipped unless --include-derived is given.
"""
import argparse
import json
import os
import re
import sys
import time
import unicodedata
from dataclasses import dataclass
from pathlib import Path

API = "https://api.mapbox.com/uploads/v1"
TILESET_RE = re.compile(r"^[a-z0-9_-]{1,32}$")      # Mapbox: max 32 characters (username excluded), only - and _
MAX_BYTES = 10 * 1024 ** 3                           # Uploads API limit for GeoTIFF


class UploadFailed(Exception):
    pass


def valid_tileset_name(name):
    return bool(TILESET_RE.match(name or ""))


_TR = str.maketrans("ıİçÇşŞğĞöÖüÜ", "iIcCsSgGoOuU")


def upload_name(display_name):
    """Name shown in Mapbox Studio. Mapbox rejects some characters (HTTP 422 for '/'), so keep only
    ASCII letters, digits, space, - and _ (Turkish letters are spelled without accents), max 64."""
    s = unicodedata.normalize("NFKD", display_name.translate(_TR)).encode("ascii", "ignore").decode()
    s = re.sub(r"-{2,}", "-", re.sub(r"[^A-Za-z0-9 _-]+", "-", s)).strip(" -")
    return s[:64] or "upload"


def redact(text, token):
    return str(text).replace(token, "<token>") if token else str(text)


def check_token(token):
    if not token:
        sys.exit("MAPBOX_SECRET_TOKEN is not set. Create a secret token with the scopes uploads:write and "
                 "uploads:read on https://console.mapbox.com/account/access-tokens/ and export it.")
    if not token.startswith("sk."):
        sys.exit("MAPBOX_SECRET_TOKEN must be a secret token (starts with 'sk.'); public tokens cannot upload.")
    return token


def load_catalog(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def save_catalog(catalog, path):
    tmp = Path(str(path) + ".tmp")
    tmp.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)                                 # atomic: a crash never leaves a half-written catalog


def is_tiff(path):
    with open(path, "rb") as f:
        return f.read(4) in (b"II*\x00", b"MM\x00*", b"II+\x00", b"MM\x00+")   # TIFF / BigTIFF


@dataclass
class Item:
    layer: dict
    path: Path
    tileset_id: str


def make_plan(catalog, data_dir, user, include_derived=False, force=False, only=None):
    """Return (items to upload, [(layer, reason) skipped])."""
    plan, skipped = [], []
    for l in catalog["layers"]:
        if only and not {l.get("id"), l.get("tileset"), l.get("displayName")} & set(only):
            continue
        name = l.get("tileset", "")
        tileset_id = f"{user}.{name}"
        path = Path(data_dir) / l.get("file", "")
        if not valid_tileset_name(name):
            skipped.append((l, f"invalid tileset name {name!r} (a-z, 0-9, - and _, max 32)"))
        elif not l.get("file") or not path.is_file():
            skipped.append((l, f"file not found: {path}"))
        elif not is_tiff(path):
            skipped.append((l, f"not a GeoTIFF: {path}"))
        elif path.stat().st_size > MAX_BYTES:
            skipped.append((l, "larger than the 10 GB Uploads API limit"))
        elif not l.get("fromRawScan", True) and not include_derived:
            skipped.append((l, "rebuilt from published tiles, not a raw scan (use --include-derived)"))
        elif l.get("source") == f"mapbox://{tileset_id}" and not force:
            skipped.append((l, "already uploaded (use --force to replace)"))
        else:
            plan.append(Item(l, path, tileset_id))
    return plan, skipped


class MapboxUploads:
    """Thin client for the Mapbox Uploads API (https://docs.mapbox.com/api/maps/uploads/)."""

    def __init__(self, user, token):
        import requests                               # imported here so --dry-run and tests need no extras
        self.user, self.token, self.http = user, token, requests.Session()

    def _call(self, method, path, **kw):
        try:
            r = self.http.request(method, f"{API}/{self.user}{path}", params={"access_token": self.token},
                                  timeout=60, **kw)
        except Exception as e:                        # connection errors can echo the URL, which holds the token
            raise UploadFailed(redact(f"{method} {path}: {e}", self.token)) from None
        if not r.ok:
            try:
                msg = r.json().get("message", r.text)
            except ValueError:
                msg = r.text
            raise UploadFailed(redact(f"{method} {path or '/'}: HTTP {r.status_code} {msg}", self.token))
        return r.json()

    def credentials(self):
        return self._call("POST", "/credentials")

    def stage(self, path, creds, progress):
        import boto3
        s3 = boto3.client("s3", region_name="us-east-1", aws_access_key_id=creds["accessKeyId"],
                          aws_secret_access_key=creds["secretAccessKey"], aws_session_token=creds["sessionToken"])
        total, sent = path.stat().st_size, [0]

        def cb(n):
            sent[0] += n
            progress(sent[0] / total)
        s3.upload_file(str(path), creds["bucket"], creds["key"], Callback=cb)

    def create(self, url, tileset, name):
        return self._call("POST", "", json={"url": url, "tileset": tileset, "name": name})

    def status(self, upload_id):
        return self._call("GET", f"/{upload_id}")


def run(plan, catalog, catalog_path, api, user, poll_seconds=10, timeout_s=3 * 3600, log=print):
    """Upload every item in order; stop at the first failure. Returns the number of finished uploads."""
    done = 0
    for i, item in enumerate(plan, 1):
        l = item.layer
        mb = item.path.stat().st_size / 1e6
        log(f"[{i}/{len(plan)}] {l['displayName']} -> {item.tileset_id} ({mb:.0f} MB)")
        creds = api.credentials()
        shown = [-1]

        def progress(f):
            pct = int(f * 100) // 10 * 10
            if pct != shown[0]:
                shown[0] = pct
                log(f"    staging {pct}%")
        api.stage(item.path, creds, progress)
        up = api.create(f"https://{creds['bucket']}.s3.amazonaws.com/{creds['key']}", item.tileset_id,
                        upload_name(l["displayName"]))
        start = time.time()
        while not up.get("complete"):
            if up.get("error"):
                raise UploadFailed(f"{l['displayName']}: Mapbox could not process the file: {up['error']}")
            if time.time() - start > timeout_s:
                raise UploadFailed(f"{l['displayName']}: still processing after {timeout_s // 60} min "
                                   f"(upload id {up.get('id')}); check Mapbox Studio, then re-run")
            time.sleep(poll_seconds)
            up = api.status(up["id"])
            if not up.get("complete") and not up.get("error"):
                log(f"    processing {float(up.get('progress') or 0):.0%}")
        l["source"] = f"mapbox://{item.tileset_id}"
        save_catalog(catalog, catalog_path)
        done += 1
        log("    done, catalog updated")
    return done


def main(argv=None):
    here = Path(__file__).resolve().parent
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--data", required=True, help="folder that holds the GeoTIFFs named in the catalog")
    ap.add_argument("--catalog", default=str(here.parent / "mapui" / "src" / "layers.json"))
    ap.add_argument("--user", help="Mapbox username (default: mapboxUser in the catalog)")
    ap.add_argument("--only", nargs="+", help="layer id, tileset or displayName to upload (default: all)")
    ap.add_argument("--include-derived", action="store_true", help="also upload layers not made from a raw scan")
    ap.add_argument("--force", action="store_true", help="re-upload layers that already point at this account")
    ap.add_argument("--dry-run", action="store_true", help="show what would be uploaded, upload nothing")
    a = ap.parse_args(argv)

    catalog = load_catalog(a.catalog)
    user = a.user or catalog.get("mapboxUser")
    if not user:
        sys.exit("No Mapbox username: pass --user or set mapboxUser in the catalog.")
    plan, skipped = make_plan(catalog, a.data, user, a.include_derived, a.force, a.only)
    for l, why in skipped:
        print(f"skip  {l.get('displayName', l.get('id'))}: {why}")
    total = sum(i.path.stat().st_size for i in plan) / 1e6
    for i in plan:
        print(f"plan  {i.layer['displayName']:24s} {i.path.name:30s} -> {i.tileset_id}")
    print(f"{len(plan)} upload(s), {total:.0f} MB in total")
    if a.dry_run or not plan:
        return 0
    api = MapboxUploads(user, check_token(os.environ.get("MAPBOX_SECRET_TOKEN", "")))
    try:
        n = run(plan, catalog, a.catalog, api, user)
    except UploadFailed as e:
        print(f"FAILED: {e}\nEarlier uploads are saved in the catalog; fix the problem and run the same command again.")
        return 1
    print(f"{n} layer(s) uploaded. Commit {Path(a.catalog).name} so the app uses the new tilesets.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
