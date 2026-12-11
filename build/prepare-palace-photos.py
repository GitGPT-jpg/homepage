"""Fetch pinned Commons JPEG originals without changing pixels or metadata.

Existing files must pass both original hashes and the complete size/orientation
contract. A failed existing file is never replaced silently. Only an absent file
is fetched, once, from its pinned original URL; there is no alternate photograph.
"""

import hashlib
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import urllib.parse
import urllib.request

from PIL import Image


REPOSITORY = Path(__file__).resolve().parents[1]
MANIFEST = REPOSITORY / "assets/atmosphere/palace-sources.json"
ALLOWED_PATHS = {
    "assets/atmosphere/hd/beijing-palace-wide.jpg",
    "assets/atmosphere/hd/beijing-palace-axis.jpg",
}
USER_AGENT = (
    "GitGPT-homepage/1.0 (licensed original photography; "
    "https://github.com/GitGPT-jpg/homepage)"
)


class SourceError(ValueError):
    """An original source or its frozen manifest failed verification."""


def inspect_jpeg(raw):
    """Read JPEG headers and EXIF only; never decode/transpose/re-encode pixels."""
    with Image.open(io.BytesIO(raw)) as im:
        if im.format != "JPEG":
            raise SourceError("Pinned source is not a JPEG")
        raw_size = list(im.size)
        exif = im.getexif()
        present = 274 in exif
        orientation = exif.get(274)
        effective = orientation if present else 1
        if type(effective) is not int or effective not in range(1, 9):
            raise SourceError("Invalid EXIF orientation")
        display_size = raw_size[::-1] if effective in (5, 6, 7, 8) else raw_size
        return {
            "format": "JPEG",
            "mode": im.mode,
            "rawDimensions": raw_size,
            "displayDimensions": display_size,
            "exifOrientation": {
                "tag": 274,
                "present": present,
                "value": orientation,
                "effectiveValue": effective,
            },
        }


def validate_spec(source):
    if source.get("localPath") not in ALLOWED_PATHS:
        raise SourceError("Unexpected palace original destination")
    for key, length in (("originalSha1", 40), ("originalSha256", 64)):
        if not re.fullmatch("[0-9a-f]{" + str(length) + "}", source.get(key, "")):
            raise SourceError("Missing pinned " + key)
    expected, cap = source.get("originalBytes"), source.get("maxDownloadBytes")
    if type(expected) is not int or type(cap) is not int or not 0 < expected <= cap:
        raise SourceError("Invalid pinned source byte bounds")
    parsed = urllib.parse.urlparse(source.get("originalURL", ""))
    if parsed.scheme != "https" or parsed.netloc != "upload.wikimedia.org":
        raise SourceError("Expected the pinned HTTPS Wikimedia original URL")


def validate_original(raw, source):
    validate_spec(source)
    if len(raw) != source["originalBytes"] or len(raw) > source["maxDownloadBytes"]:
        raise SourceError("Original JPEG byte size changed: " + source["localPath"])
    sha1, sha256 = hashlib.sha1(raw).hexdigest(), hashlib.sha256(raw).hexdigest()
    if sha1 != source["originalSha1"] or sha256 != source["originalSha256"]:
        raise SourceError("Original JPEG checksum changed: " + source["localPath"])
    info = inspect_jpeg(raw)
    for key in ("format", "mode", "rawDimensions", "displayDimensions", "exifOrientation"):
        if info[key] != source[key]:
            raise SourceError("Original JPEG " + key + " changed: " + source["localPath"])
    return {"bytes": len(raw), "sha1": sha1, "sha256": sha256, **info}


def fetch_original(source):
    """One bounded public request. No retries, alternate sources or transforms."""
    expected, cap = source["originalBytes"], source["maxDownloadBytes"]
    if type(expected) is not int or type(cap) is not int or not 0 < expected <= cap:
        raise SourceError("Invalid original download byte bounds")
    url = source["originalURL"]
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.netloc != "upload.wikimedia.org":
        raise SourceError("Unexpected original source URL")
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=45) as response:
        final = urllib.parse.urlparse(response.url)
        if response.status != 200 or final.scheme != "https" or final.netloc != parsed.netloc:
            raise SourceError("Unexpected original source HTTP response")
        if response.headers.get_content_type() != "image/jpeg":
            raise SourceError("Original source response is not image/jpeg")
        declared = response.headers.get("Content-Length")
        if declared is not None and int(declared) != expected:
            raise SourceError("Original source Content-Length changed")
        # The exact pinned length is stricter than the additional safety cap.
        raw = response.read(min(expected, cap) + 1)
        if len(raw) != expected or len(raw) > cap:
            raise SourceError("Original source response exceeded or missed pinned byte size")
        metadata = {
            "requestedURL": url,
            "responseURL": response.url,
            "status": response.status,
            "contentType": response.headers.get_content_type(),
            "contentLength": declared,
            "downloadedBytes": len(raw),
        }
    return raw, metadata


def install_absent(destination, raw):
    """Install validated bytes atomically without replacing a concurrent file."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(
            dir=destination.parent, prefix="palace-original-", suffix=".tmp", delete=False
        ) as output:
            temporary = Path(output.name)
            output.write(raw)
            output.flush()
            os.fsync(output.fileno())
        temporary.chmod(0o644)
        os.link(temporary, destination)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def prepare_one(source, repository=REPOSITORY):
    validate_spec(source)
    destination = repository / source["localPath"]
    if destination.exists():
        if not destination.is_file() or destination.stat().st_size != source["originalBytes"]:
            raise SourceError("Existing palace original byte size changed: " + source["localPath"])
        verified = validate_original(destination.read_bytes(), source)
        return {"id": source["id"], "action": "verified-existing", "path": source["localPath"], **verified}
    parts = [destination.with_name(destination.name + ".part" + str(i)) for i in (1, 2)]
    if all(part.is_file() for part in parts):
        raw = b"".join(part.read_bytes() for part in parts)
        verified = validate_original(raw, source)
        install_absent(destination, raw)
        return {"id": source["id"], "action": "assembled-original", "path": source["localPath"], **verified}
    raw, http = fetch_original(source)
    verified = validate_original(raw, source)
    install_absent(destination, raw)
    installed = validate_original(destination.read_bytes(), source)
    if installed != verified:
        raise SourceError("Installed original differs from verified response")
    return {"id": source["id"], "action": "downloaded-original", "path": source["localPath"], "http": http, **installed}


def main():
    results = []
    try:
        manifest_raw = MANIFEST.read_bytes()
        manifest = json.loads(manifest_raw)
        sources = manifest["sources"]
        if manifest.get("schemaVersion") != 1 or len(sources) != 2:
            raise SourceError("Unexpected palace source manifest schema")
        if {x.get("localPath") for x in sources} != ALLOWED_PATHS:
            raise SourceError("Palace source manifest must name both pinned originals")
        for source in sources:
            results.append(prepare_one(source))
        report = {
            "ok": True,
            "manifestSha256": hashlib.sha256(manifest_raw).hexdigest(),
            "sources": results,
            "originalBytesPreserved": True,
            "pixelsTransformed": False,
            "headerInspectionOnly": True,
            "visualAcceptance": False,
        }
        print(json.dumps(report, ensure_ascii=False))
        return 0
    except Exception as error:
        print(json.dumps({"ok": False, "sources": results, "error": {"type": type(error).__name__, "message": str(error)}}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    sys.exit(main())
