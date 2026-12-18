#!/usr/bin/env python3
"""Reject malformed or incomplete generated Atom feeds before publication."""
import argparse
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ATOM = "{http://www.w3.org/2005/Atom}"


def validate(path):
    root = ET.parse(path).getroot()
    if root.tag != ATOM + "feed":
        raise ValueError("The root element must be an Atom feed.")
    entries = root.findall(ATOM + "entry")
    if not entries:
        raise ValueError("The feed contains no entries.")
    for label, element in [("feed", root)] + [
        (f"entry {index}", entry) for index, entry in enumerate(entries, 1)
    ]:
        for field in ("title", "id", "updated"):
            if not (element.findtext(ATOM + field) or "").strip():
                raise ValueError(f"{label}: missing {field}.")
        if not any(link.get("href") for link in element.findall(ATOM + "link")):
            raise ValueError(f"{label}: missing link URL.")
    return len(entries)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", nargs="?", type=Path, default=Path("_site/atom.xml"))
    args = parser.parse_args()
    try:
        count = validate(args.path)
    except (ET.ParseError, OSError, ValueError) as error:
        print(f"Invalid feed: {args.path}: {error}", file=sys.stderr)
        return 1
    print(f"Valid Atom feed: {args.path} ({count} entries)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
