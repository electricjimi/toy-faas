def handler(ctx):
    name = ctx.get("query", {}).get("name", "World")
    return {
        "statusCode": 200,
        "body": {"message": f"Hello, {name}!"}
    }
