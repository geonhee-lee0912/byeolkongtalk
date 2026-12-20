#!/bin/bash
# 운영 배포 전 점검: scripts/agent/deploy-check.sh [ref, 기본 HEAD] — 절차 전체는 docs/agent/deploy.md
# origin/main 대비 나갈 변경 중 운영자 확인이 필요한 것을 찾는다. 걸리면 exit 1, 점검 자체를 못 하면 exit 2.
ref=${1:-HEAD}
git fetch -q origin main || { echo "중단: origin/main 을 못 받았다"; exit 2; }
# 비교 대상을 못 읽으면 빈 목록으로 '점검 통과'가 나오므로 먼저 막는다
git rev-parse -q --verify "$ref^{commit}" >/dev/null || { echo "중단: '$ref' 를 찾을 수 없다(오타이거나 fetch 안 됨)"; exit 2; }
files=$(git diff --name-only origin/main "$ref") || { echo "중단: origin/main 과 비교하지 못했다"; exit 2; }
echo "나갈 커밋 $(git rev-list --count origin/main.."$ref")개 · 바뀌는 파일 $(printf '%s\n' "$files" | grep -c .)개"
stop=0
report() {
  local hits
  hits=$(printf '%s\n' "$files" | grep -E "$2")
  if [ -n "$hits" ]; then
    stop=1
    echo "[멈춤] $1 ($(printf '%s\n' "$hits" | wc -l)개)"
    printf '%s\n' "$hits" | head -5 | sed 's/^/  /'
  fi
}
report "앱 ① 커밋 — 운영자가 조건 3개를 확인하기 전엔 나가면 안 된다" '^(mobile/|lib/auth/|app/api/auth/app/)|20261012000000_app_auth'
report "DB 마이그레이션 — 사전 검증에 prod DB 가 필요하니 이 배포는 로컬에서" '^supabase/migrations/'
report "vercel.json — 운영 함수 지역이 바뀐다(iad1→icn1), 운영자 확인 필요" '^vercel\.json$'
# 친구 초대 — 파일 이름이 아니라 $ref 의 내용을 본다(처리방침 시행일 자리표시·임시 숫자). 파일이 없으면 빈 내용으로 통과
if git show "$ref":components/legal/PrivacyBody.tsx 2>/dev/null | grep -q '○' \
  || git show "$ref":lib/constants.ts 2>/dev/null | grep -q '운영 배포 전 확정'; then
  stop=1
  echo "[멈춤] 친구 초대 — 처리방침 시행일(○)·임시 숫자가 남아 있다: 운영자가 숫자를 정하고 시행일을 넣은 뒤 배포"
fi
[ "$stop" = 0 ] && echo "점검 통과" || echo "위 목록을 운영자에게 보여 주고 결정을 받을 것"
exit "$stop"
