"""Vista previa local de la landing (docs/) sin caché, para que cada recarga traiga el JS nuevo.

Uso: python servir.py   ->  http://127.0.0.1:8015/   (puerto registrado en 48.SkillShot/PORTS.md)
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class SinCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    docs = Path(__file__).parent / "docs"
    srv = ThreadingHTTPServer(("127.0.0.1", 8015), partial(SinCache, directory=str(docs)))
    print("http://127.0.0.1:8015/")
    srv.serve_forever()
