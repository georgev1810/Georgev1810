"""Bundle src/ and vendor/ into one self-contained index.html."""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).parent


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def js_string(text):
    # "<" is escaped so the text can never close the surrounding <script>.
    return json.dumps(text).replace("<", "\\u003c")


pieces = re.sub(
    r"\.cg-wrap piece\.(\w+)\.(\w+)", r".piece.\1.\2", read("vendor/pieces.css")
)
wasm = base64.b64encode(
    (ROOT / "vendor/stockfish-19-lite-single.wasm").read_bytes()
).decode()

parts = {
    "/*STYLE*/": pieces + read("src/style.css"),
    "/*CHESSJS*/": read("vendor/chess.js"),
    "/*ENGINE*/": "const ENGINE_JS = "
    + js_string(read("vendor/stockfish-19-lite-single.js"))
    + f';\nconst ENGINE_WASM = "{wasm}";',
    "/*APP*/": read("src/app.js"),
}
html = read("src/template.html")
for marker, content in parts.items():
    assert html.count(marker) == 1, marker
    html = html.replace(marker, content)
(ROOT / "index.html").write_text(html, encoding="utf-8")
print(f"index.html: {len(html) / 1e6:.1f} MB")
