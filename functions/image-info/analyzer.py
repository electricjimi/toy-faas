import io
import requests
from PIL import Image


def analyze_image_url(url):
    """Download an image from URL and analyze it."""
    response = requests.get(url, timeout=10, stream=True)
    response.raise_for_status()

    content_type = response.headers.get("Content-Type", "unknown")
    image_bytes = response.content
    info = _analyze(image_bytes)
    info["source"] = url
    info["contentType"] = content_type
    info["downloadSize"] = len(image_bytes)
    return info


def analyze_image_bytes(image_bytes):
    """Analyze image from raw bytes."""
    info = _analyze(image_bytes)
    info["inputSize"] = len(image_bytes)
    return info


def _analyze(image_bytes):
    """Core image analysis using Pillow."""
    img = Image.open(io.BytesIO(image_bytes))

    info = {
        "format": img.format,
        "mode": img.mode,
        "width": img.width,
        "height": img.height,
        "megapixels": round(img.width * img.height / 1_000_000, 2),
    }

    # Extract EXIF data if available
    exif = {}
    try:
        from PIL.ExifTags import TAGS
        raw_exif = img._getexif()
        if raw_exif:
            for tag_id, value in raw_exif.items():
                tag = TAGS.get(tag_id, tag_id)
                if isinstance(value, (str, int, float)):
                    exif[str(tag)] = value
    except Exception:
        pass

    if exif:
        info["exif"] = exif

    return info
