#!/usr/bin/env python3
"""
DocsGPT_ReJg Obsidian bridge — local filesystem access for vault notes.

Browser cannot read arbitrary host paths; this small service can.

Endpoints (JSON, CORS enabled for local Vite):
  GET  /health
  GET  /vaults
  POST /load-request   { "vault": "...", "folder": "..." }
  POST /write-notes    { "vault": "...", "folder": "...", "notes": { "Answer": "..." } }

Default listen: 0.0.0.0:7097
"""

from __future__ import annotations

import json
import os
import re
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

HOST = os.environ.get("OBSIDIAN_BRIDGE_HOST", "0.0.0.0")
PORT = int(os.environ.get("OBSIDIAN_BRIDGE_PORT", "7097"))
HOME = Path.home().resolve()

# Known vault roots (also any path under $HOME is allowed when resolved).
DEFAULT_VAULTS = [
    HOME / "Obsidian",
    HOME / "mnt" / "windows-obsidian",
    Path("/home/ronaldj309/Obsidian"),
    Path("/home/ronaldj309/mnt/windows-obsidian"),
]

REQUEST_NOTE_CANDIDATES = (
    "Request.md",
    "Request",
    "request.md",
    "request",
)

INGEST_NOTE_CANDIDATES = (
    "Ingest.md",
    "Ingest",
    "ingest.md",
    "ingest",
)


def _configured_vaults() -> list[Path]:
    extra = os.environ.get("OBSIDIAN_VAULTS", "")
    paths: list[Path] = []
    for part in extra.split(os.pathsep):
        part = part.strip()
        if part:
            paths.append(Path(part).expanduser())
    paths.extend(DEFAULT_VAULTS)
    # de-dupe preserving order
    seen: set[str] = set()
    out: list[Path] = []
    for p in paths:
        try:
            key = str(p.expanduser().resolve()) if p.exists() else str(p.expanduser())
        except OSError:
            key = str(p)
        if key in seen:
            continue
        seen.add(key)
        out.append(p.expanduser())
    return out


def _is_allowed_path(path: Path) -> bool:
    """Allow paths under home, configured vaults, or /mnt."""
    try:
        resolved = path.expanduser().resolve()
    except OSError:
        return False
    if not resolved.exists():
        return False
    # Home, common mount points, and /tmp (useful for shared staging files)
    allowed_roots = [HOME, Path("/mnt"), Path("/tmp")]
    for v in _configured_vaults():
        try:
            if v.exists():
                allowed_roots.append(v.resolve())
        except OSError:
            pass
    for root in allowed_roots:
        try:
            resolved.relative_to(root.resolve() if root.exists() else root)
            return True
        except ValueError:
            continue
        except OSError:
            continue
    # Also allow if path itself is under a configured vault parent
    return False


def _safe_join(vault: Path, folder: str) -> Path:
    if not folder or folder.strip() in (".", ".."):
        raise ValueError("Invalid folder name")
    if "/" in folder or "\\" in folder:
        # allow nested folders but block traversal
        parts = re.split(r"[/\\]+", folder.strip())
        if any(p in ("", ".", "..") for p in parts):
            raise ValueError("Invalid folder path")
        target = vault.joinpath(*parts)
    else:
        target = vault / folder.strip()
    target = target.resolve()
    vault_r = vault.resolve()
    target.relative_to(vault_r)  # raises ValueError if outside
    return target


def _find_named_note(folder: Path, candidates: tuple[str, ...], stem: str) -> Path | None:
    for name in candidates:
        candidate = folder / name
        if candidate.is_file():
            return candidate
    if folder.is_dir():
        for child in folder.iterdir():
            if child.is_file() and child.stem.lower() == stem.lower():
                return child
    return None


def _find_request_note(folder: Path) -> Path | None:
    return _find_named_note(folder, REQUEST_NOTE_CANDIDATES, "request")


def _find_ingest_note(folder: Path) -> Path | None:
    return _find_named_note(folder, INGEST_NOTE_CANDIDATES, "ingest")


def _strip_frontmatter(content: str) -> str:
    if content.startswith("---"):
        end = content.find("\n---", 3)
        if end != -1:
            return content[end + 4 :].lstrip("\n")
    return content


def _parse_ingest_paths(content: str) -> list[str]:
    """
    Parse host file paths from an Ingest note.
    One path per line. Blank lines and # comments are ignored.
    Optional bullet prefixes (-, *, 1.) are stripped.
    """
    paths: list[str] = []
    seen: set[str] = set()
    for raw in content.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        # markdown list markers
        line = re.sub(r"^[-*+]\s+", "", line)
        line = re.sub(r"^\d+\.\s+", "", line)
        # strip surrounding backticks or quotes
        line = line.strip("`\"'")
        if not line or line in seen:
            continue
        seen.add(line)
        paths.append(line)
    return paths


