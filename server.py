
"""
QuizForge Server + Groq AI Proxy
Run: python server.py
"""

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", "8000"))

MODELS = {
    "groq": "openai/gpt-oss-120b",
    "gemini": "gemini-2.5-flash",
    "openai": "gpt-4o-mini",
    "openrouter": "openai/gpt-4o-mini"
}


def load_dotenv():
    env = {}
    path = os.path.join(BASE_DIR, ".env")

    if not os.path.exists(path):
        return env

    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()

            if not line or line.startswith("#") or "=" not in line:
                continue

            key, value = line.split("=", 1)

            env[key.strip()] = value.strip().strip('"').strip("'").strip()

    return env


def get_api_key(env_name):
    env = load_dotenv()

    # Prefer the key stored in this project's .env file.
    api_key = env.get(env_name, "").strip()

    # Use Windows environment variable only if .env has no key.
    if not api_key:
        api_key = os.environ.get(env_name, "").strip()

    return api_key


def forward_json(url, payload, headers):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "User-Agent": "QuizForge/1.0",
            "Accept": "application/json",
            **headers
        },
        method="POST"
    )

    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            data = json.loads(response.read().decode("utf-8"))
            return response.status, data

    except urllib.error.HTTPError as error:
        raw = error.read().decode("utf-8", errors="replace")

        try:
            return error.code, json.loads(raw)
        except Exception:
            return error.code, {
                "error": {"message": raw or str(error)}
            }

    except Exception as error:
        return 502, {
            "error": {"message": str(error)}
        }


class QuizForgeHandler(SimpleHTTPRequestHandler):

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):

        if self.path == "/api/health":
            api_key = get_api_key("GROQ_API_KEY")

            self.send_json(200, {
                "ok": True,
                "server": "QuizForge",
                "proxy": True,
                "groq_configured": bool(api_key)
            })
            return

        super().do_GET()

    def do_POST(self):

        if self.path != "/api/proxy":
            self.send_json(404, {
                "error": {"message": "API route not found"}
            })
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))

            if length <= 0 or length > 2 * 1024 * 1024:
                self.send_json(400, {
                    "error": {"message": "Invalid request size"}
                })
                return

            body = json.loads(
                self.rfile.read(length).decode("utf-8")
            )

            if not isinstance(body, dict):
                raise ValueError("Invalid request")

        except Exception:
            self.send_json(400, {
                "error": {"message": "Invalid JSON request"}
            })
            return

        provider = body.get("provider", "groq")
        model = body.get("model") or MODELS.get(provider)
        prompt = body.get("prompt", "")

        if provider not in MODELS:
            self.send_json(400, {
                "error": {"message": "Unsupported AI provider"}
            })
            return

        if not isinstance(prompt, str) or not prompt.strip():
            self.send_json(400, {
                "error": {"message": "Prompt is required"}
            })
            return

        if len(prompt) > 100000:
            self.send_json(400, {
                "error": {"message": "Prompt is too long"}
            })
            return

        env_names = {
            "groq": "GROQ_API_KEY",
            "gemini": "GEMINI_API_KEY",
            "openai": "OPENAI_API_KEY",
            "openrouter": "OPENROUTER_API_KEY"
        }

        env_name = env_names[provider]
        api_key = get_api_key(env_name)

        if not api_key:
            self.send_json(400, {
                "error": {
                    "message": f"{env_name} is missing. Check your .env file."
                }
            })
            return

        if provider == "gemini":

            encoded_model = urllib.parse.quote(model, safe="")

            url = (
                "https://generativelanguage.googleapis.com/"
                f"v1beta/models/{encoded_model}:generateContent"
                f"?key={urllib.parse.quote(api_key, safe='')}"
            )

            payload = {
                "contents": [
                    {
                        "role": "user",
                        "parts": [{"text": prompt}]
                    }
                ],
                "generationConfig": {
                    "temperature": 0.35,
                    "responseMimeType": "application/json"
                }
            }

            status, data = forward_json(url, payload, {})

            self.send_json(status, data)
            return

        endpoints = {
            "groq": "https://api.groq.com/openai/v1/chat/completions",
            "openai": "https://api.openai.com/v1/chat/completions",
            "openrouter": "https://openrouter.ai/api/v1/chat/completions"
        }

        payload = {
            "model": model,
            "temperature": 0.35,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are QuizForge, an academic quiz generator. "
                        "Generate accurate educational MCQs from the "
                        "provided notes. Follow the requested format "
                        "and always return valid JSON only. "
                        "Do not include markdown code blocks."
                    )
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ]
        }

        if provider != "openrouter":
            payload["response_format"] = {
                "type": "json_object"
            }

        status, data = forward_json(
            endpoints[provider],
            payload,
            {
                "Authorization": f"Bearer {api_key}"
            }
        )

        if status == 401:
            data = {
                "error": {
                    "message": (
                        "Groq rejected the API key (401 Unauthorized). "
                        "Check that the .env file contains your current "
                        "complete Groq key."
                    )
                }
            }

        elif status == 403:
            data = {
                "error": {
                    "message": (
                        "Groq returned 403 Forbidden. Check your API "
                        "access and account permissions."
                    )
                }
            }

        self.send_json(status, data)

    def send_json(self, status, data):

        raw = json.dumps(data).encode("utf-8")

        self.send_response(status)
        self.send_header(
            "Content-Type",
            "application/json; charset=utf-8"
        )
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()

        self.wfile.write(raw)


if __name__ == "__main__":

    os.chdir(BASE_DIR)

    print("--------------------------------")
    print("       QUIZFORGE AI SERVER")
    print("--------------------------------")
    print(f"Server: http://localhost:{PORT}")
    print("AI Provider: Groq")
    print("API Key: Loaded securely")
    print("--------------------------------")

    server = ThreadingHTTPServer(
        ("127.0.0.1", PORT),
        QuizForgeHandler
    )

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
        server.server_close()
