-- 탈퇴 원장에 '어디서 탈퇴했는지'를 남긴다(운영자 12-14).
-- 왜: 동의 화면의 '가입 취소'와 마이페이지 탈퇴가 같은 기능을 써서 원장만으로는 구분이 안 됐다.
--     어드민 대시보드가 '동의 화면에서 가입 취소한 수'를 따로 센다.
-- 값: mypage(마이페이지 탈퇴) · consent_gate(동의 화면 가입 취소 — 결제 없는 신규 회원만 보이는 버튼)
--     · consent_cleanup(동의 안 한 신규 회원 7일 자동 삭제 크론).
-- 옛 줄은 비워 둔다(null = 이 칸이 생기기 전 탈퇴). 칸만 더하므로 지금 코드의 insert 는 그대로 동작 → 코드보다 먼저 올려도 안전.
-- 롤백: alter table account_withdrawals drop column source;

alter table account_withdrawals
  add column if not exists source text
  constraint account_withdrawals_source_check check (source is null or source in ('mypage', 'consent_gate', 'consent_cleanup'));
