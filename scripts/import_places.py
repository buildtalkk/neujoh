import argparse
import json
import sys
import uuid
from pathlib import Path

from common import Api, RELATED, add_photo, check_duplicate, read_items, source_identity, validate

def run(mode="import"):
    parser = argparse.ArgumentParser()
    parser.add_argument("file", type=Path)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--offline", action="store_true", help="Validate only, without Supabase")
    parser.add_argument("--retry", type=Path, help="Read failed indices from a prior report")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    items = read_items(args.file)
    chosen = set(range(1,len(items)+1))
    retry_rows = {}
    if args.retry:
        report=json.loads(args.retry.read_text(encoding="utf-8"))
        if report.get("input_digest") != digest(args.file):
            raise ValueError("재실행할 때는 이전 보고서의 원본 입력 파일을 사용하세요.")
        retry_rows = {r["index"]:r for r in report["rows"] if r["status"]=="failed"}
        chosen &= retry_rows.keys()
    if args.report:
        report_path=args.report.resolve()
        private=(Path(__file__).resolve().parents[1]/"logs").resolve()
        if not report_path.is_relative_to(private):
            raise ValueError("보고서는 Git에서 제외된 프로젝트 logs 폴더에 저장하세요.")
        report_path.parent.mkdir(parents=True,exist_ok=True)
    api = None if args.offline else Api()
    places = api.rows("places", {"order":"id"}) if api else []
    sources = {}
    source_rows = api.rows("place_sources", {"order":"place_id,url"}) if api else []
    for row in source_rows:
        sources.setdefault(row["place_id"],set()).add(source_identity(row["url"]))
    result = []
    for index,item in enumerate(items, start=1):
        if index not in chosen:
            continue
        row={"index":index,"name":item.get("name") if isinstance(item,dict) else None}
        result.append(row)
        try:
            validate(item,args.file.parent)
            row.update(region=" ".join(item.get(k) or "" for k in ("province","city","district")).strip(),category=item.get("category"),needs_verification=item.get("verification_status")!="verified")
            if not api:
                row["status"]="valid"
                continue
            prior_id = retry_rows.get(index,{}).get("place_id")
            prior = [p for p in places if p["id"]==prior_id and not p.get("deleted_at")]
            state,matches=("match",prior) if prior else check_duplicate(item,places,sources)
            row["candidates"]=[{"id":p["id"],"name":p["name"],"address":p.get("address")} for p in matches]
            if mode=="check" or args.dry_run:
                row["status"]=state
                continue
            if state=="review" or (mode=="update" and state=="new"):
                row["status"]="review"
                continue
            values={k:(v.strip() if isinstance(v,str) else v) for k,v in item.items() if k not in RELATED and v is not None}
            for key, table in (("place_type","place_types"),("category","categories")):
                if item.get(key):
                    values["type_id" if key=="place_type" else "category_id"]=api.vocab(table,item[key])
            changed=False
            if state=="new":
                place_id=prior_id or str(uuid.uuid4())
                row["place_id"]=place_id
                values.update(id=place_id,import_method="codex",verification_status=values.get("verification_status","review"))
                created=api.insert("places",values)
                if not created:
                    raise RuntimeError("장소 생성 응답이 비어 있습니다.")
                places.append(created[0])
            else:
                existing=matches[0]
                place_id=existing["id"]
                row["place_id"]=place_id
                for key,val in values.items():
                    if key!="name" and existing.get(key) is None and api.fill("places",place_id,key,val):
                        existing[key]=val
                        changed=True
            for source in item.get("sources",[]):
                identity=source_identity(source["url"])
                known=sources.setdefault(place_id,set())
                if identity not in known:
                    changed |= bool(api.insert("place_sources",{**source,"place_id":place_id},"place_id,url"))
                    known.add(identity)
            for name in item.get("menus",[]):
                changed |= bool(api.insert("place_menus",{"place_id":place_id,"name":name.strip()},"place_id,name"))
            for name in item.get("recommended_tags",[]):
                tag=api.vocab("tags",name)
                changed |= bool(api.insert("place_tags",{"place_id":place_id,"tag_id":tag,"is_recommended":True},"place_id,tag_id"))
            for picture in item.get("images",[]):
                changed |= add_photo(api,place_id,picture,args.file.parent)
            if not api.rows("places",{"id":"eq."+place_id}):
                raise RuntimeError("저장 후 조회 검증에 실패했습니다.")
            row["status"]="new" if state=="new" else "updated" if changed else "duplicate"
        except (ValueError,RuntimeError,OSError) as error:
            row.update(status="failed",error=str(error))
    counts={status:sum(r["status"]==status for r in result) for status in ("new","updated","duplicate","review","failed","valid","match")}
    counts["needs_verification"]=sum(r.get("needs_verification",False) or r["status"]=="review" for r in result)
    report={"input_digest":digest(args.file),"places":len(result),"counts":counts,"rows":result}
    if args.report:
        report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))
    return int(bool(counts["failed"]))

def digest(path):
    from hashlib import sha256
    return sha256(path.read_bytes()).hexdigest()

def main(mode="import"):
    try:
        sys.exit(run(mode))
    except (ValueError,RuntimeError,OSError) as error:
        print(str(error),file=sys.stderr)
        sys.exit(1)

if __name__=="__main__":
    main()

