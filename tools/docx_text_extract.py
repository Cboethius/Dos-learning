#!/usr/bin/env python3
from __future__ import annotations

import argparse
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET


NS = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
}


def extract_doc_text(xml_bytes: bytes) -> str:
    try:
        root = ET.fromstring(xml_bytes)
    except Exception:
        return ""
    parts = []
    for para in root.findall(".//w:p", NS):
        runs = []
        for t in para.findall(".//w:t", NS):
            if t.text:
                runs.append(t.text)
        line = "".join(runs).strip()
        if line:
            parts.append(line)
    out = "\n".join(parts)
    out = re.sub(r"\n{3,}", "\n\n", out).strip()
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description="Extract text from a DOCX.")
    ap.add_argument("docx", help="Path to .docx")
    ap.add_argument("--out", help="Output .txt path (defaults next to docx)")
    args = ap.parse_args()

    docx_path = Path(args.docx).expanduser().resolve()
    if not docx_path.exists():
        raise SystemExit(f"Missing: {docx_path}")

    out_path = Path(args.out).expanduser().resolve() if args.out else docx_path.with_suffix(".txt")

    with zipfile.ZipFile(docx_path, "r") as z:
        if "word/document.xml" not in z.namelist():
            raise SystemExit("word/document.xml not found in DOCX")
        xml = z.read("word/document.xml")
        text = extract_doc_text(xml)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(text if text else "(no text)", encoding="utf-8", errors="replace")
    print(out_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

