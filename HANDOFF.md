# 쇼츠 안내 페이지를 시리즈 칸으로

- 마지막 갱신: 2027-01-02 · 자리: 로컬(Claude)
- 목표: `/shorts` 칸을 요일(월~일) 대신 영상 시리즈 8개로 — 연애 시리즈(카드 고르기·있다 vs 없다·태어난 달 연애운·띠 궁합) 위, 사주 시리즈(운세표·조심할 것·재미 사주·재물운) 아래. 요일·'오늘' 표시 빼기
- 지금 상태: 시작
- 다음 할 일: [어디서든] `lib/shorts/tiles.ts`·`components/shorts/ShortsTiles.tsx` 고치기 · 시험·타입·빌드 · [로컬에서] 폰·PC·앱 모양 찍기 · PR(base dev)
- 확인 못 한 것: 없음
- 건드리면 안 되는 것: 칸 누름 기록의 분류 이름(`shorts_tile_clicked` meta.category) — 주간 보고가 이 이름으로 센다. 남기는 칸(pick_card·compat·year_table·fact_bomb·fun)은 이름 유지
