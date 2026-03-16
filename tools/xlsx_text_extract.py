#!/usr/bin/env python3
from __future__ import annotations

import argparse
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET


NS = {
    "s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
}


def read_shared_strings(z: zipfile.ZipFile) -> list[str]:
    try:
        xml = z.read("xl/sharedStrings.xml")
    except KeyError:
        return []
    root = ET.fromstring(xml)
    out: list[str] = []
    for si in root.findall(".//s:si", NS):
        # shared strings can be split across runs
        texts = []
        for t in si.findall(".//s:t", NS):
            if t.text:
                texts.append(t.text)
        out.append("".join(texts))
    return out


def cell_value(c: ET.Element, shared: list[str]) -> str:
    t = c.get("t")  # 's' for shared string, 'inlineStr', etc.
    v = c.find("s:v", NS)
    if v is None or v.text is None:
        # inlineStr
        is_node = c.find("s:is", NS)
        if is_node is not None:
            texts = [t2.text for t2 in is_node.findall(".//s:t", NS) if t2.text]
            return "".join(texts)
        return ""
    raw = v.text
    if t == "s":
        try:
            return shared[int(raw)]
        except Exception:
            return raw
    return raw


def main() -> int:
    ap = argparse.ArgumentParser(description="Extract a readable text dump from an XLSX.")
    ap.add_argument("xlsx", help="Path to .xlsx")
    ap.add_argument("--out", help="Output .txt path (defaults next to xlsx)")
    ap.add_argument("--max-rows", type=int, default=200, help="Max rows to dump per sheet")
    args = ap.parse_args()

    xlsx_path = Path(args.xlsx).expanduser().resolve()
    if not xlsx_path.exists():
        raise SystemExit(f"Missing: {xlsx_path}")

    out_path = Path(args.out).expanduser().resolve() if args.out else xlsx_path.with_suffix(".txt")

    with zipfile.ZipFile(xlsx_path, "r") as z:
        shared = read_shared_strings(z)

        # discover worksheet files via workbook.xml
        workbook = ET.fromstring(z.read("xl/workbook.xml"))
        sheets = workbook.findall(".//s:sheets/s:sheet", NS)
        sheet_names = [s.get("name") or "Sheet" for s in sheets]

        # Map rId -> target worksheet path from relationships
        rels_xml = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        rels = {}
        for rel in rels_xml.findall(".//{http://schemas.openxmlformats.org/package/2006/relationships}Relationship"):
            rid = rel.get("Id")
            target = rel.get("Target")
            if rid and target and target.startswith("worksheets/"):
                rels[rid] = "xl/" + target

        out_lines: list[str] = []
        for i, sheet in enumerate(sheets):
            name = sheet_names[i] if i < len(sheet_names) else f"Sheet{i+1}"
            rid = sheet.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
            sheet_path = rels.get(rid or "", f"xl/worksheets/sheet{i+1}.xml")

            try:
                xml = z.read(sheet_path)
            except KeyError:
                continue
            root = ET.fromstring(xml)
            out_lines.append(f"===== {name} =====")

            # Build sparse row->col map, then dump as TSV-ish lines
            rows = root.findall(".//s:sheetData/s:row", NS)
            dumped = 0
            for row in rows:
                if dumped >= args.max_rows:
                    out_lines.append("(truncated)")
                    break
                cells = row.findall("s:c", NS)
                values = []
                for c in cells:
                    val = cell_value(c, shared).strip()
                    if val:
                        values.append(val)
                if values:
                    line = " | ".join(values)
                    line = re.sub(r"\s+", " ", line).strip()
                    out_lines.append(line)
                    dumped += 1
            out_lines.append("")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(out_lines).strip() + "\n", encoding="utf-8", errors="replace")
    print(out_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

