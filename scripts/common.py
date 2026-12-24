import hashlib
import io
import json
import os
import re
import unicodedata
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from jsonschema import Draft202012Validator, FormatChecker
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = json.loads((ROOT / "schemas/place.schema.json").read_text(encoding="utf-8"))
PLACE_SCHEMA = {"$schema": SCHEMA["$schema"], **SCHEMA["$defs"]["place"]}
VALIDATOR = Draft202012Validator(PLACE_SCHEMA, format_checker=FormatChecker())
RELATED = {"place_type", "category", "sources", "images", "recommended_tags", "menus"}
Image.MAX_IMAGE_PIXELS = 40_000_000

def read_items(path):
    document = json.loads(path.read_text(encoding="utf-8-sig"))
    if isinstance(document, dict):
        return [document]
    if not isinstance(document, list) or not document:
        raise ValueError("JSON 파일에는 장소 객체 또는 비어 있지 않은 배열을 넣으세요.")
    return document

def validate(item, directory):
    errors = sorted(VALIDATOR.iter_errors(item), key=lambda error: str(list(error.absolute_path)))
    if errors:
        err = errors[0]
        raise ValueError(f"스키마 오류 ({'.'.join(map(str, err.absolute_path)) or '장소'}) · {err.validator}")
    for picture in item.get("images", []):
        image_path(directory, picture["file"])

def image_path(directory, name):
    root = directory.resolve()
    path = (root / name).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("사진은 가져오기 JSON과 같은 폴더 또는 그 하위에 있어야 합니다.")
    return path

def load_config():
    values = dict(os.environ)
    local = ROOT / ".env.local"
    if local.exists():
        for line in local.read_text(encoding="utf-8-sig").splitlines():
            if "=" not in line or line.lstrip().startswith("#"):
                continue
            name, value = line.split("=", 1)
            values.setdefault(name.strip(), value.strip().strip('"').strip("'"))
    return values

class Api:
    def __init__(self):
        settings = load_config()
        self.base = settings.get("VITE_SUPABASE_URL", "").rstrip("/")
        self.key = settings.get("VITE_SUPABASE_PUBLISHABLE_KEY", "")
        email = settings.get("NEUJOH_EMAIL", "")
        password = settings.get("NEUJOH_PASSWORD", "")
        host = urlsplit(self.base)
        if host.scheme != "https" or not host.hostname or host.username or host.password or host.path or host.query or host.fragment:
            raise ValueError("Supabase HTTPS 프로젝트 URL을 설정하세요.")
        if not self.key.startswith("sb_publishable_") or not email or not password:
            raise ValueError("Publishable Key와 등록용 사용자 이메일 및 비밀번호를 설정하세요.")
        self.token = None
        session = self.call("POST", "/auth/v1/token?grant_type=password", {"email": email, "password": password})
        self.token = session["access_token"]
        self.owner = session["user"]["id"]
        if not self.rows("allowed_users", {"user_id": "eq." + self.owner}):
            raise ValueError("이 계정은 느좋 접근 허용 목록에 없습니다.")

    def call(self, method, path, body=None, headers=None, raw_response=False):
        request_headers = {"apikey": self.key, **(headers or {})}
        if self.token:
            request_headers["Authorization"] = "Bearer " + self.token
        if body is not None and not isinstance(body, bytes):
            request_headers["Content-Type"] = "application/json"
            body = json.dumps(body, ensure_ascii=False).encode()
        req = Request(self.base + path, data=body, method=method, headers=request_headers)
        try:
            with urlopen(req, timeout=30) as response:
                raw = response.read()
                return raw if raw_response else json.loads(raw) if raw else None
        except HTTPError as error:
            # Do not print response bodies or request data, which can contain private values.
            raise RuntimeError(f"Supabase 요청 실패 ({method}, HTTP {error.code})") from None

    def rows(self, table, params=None):
        result = []
        for offset in range(0, 1_000_000, 500):
            query = {"select": "*", "limit": 500, "offset": offset, **(params or {})}
            page = self.call("GET", "/rest/v1/" + table + "?" + urlencode(query))
            result.extend(page)
            if len(page) < 500:
                return result
        raise RuntimeError("검색 범위가 너무 큽니다.")

    def insert(self, table, row, conflict=None):
        path = "/rest/v1/" + table
        prefer = "return=representation"
        if conflict:
            path += "?" + urlencode({"on_conflict": conflict})
            prefer += ",resolution=ignore-duplicates"
        return self.call("POST", path, row, {"Prefer": prefer})

    def fill(self, table, id_value, field, value):
        query = urlencode({"id": "eq." + id_value, field: "is.null"})
        return self.call("PATCH", "/rest/v1/" + table + "?" + query, {field: value}, {"Prefer":"return=representation"})

    def vocab(self, table, name):
        self.insert(table, {"name": name.strip()}, "owner_id,name")
        return self.rows(table, {"name": "eq." + name.strip()})[0]["id"]

    def upload(self, path, contents):
        return self.call("POST", "/storage/v1/object/place-photos/" + path, contents, {"Content-Type":"image/jpeg","Cache-Control":"no-store","x-upsert":"true"})

