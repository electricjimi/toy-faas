import json
import os
import sys
import traceback
import importlib
from flask import Flask, request, jsonify

# Read entry point from function.yaml, default to handler.py
entry_module = "handler"
try:
    import yaml
    config_path = os.path.join(os.path.dirname(__file__), "function", "function.yaml")
    if os.path.exists(config_path):
        with open(config_path) as f:
            config = yaml.safe_load(f)
            if config and config.get("entryPoint"):
                entry_module = config["entryPoint"].replace(".py", "")
except Exception:
    pass

# Import the handler from the entry point module
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "function"))
mod = importlib.import_module(entry_module)
handler = mod.handler

app = Flask(__name__)


@app.route("/health", methods=["GET"])
def health_check():
    return jsonify({"ok": True})


@app.route("/", defaults={"path": ""}, methods=["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"])
@app.route("/<path:path>", methods=["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"])
def catch_all(path):
    try:
        body = request.get_json(silent=True)
        if body is None:
            body = request.get_data(as_text=True) or None

        # If the request is a proxied FunctionContext from the gateway,
        # use the forwarded context fields instead of raw HTTP request data.
        if (isinstance(body, dict) and "method" in body and "path" in body
                and "query" in body and "headers" in body):
            ctx = {
                "body": body.get("body"),
                "query": body.get("query", {}),
                "params": body.get("params", {}),
                "headers": body.get("headers", {}),
                "method": body.get("method"),
                "path": body.get("path"),
            }
        else:
            ctx = {
                "body": body,
                "query": dict(request.args),
                "params": {},
                "headers": dict(request.headers),
                "method": request.method,
                "path": f"/{path}",
            }

        result = handler(ctx)

        # Return the full FunctionResponse envelope so the gateway proxy
        # can extract statusCode, body, and headers.
        return jsonify({
            "statusCode": result.get("statusCode", 200),
            "body": result.get("body", ""),
            "headers": result.get("headers", {}),
        }), 200
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
