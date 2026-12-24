# 느좋 · NEUJOH

느낌 좋은 곳들의 기록. 음식점, 카페, 숙소, 건축물, 전시 등 마음에 든 공간을 개인 계정으로 저장합니다. React, Vite, TypeScript, Tailwind CSS, Lucide, Pretendard, Supabase, GitHub Pages를 사용합니다.

## 로컬에서 먼저 보기

Node.js 24 환경에서 실행합니다.

```sh
npm ci
npm run dev
```

터미널에 표시되는 주소를 열면 가상의 공간 15개가 나옵니다. 데모 데이터를 수정하면 현재 브라우저에 보관됩니다. 데모 모듈과 사진은 운영 빌드에서 제거됩니다. 로컬에서도 Supabase URL과 Publishable Key를 설정하면 로그인 모드로 열립니다.

## 실제 사용을 위한 설정

1. [Supabase](https://supabase.com/dashboard)에서 **별도의 새 프로젝트**를 만듭니다. 기존 업무용 프로젝트는 선택하지 않습니다. 데이터베이스 비밀번호는 개인 암호 관리 도구에 보관합니다.
2. 새 프로젝트의 **SQL Editor → New query**에서 `supabase/setup.sql` 전체를 실행한 후 별도 쿼리에서 `supabase/inbox.sql`을 실행합니다. 스키마, 계정별 RLS, 비공개 사진 버킷이 생성됩니다. 각 파일은 프로젝트마다 한 번만 실행하세요.
3. **Authentication → Sign In / Providers**에서 Email 로그인을 켜고 **Allow new users to sign up**과 **Allow anonymous sign-ins**를 끕니다. **Authentication → Users → Add user → Create new user**로 본인 계정을 추가하고 이메일을 확인 상태로 설정합니다. [Supabase Auth 설정 문서](https://supabase.com/docs/guides/auth/general-configuration)
4. Users 화면의 계정 **User UID**를 복사하고 SQL Editor에서 아래 구문의 UUID만 바꿔 실행합니다.

   ```sql
   insert into public.allowed_users(user_id)
   values ('여기에-User-UID'::uuid) on conflict do nothing;
   ```

5. 프로젝트의 **Connect** 또는 **Settings → API Keys**에서 프로젝트 URL과 `sb_publishable_`로 시작하는 Publishable Key를 복사합니다. 프로젝트 루트의 `.env.example`을 `.env.local`로 복사해 앞의 두 값을 채웁니다. 앱을 재시작하고 로그인합니다. `NEUJOH_EMAIL`과 `NEUJOH_PASSWORD`는 Codex 등록 도구를 사용할 때만 설정합니다. Secret Key, Service Role Key와 DB 비밀번호는 이 앱에 필요하지 않습니다. [Supabase API 키 문서](https://supabase.com/docs/guides/api/api-keys)
6. GitHub에서 비어 있는 **Public** 저장소를 만듭니다. 아래 명령의 주소를 해당 저장소 주소로 바꿔 이 프로젝트 폴더에서 실행합니다. `git status --short`로 `.env.local`, 개인 사진, 백업 및 등록 파일이 목록에 없는지 확인하세요.

   ```sh
   git init -b main
   git remote add origin https://github.com/USERNAME/REPOSITORY.git
   git add .
   git status --short
   git commit -m "Initial NEUJOH app"
   ```

7. 저장소의 **Settings → Pages → Build and deployment → Source**에서 **GitHub Actions**를 선택합니다. **Settings → Secrets and variables → Actions → Variables → New repository variable**에서 `VITE_SUPABASE_URL`과 `VITE_SUPABASE_PUBLISHABLE_KEY`를 등록합니다. 변수 값은 공개 웹 번들에 포함됩니다. [GitHub Pages 게시 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
8. `git push -u origin main`으로 올립니다. **Actions → Deploy to GitHub Pages**가 완료되면 **Settings → Pages**에 표시되는 주소를 엽니다. 이후 main에 올린 변경은 자동으로 배포됩니다. 앱 내부 경로는 해시 라우팅을 사용합니다.
9. iPhone Safari에서 배포 주소를 열고 **공유 → 홈 화면에 추가**를 선택합니다. 설치 후에도 개인 데이터와 사진을 불러올 때 인터넷 연결이 필요합니다.

## 연결 후 점검

- 시크릿 창에서는 로그인만 보여야 합니다. 허용 목록에 없는 테스트 계정으로 로그인하면 접근이 거부되어야 합니다.
- 허용된 계정으로 등록, 편집, 사진 첨부, 방문 기록, 즐겨찾기, 휴지통과 복원을 확인합니다. 로그아웃 후 상세 해시 주소를 직접 열어도 내부 화면이 보이지 않아야 합니다.
- 테스트용 허용 계정 두 개로 서로의 행이나 사진이 조회되지 않는지 확인합니다. Public 저장소에는 소스와 가상 데모 자료만 둡니다.
- 개발자 도구의 Network, Application에서 비공개 사진에 짧은 유효기간의 서명 URL이 쓰이는지, 서비스워커 캐시에 정적 파일만 있는지 확인합니다.
- Supabase 계정 접근을 중지하려면 관리자 권한으로 `allowed_users`의 해당 행을 삭제합니다. 이미 생성된 사진 링크는 발급 후 최대 5분까지 유효할 수 있습니다.

## Codex 등록

아이폰에서 상단의 **임시보관함** 아이콘을 눌러 인스타그램 링크, 캡처, 메모를 저장하세요. 인스타그램의 공유 메뉴에서 링크를 복사한 다음 임시보관함에서 **붙여넣기 → 임시 저장하기**를 누르면 됩니다. 모아둔 자료를 처리할 때 이 프로젝트에서 “느좋 임시보관함 정리해줘”라고 요청하세요. Codex가 처리 결과를 확인한 항목은 **정리 완료** 탭에 기록됩니다.

프로젝트 폴더에서 Codex 대화를 열고 링크, 텍스트 또는 직접 제공한 사진과 함께 “느좋에 등록해줘”라고 요청합니다. 운영 규칙은 [AGENTS.md](AGENTS.md)에 있습니다.

```sh
python -m venv .venv
# Windows PowerShell
.venv\Scripts\python -m pip install -r scripts/requirements.txt
.venv\Scripts\python scripts/validate_places.py examples/import.example.json
.venv\Scripts\python scripts/check_duplicates.py imports/places.json
.venv\Scripts\python scripts/import_places.py imports/places.json --dry-run
.venv\Scripts\python scripts/import_places.py imports/places.json --report logs/import.json
.venv\Scripts\python scripts/import_places.py imports/places.json --retry logs/import.json --report logs/retry.json
.venv\Scripts\python scripts/update_places.py imports/places.json --dry-run
```

macOS/Linux에서는 `.venv/bin/python`으로 실행합니다. 등록 도구는 본인 계정으로 Auth REST API에 로그인하고, 그 계정의 토큰으로 PostgREST 및 Private Storage를 사용합니다. Dry run은 읽기만 수행합니다. 예제 파일은 검증용 가상 데이터입니다. 실제 등록 파일과 사진은 `imports/`에 저장합니다. 등록 보고서에는 개인 데이터가 있을 수 있으므로 `logs/`를 사용합니다.

명확한 중복은 기존 공간의 NULL 필드나 누락된 여러 출처·메뉴·추천 태그만 보완합니다. 애매한 후보나 휴지통의 동일 공간은 검토 대상으로 남깁니다. 업로드나 여러 관련 테이블 기록 도중 실패하면 일부 작업이 반영될 수 있습니다. 실패 보고서로 재시도하세요. 같은 계정에서 연속 실행하는 것을 권장합니다.

## 데이터 관리

공간 카드나 리스트의 휴지통 아이콘, 또는 상세 화면의 **삭제** 버튼으로 공간을 휴지통에 보낼 수 있습니다. **설정 → 휴지통**에서 복구하거나, 공간과 함께 저장된 사진 및 방문 기록을 영구 삭제할 수 있습니다.

CSV에는 공간과 연결된 방문·출처·태그·메뉴 및 컬렉션을 함께 내보냅니다. JSON 백업에는 사진 원본과 썸네일도 포함되므로 개인 폴더에 보관합니다. 가져오기는 같은 계정의 백업을 ID 기준으로 병합합니다. 가져오기 도중 연결이 끊기면 같은 파일을 다시 실행할 수 있습니다. 타 계정으로 사진을 옮기는 기능은 포함되어 있지 않습니다.

지도 보기에서는 좌표가 저장된 공간을 선택해 OpenStreetMap에서 확인합니다. 좌표가 없는 공간은 지도 검색 링크를 사용합니다. 자동 지오코딩은 수행하지 않습니다. 위치가 있는 항목의 지도 표시를 열면 해당 좌표가 지도 제공자에게 전달됩니다.

로컬 데모 사진은 Unsplash에서 제공하는 음식과 공간 예시 이미지입니다. [Unsplash](https://unsplash.com/)