def normalized(value):
    return "".join(unicodedata.normalize("NFKC", str(value or "")).casefold().split())

def map_id(value, provider):
    if not value:
        return ""
    url = urlsplit(value)
    host = (url.hostname or "").lower()
    if provider == "naver" and (host == "naver.com" or host.endswith(".naver.com")):
        match = re.search(r"/(?:place|restaurant|cafe|hospital|accommodation)/(\d+)(?:/|$)", url.path)
    elif provider == "kakao" and host == "place.map.kakao.com":
        match = re.match(r"/(\d+)(?:/|$)", url.path)
    elif provider == "kakao" and host == "map.kakao.com":
        match = re.match(r"/link/map/(\d+)(?:/|$)", url.path)
    else:
        return ""
    return match.group(1) if match else ""

def instagram_account(url):
    if not url:
        return ""
    target = urlsplit(url)
    segments = target.path.strip("/").split("/")
    if target.hostname not in {"instagram.com", "www.instagram.com"} or len(segments) != 1 or segments[0] in {"p","reel","stories","explore","accounts"}:
        return ""
    return segments[0].casefold()

def source_identity(url):
    value = urlsplit(url)
    post = re.match(r"/(?:p|reels?)/([\w-]+)", value.path)
    if value.hostname in {"instagram.com", "www.instagram.com"} and post:
        return ("instagram", post.group(1))
    return (value.hostname, value.path.rstrip("/"), value.query)

def digits(value):
    number = re.sub(r"\D", "", str(value or ""))
    return "0" + number[2:] if number.startswith("82") else number

def check_duplicate(item, places, sources):
    exact, possible = [], []
    input_sources = {source_identity(row["url"]) for row in item.get("sources", [])}
    for row in places:
        same_name = normalized(item["name"]) == normalized(row["name"])
        item_address, row_address = normalized(item.get("address")), normalized(row.get("address"))
        same_address = bool(item_address and item_address == row_address)
        left_branch, right_branch = normalized(item.get("branch_name")), normalized(row.get("branch_name"))
        distinct_branch = bool(left_branch and right_branch and left_branch != right_branch)
        map_match, map_conflict = False, False
        for provider in ("naver", "kakao"):
            field = provider + "_map_url"
            left, right = map_id(item.get(field), provider), map_id(row.get(field), provider)
            map_match |= bool(left and left == right)
            map_conflict |= bool(left and right and left != right)
        left_phone, right_phone = digits(item.get("phone")), digits(row.get("phone"))
        same_phone = len(left_phone) >= 8 and left_phone == right_phone
        same_source = bool(input_sources & sources.get(row["id"], set()))
        left_account = instagram_account(item.get("instagram_url"))
        same_account = bool(left_account and left_account == instagram_account(row.get("instagram_url")))
        same_branch = bool(left_branch and left_branch == right_branch)
        address_conflict = bool(item_address and row_address and not same_address)
        region_conflict = any(item.get(k) and row.get(k) and normalized(item[k]) != normalized(row[k]) for k in ("province", "city"))
        if not map_conflict and not distinct_branch and not row.get("deleted_at") and (map_match or (same_name and not region_conflict and (same_address or (same_phone and same_branch and not address_conflict)))):
            exact.append(row)
        elif map_match or same_address or same_phone or (same_name and not distinct_branch and not region_conflict) or same_account or (same_source and (same_name or same_branch)):
            possible.append(row)
    if len(exact) == 1 and not any(candidate.get("deleted_at") and candidate["name"] == exact[0]["name"] for candidate in possible):
        return "match", exact
    if exact or possible:
        return "review", exact + possible
    return "new", []

def jpeg(picture, max_size):
    copy = picture.copy()
    copy.thumbnail((max_size, max_size))
    if "A" in copy.getbands() or "transparency" in copy.info:
        rgba = copy.convert("RGBA")
        rgb = Image.new("RGB", rgba.size, "white")
        rgb.paste(rgba, mask=rgba.getchannel("A"))
    else:
        rgb = copy.convert("RGB")
    output = io.BytesIO()
    rgb.save(output, "JPEG", quality=84)
    return output.getvalue()

def add_photo(api, place_id, item, directory):
    with Image.open(image_path(directory, item["file"])) as original:
        picture = ImageOps.exif_transpose(original)
        image, thumb = jpeg(picture, 1600), jpeg(picture, 520)
    digest = hashlib.sha256(image).hexdigest()
    id_value = str(uuid.uuid5(uuid.UUID(place_id), digest))
    if api.rows("photos", {"id":"eq."+id_value}):
        return False
    path = api.owner + "/" + id_value + ".jpg"
    thumbnail = api.owner + "/" + id_value + "-thumb.jpg"
    make_cover = bool(item.get("is_cover")) and not api.rows("photos", {"place_id":"eq."+place_id,"is_cover":"eq.true"})
    api.upload(path, image)
    api.upload(thumbnail, thumb)
    api.insert("photos", {"id":id_value,"place_id":place_id,"path":path,"thumbnail_path":thumbnail,"source_url":item.get("source_url"),"is_cover":make_cover}, "id")
    return True

