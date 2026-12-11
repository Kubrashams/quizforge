
import json
import urllib.request
import urllib.error
from pathlib import Path

lines = Path(".env").read_text().splitlines()

key = ""

for line in lines:
    if line.strip().startswith("GROQ_API_KEY="):
        key = line.split("=", 1)[1].strip().strip('"').strip("'")

url = "https://api.groq.com/openai/v1/models"

request = urllib.request.Request(
    url,
    headers={
        "Authorization": "Bearer " + key,
        "User-Agent": "QuizForge/1.0"
    }
)

try:
    response = urllib.request.urlopen(request, timeout=20)
    print("SUCCESS:", response.status)

except urllib.error.HTTPError as error:
    print("HTTP ERROR:", error.code)
    print(error.read().decode()[:500])

except Exception as error:
    print("ERROR:", error)
