#!/usr/bin/env python3
"""Open the bundled blog editor locally, without serving the repository itself."""

from __future__ import annotations

import argparse
import errno
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import subprocess
import sys
from urllib.parse import unquote, urlsplit


HOST = "127.0.0.1"
DEFAULT_PORT = 4176
REPOSITORY_ROOT = Path(__file__).resolve().parents[1]


class EditorHandler(SimpleHTTPRequestHandler):
    """Serve only normal files beneath /admin; never expose a directory listing."""

    def __init__(self, *args, admin_root: Path, **kwargs):
        self.admin_root = admin_root.resolve()
        super().__init__(*args, directory=str(self.admin_root), **kwargs)

    def send_head(self):
        allowed_hosts = {f"{HOST}:{self.server.server_port}", f"localhost:{self.server.server_port}"}
        if self.headers.get("Host", "").lower() not in allowed_hosts:
            self.send_error(403, "Use the localhost URL printed in the terminal")
            return None
        try:
            target = urlsplit(self.path)
            path = unquote(target.path, errors="strict")
        except (UnicodeError, ValueError):
            self.send_error(400, "Invalid URL")
            return None
        if target.scheme or target.netloc or "\\" in path or "\x00" in path:
            self.send_error(400, "Invalid URL")
            return None
        if path in {"/", "/admin"}:
            self.send_response(302)
            self.send_header("Location", "/admin/")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        if not path.startswith("/admin/"):
            self.send_error(404, "Only /admin/ is available")
            return None
        parts = path[len("/admin/"):].split("/")
        if any(part.startswith(".") for part in parts):
            self.send_error(404, "File not found")
            return None
        try:
            file_path = self.admin_root.joinpath(*parts).resolve(strict=True)
            file_path.relative_to(self.admin_root)
            if file_path.is_dir():
                file_path = (file_path / "index.html").resolve(strict=True)
                file_path.relative_to(self.admin_root)
            if not file_path.is_file():
                raise FileNotFoundError
            stream = file_path.open("rb")
        except (OSError, ValueError, RuntimeError):
            self.send_error(404, "File not found")
            return None
        try:
            stat = os.fstat(stream.fileno())
            self.send_response(200)
            self.send_header("Content-Type", self.guess_type(str(file_path)))
            self.send_header("Content-Length", str(stat.st_size))
            self.send_header("Last-Modified", self.date_time_string(stat.st_mtime))
            self.end_headers()
            return stream
        except BaseException:
            stream.close()
            raise

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


def make_server(admin_root: Path, port: int) -> ThreadingHTTPServer:
    handler = partial(EditorHandler, admin_root=admin_root)
    try:
        return ThreadingHTTPServer((HOST, port), handler)
    except OSError as error:
        if error.errno != errno.EADDRINUSE or port == 0:
            raise
        print(f"포트 {port}을 이미 사용 중이어서 빈 포트로 실행합니다.", flush=True)
        return ThreadingHTTPServer((HOST, 0), handler)


def open_chrome(url: str) -> None:
    if sys.platform == "darwin":
        result = subprocess.run(["open", "-a", "Google Chrome", url], capture_output=True)
        if result.returncode == 0:
            return
    print("Chrome 또는 Edge에서 위 주소를 직접 열어 주세요.", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="인터넷 연결 없이 로컬 블로그 편집 화면을 엽니다. Python 3.9 이상이 필요합니다.",
        epilog="예: python3 scripts/serve_editor.py --no-open --port 0",
    )
    parser.add_argument("--port", type=int, default=DEFAULT_PORT,
                        help=f"로컬 포트 (기본 {DEFAULT_PORT}, 사용 중이면 빈 포트; 0은 자동 선택)")
    parser.add_argument("--no-open", action="store_true", help="브라우저를 자동으로 열지 않음")
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("포트는 0부터 65535 사이여야 합니다.")
    admin_root = REPOSITORY_ROOT / "admin"
    required = ("index.html", "config.yml", "vendor/sveltia-cms.js")
    missing = [str(admin_root / name) for name in required if not (admin_root / name).is_file()]
    if missing:
        print("편집기에 필요한 파일이 없습니다:\n" + "\n".join(missing), file=sys.stderr)
        return 1
    try:
        server = make_server(admin_root, args.port)
    except OSError as error:
        print(f"편집기를 실행하지 못했습니다: {error}", file=sys.stderr)
        return 1
    url = f"http://{HOST}:{server.server_port}/admin/"
    print(f"\n블로그 글쓰기: {url}", flush=True)
    print(f"\n편집기에서 ‘Work with Local Repository’를 선택한 뒤\n이 폴더를 선택하세요:\n{REPOSITORY_ROOT}", flush=True)
    print("\n저장은 이 Mac의 파일에 반영됩니다. GitHub에는 자동으로 업로드하지 않습니다.", flush=True)
    print("이 터미널을 열어 두세요. 편집기를 종료하려면 Ctrl+C를 누르세요.\n", flush=True)
    try:
        if not args.no_open:
            open_chrome(url)
        server.serve_forever(poll_interval=0.25)
    except KeyboardInterrupt:
        print("\n로컬 편집기를 종료했습니다.", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
