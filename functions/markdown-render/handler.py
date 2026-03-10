from converter import md_to_html


def handler(ctx):
    method = ctx.get("method", "GET")

    if method == "GET":
        return {
            "statusCode": 200,
            "body": {
                "usage": "POST with JSON body: { \"text\": \"# Your Markdown\" }",
                "example": "curl -X POST -H 'Content-Type: application/json' -d '{\"text\": \"# Hello\"}' <url>",
            },
        }

    body = ctx.get("body", {})
    text = body.get("text", "") if isinstance(body, dict) else ""

    if not text:
        return {
            "statusCode": 400,
            "body": {"error": "Missing 'text' field in request body"},
        }

    result = md_to_html(text)
    return {
        "statusCode": 200,
        "headers": {"Content-Type": "application/json"},
        "body": result,
    }
