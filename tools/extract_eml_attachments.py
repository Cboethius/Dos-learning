#!/usr/bin/env python3
from __future__ import annotations

import argparse
import email
import email.policy
import os
import re
import sys
from pathlib import Path


def safe_filename(name: str) -> str:
    name = name.strip().replace("\x00", "")
    name = re.sub(r"[^\w.\- ()\[\]]+", "_", name)
    name = re.sub(r"\s+", " ", name).strip()
    if not name:
        return "attachment"
    return name


def write_text(p: Path, s: str) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(s, encoding="utf-8", errors="replace")


def extract_from_eml(eml_path: Path, out_dir: Path) -> dict:
    raw = eml_path.read_bytes()
    msg = email.message_from_bytes(raw, policy=email.policy.default)

    info = {
        "eml": str(eml_path),
        "subject": str(msg.get("Subject", "")),
        "date": str(msg.get("Date", "")),
        "from": str(msg.get("From", "")),
        "to": str(msg.get("To", "")),
        "attachments": [],
        "bodies": [],
    }

    # Extract bodies (text/plain and text/html) for reference
    for part in msg.walk():
        ctype = part.get_content_type()
        disp = part.get_content_disposition()  # attachment / inline / None
        if disp == "attachment":
            continue
        if ctype in ("text/plain", "text/html"):
            try:
                payload = part.get_content()
            except Exception:
                payload = None
            if isinstance(payload, str) and payload.strip():
                info["bodies"].append({"content_type": ctype, "chars": len(payload)})

    # Save a small metadata file
    meta_lines = [
        f"Subject: {info['subject']}",
        f"Date: {info['date']}",
        f"From: {info['from']}",
        f"To: {info['to']}",
        "",
        "This folder contains attachments extracted from the email.",
    ]
    write_text(out_dir / "email_meta.txt", "\n".join(meta_lines))

    # Attachments
    attachment_idx = 0
    for part in msg.iter_attachments():
        filename = part.get_filename()
        if not filename:
            ext = email.utils.collapse_rfc2231_value(part.get_param("name", header="content-type") or "") or ""
            filename = ext if ext else f"attachment_{attachment_idx}"
        filename = safe_filename(filename)
        attachment_idx += 1

        ctype = part.get_content_type()
        try:
            data = part.get_payload(decode=True)
        except Exception:
            data = None

        if not data:
            # Some attachments may be empty placeholders (rare).
            continue

        # Avoid overwriting same filename
        out_path = out_dir / filename
        if out_path.exists():
            stem = out_path.stem
            suffix = out_path.suffix
            out_path = out_dir / f"{stem}_{attachment_idx}{suffix}"

        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(data)
        info["attachments"].append(
            {
                "filename": out_path.name,
                "content_type": ctype,
                "bytes": len(data),
                "path": str(out_path),
            }
        )

    # Write a manifest
    manifest_lines = []
    for a in info["attachments"]:
        manifest_lines.append(f"- {a['filename']} ({a['content_type']}, {a['bytes']} bytes)")
    if not manifest_lines:
        manifest_lines = ["(No attachments found)"]
    write_text(out_dir / "attachments.txt", "\n".join(manifest_lines))

    return info


def main() -> int:
    ap = argparse.ArgumentParser(description="Extract attachments from .eml files.")
    ap.add_argument("--out", required=True, help="Output directory (within workspace).")
    ap.add_argument("eml", nargs="+", help="Paths to .eml files.")
    args = ap.parse_args()

    out_root = Path(args.out).expanduser().resolve()
    out_root.mkdir(parents=True, exist_ok=True)

    all_infos = []
    for eml in args.eml:
        eml_path = Path(eml).expanduser().resolve()
        if not eml_path.exists():
            print(f"Missing: {eml_path}", file=sys.stderr)
            continue
        folder_name = safe_filename(eml_path.stem)
        out_dir = out_root / folder_name
        out_dir.mkdir(parents=True, exist_ok=True)
        info = extract_from_eml(eml_path, out_dir)
        all_infos.append(info)

    # Print summary for terminal
    print("\nExtracted attachments:")
    for info in all_infos:
        print(f"\n== {Path(info['eml']).name}")
        print(f"Subject: {info['subject']}")
        for a in info["attachments"]:
            print(f"  - {a['filename']} ({a['content_type']}, {a['bytes']} bytes)")
        if not info["attachments"]:
            print("  (none)")

    print(f"\nOutput written to: {out_root}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

