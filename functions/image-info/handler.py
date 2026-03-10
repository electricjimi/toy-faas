from analyzer import analyze_image_url, analyze_image_bytes
import base64


def handler(ctx):
    method = ctx.get("method", "GET")

    if method == "GET":
        url = ctx.get("query", {}).get("url")
        if not url:
            return {
                "statusCode": 400,
                "body": {
                    "error": "Missing 'url' query parameter",
                    "usage": "GET ?url=https://example.com/image.jpg",
                },
            }
        try:
            info = analyze_image_url(url)
            return {"statusCode": 200, "body": info}
        except Exception as e:
            return {"statusCode": 502, "body": {"error": str(e)}}

    if method == "POST":
        body = ctx.get("body", {})
        image_b64 = body.get("image") if isinstance(body, dict) else None
        if not image_b64:
            return {
                "statusCode": 400,
                "body": {"error": "POST body must contain 'image' field with base64-encoded image data"},
            }
        try:
            image_bytes = base64.b64decode(image_b64)
            info = analyze_image_bytes(image_bytes)
            return {"statusCode": 200, "body": info}
        except Exception as e:
            return {"statusCode": 500, "body": {"error": str(e)}}

    return {"statusCode": 200, "body": {"usage": "GET ?url=<image_url> or POST with {image: '<base64>'}"}}