def _resolve_ingest_path(path_s: str) -> Path:
    p = Path(path_s).expanduser()
    if not p.is_absolute():
        # relative paths resolve from home for convenience
        p = (HOME / p).resolve()
    else:
        p = p.resolve()
    if not p.is_file():
        raise FileNotFoundError(f"File not found: {p}")
    if not _is_allowed_path(p):
        raise PermissionError(f"Path not allowed: {p}")
    return p


def _note_path(folder: Path, title: str) -> Path:
    safe = re.sub(r'[<>:"|?*]', "", title.strip()) or "Note"
    if not safe.lower().endswith(".md"):
        safe = f"{safe}.md"
    return folder / safe


class Handler(BaseHTTPRequestHandler):
    server_version = "DocsGPT-ReJ-ObsidianBridge/1.0"

    def log_message(self, fmt: str, *args: Any) -> None:
        print(f"[obsidian-bridge] {self.address_string()} {fmt % args}")

    def _cors(self) -> None:
        origin = self.headers.get("Origin", "*")
        self.send_header("Access-Control-Allow-Origin", origin or "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header(
            "Access-Control-Allow-Headers", "Content-Type, Authorization"
        )
        self.send_header("Access-Control-Max-Age", "86400")

    def _json(self, code: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        if not raw:
            return {}
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object")
        return data

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        try:
            if parsed.path == "/health":
                self._json(200, {"status": "ok"})
                return
            if parsed.path == "/vaults":
                vaults = []
                for p in _configured_vaults():
                    exists = p.exists() and p.is_dir()
                    vaults.append(
                        {
                            "path": str(p),
                            "exists": exists,
                            "label": p.name or str(p),
                        }
                    )
                self._json(200, {"vaults": vaults})
                return
            if parsed.path == "/list-folders":
                qs = parse_qs(parsed.query)
                vault_s = (qs.get("vault") or [""])[0]
                if not vault_s:
                    self._json(400, {"error": "vault query param required"})
                    return
                vault = Path(vault_s).expanduser()
                if not _is_allowed_path(vault) or not vault.is_dir():
                    self._json(400, {"error": f"Vault not found or not allowed: {vault}"})
                    return
                folders = sorted(
                    [
                        c.name
                        for c in vault.iterdir()
                        if c.is_dir() and not c.name.startswith(".")
                    ]
                )
                self._json(200, {"folders": folders})
                return
            if parsed.path == "/file":
                qs = parse_qs(parsed.query)
                path_s = (qs.get("path") or [""])[0]
                if not path_s:
                    self._json(400, {"error": "path query param required"})
                    return
                try:
                    file_path = _resolve_ingest_path(path_s)
                except FileNotFoundError as exc:
                    self._json(404, {"error": str(exc), "code": "file_missing"})
                    return
                except PermissionError as exc:
                    self._json(403, {"error": str(exc), "code": "file_forbidden"})
                    return
                data = file_path.read_bytes()
                filename = file_path.name
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header(
                    "Content-Disposition",
                    f'attachment; filename="{filename}"',
                )
                self.send_header("Content-Length", str(len(data)))
                self.send_header("X-Filename", filename)
                self.end_headers()
                self.wfile.write(data)
                return
            self._json(404, {"error": "Not found"})
        except Exception as exc:  # noqa: BLE001
            traceback.print_exc()
            self._json(500, {"error": str(exc)})

    def do_POST(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        try:
            data = self._read_json()
            if parsed.path == "/load-request":
                self._handle_load_request(data)
                return
            if parsed.path == "/write-notes":
                self._handle_write_notes(data)
                return
            self._json(404, {"error": "Not found"})
        except ValueError as exc:
            self._json(400, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001
            traceback.print_exc()
            self._json(500, {"error": str(exc)})

    def _handle_load_request(self, data: dict[str, Any]) -> None:
        vault_s = (data.get("vault") or "").strip()
        folder_s = (data.get("folder") or "").strip()
        if not vault_s or not folder_s:
            self._json(400, {"error": "Both vault and folder are required"})
            return

        vault = Path(vault_s).expanduser()
        if not vault.is_dir():
            self._json(
                404,
                {
                    "error": f"Vault not found: {vault}",
                    "code": "vault_missing",
                },
            )
            return
        if not _is_allowed_path(vault):
            self._json(
                403,
                {
                    "error": f"Vault path is not allowed: {vault}",
                    "code": "vault_forbidden",
                },
            )
            return

        try:
            folder = _safe_join(vault, folder_s)
        except ValueError as exc:
            self._json(400, {"error": str(exc), "code": "bad_folder"})
            return

        if not folder.is_dir():
            self._json(
                404,
                {
                    "error": (
                        f'Chat folder "{folder_s}" was not found in the vault.\n'
                        f"Expected: {folder}"
                    ),
                    "code": "folder_missing",
                },
            )
            return

        request_note = _find_request_note(folder)
        if request_note is None:
            self._json(
                404,
                {
                    "error": (
                        f'Folder "{folder_s}" exists, but no "Request" note was found.\n'
                        f"Create a note named Request.md inside:\n{folder}"
                    ),
                    "code": "request_missing",
                },
            )
            return

        content = _strip_frontmatter(request_note.read_text(encoding="utf-8"))

        # Optional Ingest note: list of host file paths to upload/train first
        ingest_note = _find_ingest_note(folder)
        ingest_payload: dict[str, Any] = {
            "present": ingest_note is not None,
            "ingest_path": str(ingest_note) if ingest_note else None,
            "paths": [],
            "resolved": [],
            "missing": [],
            "forbidden": [],
        }
        if ingest_note is not None:
            ingest_body = _strip_frontmatter(
                ingest_note.read_text(encoding="utf-8")
            )
            raw_paths = _parse_ingest_paths(ingest_body)
            ingest_payload["paths"] = raw_paths
            for path_s in raw_paths:
                try:
                    resolved = _resolve_ingest_path(path_s)
                    ingest_payload["resolved"].append(
                        {
                            "path": path_s,
                            "absolute": str(resolved),
                            "filename": resolved.name,
                            "size": resolved.stat().st_size,
                        }
                    )
                except FileNotFoundError:
                    ingest_payload["missing"].append(path_s)
                except PermissionError:
                    ingest_payload["forbidden"].append(path_s)

            if raw_paths and not ingest_payload["resolved"]:
                self._json(
                    404,
                    {
                        "error": (
                            "Ingest note lists file paths, but none could be read.\n"
                            f"Missing: {ingest_payload['missing']}\n"
                            f"Forbidden: {ingest_payload['forbidden']}"
                        ),
                        "code": "ingest_files_unavailable",
                        "ingest": ingest_payload,
                    },
                )
                return

        self._json(
            200,
            {
                "content": content,
                "request_path": str(request_note),
                "folder_path": str(folder),
                "vault": str(vault.resolve()),
                "folder": folder_s,
                "ingest": ingest_payload,
            },
        )

    def _handle_write_notes(self, data: dict[str, Any]) -> None:
        vault_s = (data.get("vault") or "").strip()
        folder_s = (data.get("folder") or "").strip()
        notes = data.get("notes") or {}
        # append (default): multi-turn chats grow the same notes
        # overwrite: replace file contents entirely
        mode = (data.get("mode") or "append").strip().lower()
        if mode not in ("append", "overwrite"):
            mode = "append"
        if not vault_s or not folder_s:
            self._json(400, {"error": "Both vault and folder are required"})
            return
        if not isinstance(notes, dict) or not notes:
            self._json(400, {"error": "notes object is required"})
            return

        vault = Path(vault_s).expanduser()
        if not vault.is_dir() or not _is_allowed_path(vault):
            self._json(404, {"error": f"Vault not found or not allowed: {vault}"})
            return

        folder = _safe_join(vault, folder_s)
        if not folder.is_dir():
            self._json(
                404,
                {
                    "error": f'Chat folder "{folder_s}" not found',
                    "code": "folder_missing",
                },
            )
            return

        written: list[dict[str, str]] = []
        for title, body in notes.items():
            if body is None:
                continue
            text = body if isinstance(body, str) else json.dumps(body, indent=2)
            text = text.rstrip() + "\n"
            path = _note_path(folder, str(title))
            if mode == "append" and path.is_file():
                existing = path.read_text(encoding="utf-8")
                if existing.strip():
                    text = existing.rstrip() + "\n\n---\n\n" + text
            path.write_text(text, encoding="utf-8")
            written.append({"title": str(title), "path": str(path), "mode": mode})

        self._json(
            200,
            {"written": written, "folder_path": str(folder), "mode": mode},
        )


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"DocsGPT_ReJg Obsidian bridge listening on http://{HOST}:{PORT}")
    for v in _configured_vaults():
        flag = "ok" if v.exists() else "missing"
        print(f"  vault [{flag}]: {v}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down")
        server.shutdown()


if __name__ == "__main__":
    main()
