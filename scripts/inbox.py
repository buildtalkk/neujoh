"""Read and acknowledge the authenticated user's private inbox."""

import argparse
import json
import sys
import uuid
from urllib.parse import quote, urlencode
from datetime import datetime, timezone

from common import Api, ROOT


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    pending = commands.add_parser("pending", help="List unprocessed items")
    pending.add_argument("--download-images", action="store_true")
    complete = commands.add_parser("complete", help="Mark a verified item as processed")
    complete.add_argument("id", type=uuid.UUID)
    complete.add_argument("--note", required=True)
    args = parser.parse_args()
    api = Api()

    if args.command == "complete":
        if not 1 <= len(args.note.strip()) <= 4000:
            raise ValueError("처리 결과를 1~4000자로 기록하세요.")
        query = urlencode({"id": "eq." + str(args.id), "processed_at": "is.null"})
        data = {"processed_at": datetime.now(timezone.utc).isoformat(), "processing_note": args.note.strip()}
        updated = api.call("PATCH", "/rest/v1/inbox_items?" + query, data, {"Prefer": "return=representation"})
        if not updated:
            raise ValueError("미처리 상태의 항목을 찾을 수 없습니다.")
        print(json.dumps({"id": str(args.id), "processed_at": updated[0]["processed_at"]}, ensure_ascii=False))
        return

    rows = api.rows("inbox_items", {"processed_at": "is.null", "order": "created_at.asc,id.asc"})
    for row in rows:
        row["images"] = api.rows("inbox_images", {"item_id": "eq." + row["id"], "order": "id"})
        if not args.download_images or not row["images"]:
            continue
        directory = ROOT / "captures" / "inbox" / str(uuid.UUID(row["id"]))
        directory.mkdir(parents=True, exist_ok=True)
        for image in row["images"]:
            name = str(uuid.UUID(image["id"])) + ".jpg"
            file = directory / name
            content = api.call("GET", "/storage/v1/object/authenticated/place-photos/" + quote(image["path"], safe="/"), raw_response=True)
            file.write_bytes(content)
            image["local_file"] = str(file)
    print(json.dumps(rows, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
