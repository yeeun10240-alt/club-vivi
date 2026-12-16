# CLUB VIVI — Cloudflare Pages 배포 파일

## 구성
- `index.html` : 반응형 블랙 & 골드 클럽 홈페이지
- `assets/woo-taewon.webp` : 우태원 프로필에만 사용되는 업로드 이미지
- `functions/api/[[path]].js` : 게시글/답변 API — 작성·수정·삭제 (Cloudflare Pages Functions)
- `schema.sql` : D1 테이블 생성 SQL (새로 만들 때)
- `migration_edit_delete.sql` : 수정/삭제 기능 추가 전에 이미 만든 D1에서 한 번만 실행하는 SQL

## Cloudflare Pages 배포
1. 이 폴더 전체를 GitHub 저장소에 올립니다.
2. Cloudflare 대시보드에서 **Workers & Pages → Create → Pages → Connect to Git**으로 저장소를 연결합니다.
3. 프레임워크는 **None**, Build command는 비워두고, Build output directory는 `/`로 설정합니다.
4. Pages 프로젝트의 **Settings → Functions → D1 database bindings**에서 변수 이름을 `DB`로 하여 D1 데이터베이스를 연결합니다.
5. D1 데이터베이스를 만든 뒤 아래 SQL을 실행합니다. `schema.sql` 내용을 D1 콘솔의 Query에 붙여넣고 실행하면 됩니다.
6. 재배포 후 게시판에서 글/답변 등록을 확인합니다.

## 로컬 미리보기
`index.html`을 직접 열면 게시판 글과 답변은 해당 브라우저의 localStorage에만 임시 저장됩니다. 다른 기기/방문자와 공유되지 않습니다. Cloudflare Pages에 배포하고 D1 바인딩까지 완료하면 게시글과 답변이 서버에 저장되어 방문자 모두에게 공유됩니다.

## 중요한 운영 안내
- 현재 게시판은 공개 작성 방식이며 로그인/작성자 인증, 수정·삭제, 신고, 스팸 차단은 포함하지 않았습니다. 누구나 임의의 표시 이름으로 글과 답변을 남길 수 있습니다.
- 실제 공개 운영 전에는 Cloudflare Turnstile, 작성 빈도 제한, 관리자 인증 및 신고/삭제 기능을 추가하는 것을 권장합니다.
- 메인 클럽 내부 사진은 Unsplash 원격 이미지를 사용하므로 인터넷 연결이 필요합니다. 이미지 주소가 변경되면 `index.html`의 `.hero:before` 배경 URL을 교체하세요.
- 사원 정보는 요청에 따라 만든 데모용 가상 프로필입니다. 우태원 외 11명은 모두 성인으로 설정했습니다.


## 게시글·답변 수정/삭제 (비밀번호 방식)
- 글이나 답변을 쓸 때 **비밀번호(4~30자)**를 정하고, 수정·삭제할 때 같은 비밀번호를 입력합니다. 비밀번호는 서버에 해시(PBKDF2)로만 저장되며 복구할 수 없습니다.
- **이미 D1에 테이블이 있는 경우**: D1 콘솔에서 `migration_edit_delete.sql`을 한 번 실행하세요. 새로 만드는 경우에는 `schema.sql`만 실행하면 됩니다.
- **관리자 비밀번호(선택)**: Pages 프로젝트 **Settings → Variables and Secrets**에서 `ADMIN_PASSWORD`를 추가하면, 그 비밀번호로 모든 글/답변을 수정·삭제할 수 있습니다. 비밀번호가 없는 예전 글은 관리자만 삭제할 수 있습니다. 설정 후 재배포하세요.
- 비밀번호 입력 횟수 제한(무차별 대입 방어)은 포함하지 않았습니다. 공개 운영 전에는 Cloudflare의 Rate Limiting/Turnstile 적용을 권장합니다.
