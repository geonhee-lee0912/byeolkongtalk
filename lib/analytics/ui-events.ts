// UI 이벤트 계측 — 이벤트 이름 allowlist(서버·클라 공용 원천) + 클라 전송 헬퍼.
//
// 왜 별도 파일인가: allowlist 를 라우트(app/api/event)와 호출처가 같은 원천으로 봐야 한다.
// Next 는 route.ts 의 export 를 검사하므로 상수를 거기 둘 수 없다.
//
// ⚠️ /api/pv 재사용 금지 — pv 는 normalizePath 로 라우트 표를 만들기 때문에 가짜 경로를
//    넣으면 /admin/traffic 이 오염된다 (supabase/migrations/20260731070000_ui_events.sql 참조).

/**
 * 서버가 받아들이는 이벤트 이름. 오타가 조용히 새 버킷을 만들어 아무도 집계하지 않는 일을 막는다.
 * 값을 추가할 때 마이그레이션은 필요 없다(테이블의 event 는 자유 문자열) — 여기만 늘리면 된다.
 */
export const UI_EVENTS = [
  /** 출구 칩(✨ 결과 카드 보기) 노출 — 리딩당 1회 */
  "exit_chip_shown",
  /** 출구 칩 탭 */
  "exit_chip_clicked",
  /** 타로 대화 화면 하단 '대화 마무리하고 결과 보기' 링크 탭. meta:{surface:"tarot", turns} — 2026-11-28~ */
  "finish_link_clicked",
  /** 사주 운세 탭 카테고리 칩 선택 — meta.category 에 love_relation|timing|free */
  "fortune_chip_clicked",
  /** 홈 히어로 캐러셀 배너 클릭 — meta.slot 에 카드 id(intro|charge|gonghap|sim|survey|pass) */
  "banner_clicked",
  /** 웹 '앱 받기' 누름(홈 띠·타로 결과·운세 리포트 결과). meta:{slot: web_home|web_tarot_result|web_fortune_result, os: ios|android}
   *  어드민 대시보드 '앱 받기 누른 사람'(admin_app_install_clicks)의 원천 — 2026-12-14~ */
  "app_install_clicked",
  /** 친구 초대 공유 버튼 누름. meta:{method: copy|kakao|device, surface: mypage|invite_self}
   *  친구 초대 어드민 '공유 누른 사람'(admin_referral_*)의 원천 — 2026-12-19~ */
  "invite_share_clicked",
  /** 쇼츠 안내 페이지(/shorts) 칸 누름. meta:{category} — 주간 보고 쇼츠 칸별 표의 원천. 2026-12-19~ */
  "shorts_tile_clicked",
  /** 별자리 초대 링크 복사(초대 발신) — meta.shareId */
  "byeoljari_invite_clicked",
  /** 사주 MBTI 퍼널 — intro 시작(quiz 진입) */
  "saju_mbti_started",
  /** 사주 MBTI — 문항 완료→생일 단계 진입(단계 이탈 분리) */
  "saju_mbti_birth",
  /** 사주 MBTI — 결과 산출 완료. meta:{palja,self,band,element} (비-PII) */
  "saju_mbti_completed",
  /** 사주 MBTI — 공유 발신. meta:{palja, via:"native"|"copy"} */
  "saju_mbti_shared",
  /** 사주 MBTI — 친구가 공유 결과 도착(티저 마운트). meta:{fromPalja} */
  "saju_mbti_shared_view",
  /** 사주 MBTI — 친구가 "나도 해보기". meta:{fromPalja} */
  "saju_mbti_retry",
  /** 결제 퍼널 — 잔액 부족 확인 모달 노출(StarConfirmModal insufficient — balance < cost, 마운트당 1회).
   *  meta:{cost, balance, surface}
   *  🔴 **2026-10-04 부터 Meta CAPI `AddToCart` 의 원천**(lib/analytics/recharge-source.ts `rechargeCapiEventId`).
   *     이전 원천이던 "그 자리 충전 시트 열림"(recharge_sheet_opened, source≠shop)은 실발화가 하루 1~2건이라
   *     Meta 학습 요건(주 50건)에 턱없이 못 미쳤다 — 그 한 단계 앞인 "잔액 부족을 눈으로 본 순간"으로 당긴다
   *     (기대 주 60~100건). 같은 유저·같은 날이면 시트 열림과 **같은 eventId** 라 Meta 엔 1건이다.
   *  🔴 단 surface `byeolmaru_subscribe`(별마루 구독)는 2026-10-11 부터 AddToCart 에서 뺀다(타로 광고 신호 — 사용자 결정).
   *     이벤트 자체는 그대로 쌓인다 — 빠지는 건 Meta 전송뿐이다.
   *  surface 는 RECHARGE_SOURCE 값과 맞춘다(tarot_draw·fortune_purchase·compat·tarot_report·byeolmaru_subscribe) — 시트 source 와
   *     같은 키로 "모달 노출 → 시트 열림" 전환을 지면별로 잇기 위해서다. 시트 없이 /shop 으로 보내는 지면
   *     (relationship_skill·sim·sim_suggest)은 고유 값. byeolmaru_subscribe 는 2026-10-11 부터 그 자리 시트를 연다(그 전엔 /shop). */
  "paywall_shown",
  /** 결제 퍼널 — 충전 시트/샵 열림. meta:{source, need, balance?} — need=하려는 것의 가격(모르면 null), balance=시트에 넘어온 잔액(샵은 없음). 2026-10-05~ */
  "recharge_sheet_opened",
  /** 결제 퍼널 — 패키지 선택(유저 탭). meta:{source, packageId} */
  "recharge_package_selected",
  /** 결제 퍼널 — 결제 시작(토스 호출 직전). meta:{source, packageId, amountWon} */
  "recharge_payment_started",
  /** 결과 화면 CTA 클릭. meta:{cta:"continue"|"new"|"cross_sell", product?}
   *  ("first_charge" 는 2026-09-29 첫충전 배너 제거로 더는 방출되지 않는다 — 과거 데이터엔 남아 있다) */
  "result_cta_clicked",
  /** 별마루 — 날짜 셀 클릭. meta:{offset:오늘 기준 일수 차이(과거 음수), tone:"good"|"normal"|"caution",
   *  subjectKind:"me"|"pair"(나/우리 축 — offset≠0 비율 관문의 사후 필터링에 필요),
   *  surface:"grid"}
   *  🔴 subjectKind 도 surface 와 같은 정도로 상수다 — 이 이벤트의 유일한 발화처(CalendarGrid.tsx)를
   *     부르는 두 호출부(ByeolmaruHub.tsx) 모두 subjectKind 를 안 넘겨 항상 기본값 "me" 다
   *     ("pair" 는 2026-09-24 우리 탭 격자 제거로 사멸).
   *  🔴 surface 값은 2026-09-26 부터 "grid" 하나뿐이다 — 스트립 삭제로 다른 값을 낼 지면이 없다.
   *  이 필드는 원래 P6-3 배포 때 두 지면(스트립·격자)을 가르려고 추가됐다 — 스펙 §10 의 첫
   *     관문("한 달 조망이 필요한가")을 격자를 펼친 수가 아니라 **격자에서 실제로 날짜를 고른
   *     수**로 답하려면 그 분해가 이 필드 하나에 달려 있었다.
   *  ⚠️ 이 이벤트의 **구성**은 두 번 꺾였다 — P6-3 배포일(격자 기본 접힘 + 스트립 신설)과
   *     스트립 삭제일(2026-09-26, 격자 상시 펼침) 사이 추세선은 이름이 같아도 단절이니
   *     행동 변화로 오독하지 말 것. */
  "byeolmaru_day_selected",
  /** 별마루 — 날짜 상세(/byeolmaru/day)에서 탭을 바꿨다. meta:{from,to,offset}
   *  🔴 **2단계 통합의 성패를 재는 유일한 지표다.** 없으면 "날짜 상세까지 온 사람이 다른 탭으로
   *     얼마나 넘어가나"를 영영 못 읽고, 그러면 통합이 실패해도 알 수가 없다.
   *  `offset` = 오늘로부터의 일수(과거 음수) — 과거 날짜에서의 이동과 오늘에서의 이동을 가른다.
   *  ⚠️ 판독: `byeolmaru_free_item_clicked(item=…)` 는 **안 줄어든다**(목록 3행이 그대로 찍는다).
   *     바뀌는 건 도달 경로가 둘이 된다는 것 — 예전엔 타로·우리로 가려면 화면을 나가야 했는데
   *     이제 탭 전환이라는 길이 생겼다. 타로·우리 **도달 총량**은 free_item_clicked 와 이
   *     이벤트(to=…)를 **합쳐** 읽어야 하고, free_item_clicked 단독 추세를 도달로 오독하지 말 것. */
  "byeolmaru_day_tab_changed",
  /** 별마루 — 우리 사이·시뮬 슬롯 클릭(→/relationship 유출)
   *  🔴 **2026-09-24 부터 영구 0** — 발화처였던 PartnerSlot.tsx 를 삭제했다. 그 카드는 이미
   *     2026-09-05(별마루 3a)에 화면에서 빠져 파일만 남아 있었고, 우리 오늘이 별마루 안에서
   *     자립한 지금은 /relationship 으로 내보낼 이유가 없다.
   *     상수는 과거 판독용으로 남긴다(gate_dismissed·watch_limit 과 같은 관행). */
  "byeolmaru_slot_clicked",
  /** 별마루 — 사주 프로필 없어 캘린더를 못 그린 진입(퍼널 이탈 지점) */
  "byeolmaru_no_profile",
  /** 별마루 — 비로그인 진입(하단탭에서 눌렀으나 세션 없음) */
  "byeolmaru_need_login",
  /** 별마루 — 페이월 미끼 노출(슬롯 노출마다 1회 — slot 이 바뀌면 같은 마운트에서도 다시 찍힌다).
   *  meta:{slot:"saju_report"|"woori_30d"|"tarot_rich", surface:"bait_card"|"cut"}
   *  🔴 surface 없이는 P6-4 의 핵심 가설("절단선이 별도 미끼 카드보다 파는가")을 영영 못 읽는다.
   *     `saju_report` 는 허브 나 탭(미끼 카드)과 사주 상세(절단선)가 **같은 slot 값**을 쓰기 때문이다 —
   *     그 분해가 이 필드 하나에 달려 있다. 자리가 아니라 **형태**를 가른다(자리는 slot 이 이미 안다):
   *     bait_card=PremiumBlock · cut=PaywallCut 에 하드코딩이라 호출부 prop 은 없다.
   *  ⚠️ P6-4 배선일에 이 값의 **수준이 뛴다**(사주 상세·타로). PaywallCut 이 그 두 자리에서
   *     PremiumBlock 을 대체하며 접기를 없앴는데, PremiumBlock 은 `!dismissed` 조건으로 그날 접은
   *     유저의 재방문을 분모에서 뺐다. 이건 스펙 §13 "어느 미끼가 파는가"의 **분모**라 전환율이
   *     떨어진 것처럼 보인다. surface 로 갈라 봐도 배선일을 사이에 둔 **수준 비교는 금물**이다
   *     (형태가 갈릴 뿐 접힘 억제가 돌아오지는 않는다) — 행동 변화로 오독하지 말 것.
   *  🔴 2026-09-24 이후 **미끼 카드(PremiumBlock)는 서비스에 없다** — 허브는 그 블록을
   *     통째로 지웠고(판매는 상세 절단선이 맡는다) 우리 오늘은 PaywallCut 으로 바뀜다.
   *     그래서 `surface` 는 그날 이후 사실상 항상 "cut" 이고, "bait_card" 는 과거 데이터에만
   *     남는다. **절단선 vs 미끼 카드 비교는 끝난 실험이다** — 별마루가 prod 에 나간 적이
   *     없어 표본이 0 인 채로 닫혔다(재개하려면 미끼 카드를 되살려야 한다).
   *  🔴 같은 날 `saju_report` 의 허브분 노출이 사라져 그 slot 은 **상세 하나로** 줄어든다.
   *  ⚠️ 2026-09-21(허브 1인칭 정리) 경계에서 **`woori_30d` 가 아래로 내려앉는다** — 허브 인연 칩이
   *     사라져 노출 면이 "허브 + 우리 오늘 화면" 둘에서 **우리 오늘 하나**로 줄었다. 반대로 진입이
   *     칩 1탭에서 무료 목록 행으로 바뀌었으니 도달 자체도 달라진다. 이 경계를 사이에 둔
   *     `woori_30d` 수준 비교는 금물이고, 앞뒤를 볼 땐 `byeolmaru_free_item_clicked`
   *     (meta.item="woori")를 분모로 같이 읽을 것. */
  "byeolmaru_gate_shown",
  /** 별마루 — 페이월 미끼 닫기(당일 접힘).
   *  meta:{slot:"saju_report"|"woori_30d"|"tarot_rich", surface:"bait_card"}
   *  🔴 **2026-09-24 부터 이 이벤트는 어느 slot 에서도 안 찍힐다 — 영구히 0.**
   *     접기는 PremiumBlock 에만 있었고 그 컴포넌트가 삭제됐다(PaywallCut 은 리포트 본문의
   *     가려진 부분이라 접으면 그 자리가 통째로 빈다). 상수는 과거 데이터 판독을 위해 남긴다.
   *  ⚠️ P6-4 배선일에 꺾인다(PaywallCut 에는 접기가 없다). slot 별로 다르다:
   *     `tarot_rich` 는 **영구히 0**(그 자리의 유일한 소스가 PaywallCut 이 된다) /
   *     `saju_report` 는 0 이 아니라 **허브 나 탭분만 남아 내려앉는다**(사주 상세가 PaywallCut 으로
   *     바뀐다 — 허브/상세 분해는 위 gate_shown 의 surface 가 한다) /
   *     `woori_30d` 도 2026-09-24 부터 0(그 자리도 PaywallCut 이 됐다). 추세선 단절이니 행동 변화로 오독하지 말 것. */
  "byeolmaru_gate_dismissed",
  /** 별마루 — 3일 무료 체험 시작 클릭. meta:{slot?}
   *  ⚠️ 2026-10-11(체험 중 구독 노출) 코드부터 진행 중 잠금이 걸려 연타가 한 번만 찍힌다 — events 수가 줄고
   *     실인원은 그대로다. **배포 전후 events 수 비교 금지**(예전 어드민 events 열이 ~3배 부풀었던 원인이 이 연타다). */
  "byeolmaru_trial_started",
  /** 별마루 — 구독 CTA 클릭(확인창 열림). meta:{slot?, surface, phase}
   *  surface = 선택지가 그려진 자리 "cut"(절단선)|"report_end"(체험 중 리포트 끝 넛지)|"banner"(허브 배너)|"kept_report"(받은 글 아래 안내)
   *  phase = 누른 순간의 단계 "pre_trial"|"trial"|"post_trial"(lib/byeolmaru/subscribe-offer.ts subscribePhase)
   *  ⚠️ surface·phase 는 2026-10-11 코드부터 — 그 전 행엔 없다(그때는 전부 체험 후, slot 없음 = 배너).
   *  충전하고 돌아와 자동으로 다시 열린 확인창은 클릭이 아니라 여기 안 찍힌다(완료·실패의 resumed 로 본다). */
  "byeolmaru_subscribe_clicked",
  /** 별마루 — 구독 결제 완료. meta:{stars, surface, phase, days, slot?, resumed?}
   *  resumed=true = 충전하고 돌아와 자동으로 다시 열린 확인창에서 산 것. surface·phase·resumed 는 2026-10-11 코드부터.
   *  🔴 phase·days 는 2026-10-12 코드부터 **서버가 판정한 값**(구독 라우트 응답 — 그 전 phase 는 확인창을 연 순간 화면이 안
   *     단계였다). clicked 의 phase(화면 기준)와 다를 수 있다. 실제 일수는 phase 가 정한다(체험 전 33 · 체험 중 30+남은 체험 ·
   *     체험 후 30) — 구독 행의 expires_at 이 정본. */
  "byeolmaru_subscribe_completed",
  /** 별마루 — 구독 선택지가 그려졌다(components/byeolmaru/SubscribeOfferShown, 마운트당 1회). meta:{surface, phase, slot?}
   *  = byeolmaru_subscribe_clicked 의 분모. 자리·단계 조합(2026-10-11~):
   *    cut·pre_trial(체험 전 절단선 '바로 구독' 링크) · report_end·trial(체험 중 리포트 끝 넛지) ·
   *    banner|cut|kept_report·post_trial(체험 후 — 예전부터 있던 구독 버튼).
   *  🔴 byeolmaru_gate_shown 과 다르다 — 그쪽은 절단선 '형태' 노출(체험 버튼만 있어도 센다)이고 추세 잇기용으로 그대로 둔다.
   *  ⚠️ 과거 데이터엔 없다 — 2026-10-11 이전의 체험 후 노출은 gate_shown(slot)으로만 근사된다(배너·받은 글 안내는 0). */
  "byeolmaru_subscribe_offer_shown",
  /** 별마루 — 구독 실패(확인을 눌렀는데 안 됨). meta:{status, surface, phase, slot?, resumed?}
   *  status = 402(잔액 부족 → 그 자리 충전 시트가 열린다 · 고장 아님) | 409(이미 구독 중 — 낡은 화면의 버튼을 서버가
   *  차감 없이 막았다 · 고장 아님, 2026-10-12~) | 500(구매 실패 — 서버가 error_logs 에 남긴다) |
   *  그 밖의 HTTP 숫자(401 등) | "network"(연결 끊김) | "timeout"(15초 무응답 — 클라가 끊었다, 2026-10-12~).
   *  network·timeout 은 결과를 모른다(서버엔 반영됐을 수 있다) — 그래서 뒤이어 화면을 다시 읽는다. 2026-10-11~ */
  "byeolmaru_subscribe_failed",
  /** 별마루 우리오늘 — 칩에서 상대 선택. meta:{}
   *  🔴 2026-09-21 경계에서 **뜻이 좁아진다.** 이전엔 허브 달력 판의 인연 칩 + 우리 오늘 화면의
   *     토글 둘이 찍어 사실상 "우리 오늘 도달"이었다. 허브 칩이 사라진 뒤로는 우리 오늘 화면에서
   *     **상대를 손으로 바꾼 것**만 남는다 — 상대가 1명인 사람은 자동 선택으로 열리므로 이 이벤트가
   *     아예 안 찍힌다. 도달은 `byeolmaru_free_item_clicked`(meta.item="woori")로 옮겨 읽을 것.
   *  🔴 **2026-09-24 부터 영구 0** — 상대가 한 명이 되어 고를 대상이 없어졌다(칩 삭제).
   *     상수는 과거 데이터 판독을 위해 남긴다. */
  "byeolmaru_partner_selected",
  /** 별마루 우리오늘 — 상대 설정 성공. meta:{via:"pick"|"register"}
   *  🔴 2026-09-24 부터 뜻이 "담기"에서 **"교체"** 로 바뀐다(상대가 한 명). 경계 앞뒤로 같은
   *     이벤트지만 앞은 "N번째 추가", 뒤는 "지금 상대를 이 사람으로"다 — 누적으로 세지 말 것. */
  "byeolmaru_watch_add",
  /** 별마루 우리오늘 — 무료 슬롯 초과로 5별 확인창 도달. meta:{cost}
   *  🔴 **2026-09-24 부터 영구 0** — 슬롯·과금(2무료+5별)을 없앴다. 교체는 무료고, 원가는
   *     교체가 아니라 생성에서 막는다(PAIR_REPORT_DAILY_LIMIT). 상수는 과거 판독용으로 남긴다.
   *     🔴 dev·prod 통틀어 실제 발화 **0건**이었다 — 지우는 비용이 애초에 0이었다는 기록. */
  "byeolmaru_watch_limit",
  /** 별마루 우리오늘 — 추가 상대 5별 결제 완료. meta:{stars}
   *  🔴 **2026-09-24 부터 영구 0**(위와 같은 이유). 발화 이력 0건. */
  "byeolmaru_watch_purchase",
  /** 별마루 우리오늘 — 담기 모달에서 관계칩 선택(pick·register 공통). meta:{status} */
  "byeolmaru_watch_status_set",
  /** 별마루 우리오늘 — 락 티저 CTA로 체험/구독 개시. meta:{action:"trial"|"subscribe"} */
  "byeolmaru_subscribe_from_woori",
  /** 별마루 — 비로그인 게스트 구경 그리드 카드 클릭. meta:{card(안정 key), gated} */
  "byeolmaru_guest_peek_clicked",
  /** 별마루 — 오늘 타로·오늘 사주 카톡 공유 버튼 클릭. meta:{kind:"tarot"|"saju"} */
  "byeolmaru_share_clicked",
  /** 별마루 — 무료 목록 5종 행 클릭.
   *  meta:{item:"saju_today"|"tarot"|"woori"|"mbti"|"byeoljari"}
   *  (saju_today 는 P6-3 에서 합류 — 오늘 사주가 달력 안 히어로 타일에서 목록으로 내려왔다)
   *  🔴 `woori` 는 2026-09-21 합류 — 허브 달력을 1인칭 전용으로 정리하면서 우리 오늘의 진입이
   *     달력 판 상단 인연 칩에서 이 목록 행으로 내려왔다. 그래서 이 값은 신규 항목이 아니라
   *     **옮겨온 진입점**이다: 이전엔 `byeolmaru_partner_selected` 가 그 도달을 재고 있었으니
   *     우리 오늘 도달 추세를 이을 때 경계 앞은 그 이벤트, 뒤는 이 값으로 읽어야 한다. */
  "byeolmaru_free_item_clicked",
  /** 홈 우리 사이(연애 상담) 진입 카드 클릭 — 구 궁합 슬롯 대체(계측 부재 반복 방지) */
  "home_relationship_clicked",
  /** 홈 별마루 진입 카드 클릭 — 하단탭·크로스셀과 갈라 보려고 따로 둔다. */
  "home_byeolmaru_clicked",
  /** 고민 적기 예시 버튼 — 연도 고민에서만 뜬다. meta:{tag:"new_year", index}(스펙 2026-12-06-홈-1단계-2027년-고민 §5) */
  "concern_example_clicked",
  /** 홈 사주 카드 클릭. meta:{type: 상품 꼬리표, section:"year"|"picks"}(스펙 2026-12-06-홈-1단계-2027년-고민 §6) */
  "home_saju_clicked",
  /** 홈 '사주로도 볼 수 있어' 전체 보기 클릭 */
  "home_saju_all_clicked",
  /** 고민 상담 탭 '사주로 고민 털어놓기' 칸 클릭. meta:{concern: love|partner|work|year|free} */
  "home_saju_talk_clicked",
  /** 하단 탭 클릭. meta:{tab, from_path}(스펙 2026-12-06-홈-1단계-2027년-고민 §6) */
  "tab_clicked",
  /** 홈 블록이 뷰포트에 들어온 순간 1회. meta:{block}
   *  홈은 스크롤 깊이를 안 재서, 아래쪽 블록의 저조한 클릭이 **노출 부족인지 매력 부족인지**
   *  구분할 수 없었다(2026-10-02 자리 선정 때 추측에 기댄 원인). 이 이벤트와 클릭을 나눠 읽을 것 —
   *  `도달 대비 클릭`이 진짜 전환율이고, `홈 UV 대비 클릭`은 두 요인이 섞인 값이다. */
  "home_block_reached",
  /** 별마루 — 스트립의 안 온 날(흐린 칸) 탭. meta:{offset, subjectKind}
   *  🔴 **2026-09-26 부터 영구 0** — 스트립 삭제. 이 이벤트가 재려던 질문("앞으로 3일이 체험
   *     전환을 만드는가")은 별마루가 prod 에 안 나가 표본 0 인 채로 끝났다. 상수는 남긴다 —
   *     이 이름이 다른 뜻으로 재사용되면 과거 로그와 뒤섞인다. */
  "byeolmaru_strip_future_tapped",
  /** 별마루 — 월간 격자 펼침/접힘. meta:{open}
   *  🔴 **2026-09-26 부터 영구 0** — 접이식 래퍼(MonthGridSection) 삭제(격자는 이제 항상 펼침).
   *     이 이벤트가 재려던 질문("한 달 조망이 필요한가")도 같은 날 같은 이유로 표본 0 인 채로
   *     끝났다. 상수는 남긴다 — 접이식을 되살리면 같은 축을 그대로 잇는다. */
  "byeolmaru_month_grid_toggled",
  /** 상품 설명 페이지 — 히어로 CTA 탭(설명을 건너뛰고 구매로 점프). meta:{type} */
  "fortune_landing_cta_clicked",
  /** 상품 설명 페이지 — 구매 모듈이 화면에 들어옴(설명을 읽고 내려옴). meta:{type}
   *  🔴 위 둘을 합쳐 재면 "설명이 일을 했나"를 영영 못 본다. 반드시 따로 읽을 것. */
  "fortune_landing_purchase_reached",
  /** 생일 입력 팝업 — 버튼 탭. meta:{surface}
   *  🔴 "열렸다"가 아니라 "눌렀다"다 — 비로그인은 팝업 없이 로그인으로 보내지는데도 찍힌다
   *     (그 몫은 user_id IS NULL 로 대략 가른다). 사주 운세 헤더(fortune_header)는 생일 있는
   *     유저도 "수정"하려고 누르므로, 그 자리의 클릭→저장은 생일 벽 전환율이 아니다.
   *  surface 값은 lib/analytics/birth-prompt-surface.ts 가 단일 원천. */
  "birth_prompt_clicked",
  /** 생일 입력 팝업 — 저장 성공. meta:{surface, created, hadBirth}
   *  🔴 신규 생일 입력 = hadBirth=false 로 셀 것. created(새 primary 행 POST 여부)로 세면
   *     "primary 는 있는데 생일 없음"(/relationship 의 '생일 몰라요' 저장)의 첫 입력이 PATCH 라서
   *     빠진다. created(POST 여부)는 신규 입력을 "내 사주 없음"과 "생일 없는 내 사주"로 가른다 —
   *     fortune_picker 에선 벽 버튼(true)과 목록 안 버튼(false)을, compat_picker·compat_social_picker 에선
   *     "내 생년월일부터" 카드(true)와 칸 아래 안내(false)를 가르는 유일한 값이니 지우지 말 것.
   *     saved 는 저장 성공 때만 찍혀 409 는 여기 안 보인다. */
  "birth_prompt_saved",
  /** 구매 칸(사주 FortuneSajuPicker · 궁합 DualSajuPicker) — 벽 노출. meta:{surface, gate:"login"|"birth", product?}
   *  마운트당 gate 값마다 1회(생일 저장 뒤 목록으로 넘어가면 더 안 찍힌다).
   *  surface 는 birth_prompt_* 와 같은 원천(birth-prompt-surface.ts) — gate="birth" 노출 → birth_prompt_clicked
   *  → birth_prompt_saved(hadBirth=false) 가 같은 키로 이어진다.
   *  product 는 사주 구매 칸에만 있다(FORTUNE_CONFIG type) — ui_events 는 경로를 안 남겨 19상품을 이걸로 가른다.
   *  궁합 두 상품은 surface 값으로 갈린다.
   *  🔴 "생일 없는 내 사주"(목록 안 버튼)는 벽이 아니라 여기 안 찍힌다(pickerGate 가 "list"). */
  "picker_gate_shown",
  /** 구매 칸 — 비로그인 벽의 카카오 버튼 탭. meta:{surface, product?}
   *  분모는 picker_gate_shown(gate="login"). 로그인 완료 여부는 이 이벤트로 알 수 없다. */
  "picker_login_clicked",
  /** 타로톡 인챗 결제 제안 노출 — meta:{product:"clarifier"|"extend", surface:"chat"|"postend"}.
   *  리딩·상품·지면당 1회 (spec 2026-10-04-타로톡-인챗결제-대화길이 §3-7) */
  "inchat_offer_shown",
  /** 타로톡 인챗 결제 제안 탭 — meta:{product, surface} */
  "inchat_offer_clicked",
  /** 지갑(/api/stars/balance) 조회 실패 — 화면이 스위치가 정한 비로그인 그룹(반반 중엔 옛 그룹)·잔액 0 으로 떨어진다.
   *  meta:{status:숫자|"network"|"timeout", source:WalletSource}
   *  (timeout = lib/wallet WALLET_TIMEOUT_MS 안에 못 읽어 끊음 · source = 지갑을 읽은 지면 — 정본은 lib/wallet 의 WalletSource)
   *  🔴 메뉴판 반반 판정의 고장 감시용 — 감시 쿼리의 가격 대조(서버 차감 vs 서버 규칙)는 이 표시 고장을 못 잡는다.
   *     user_id 끝 글자로 그룹을 갈라 센다(spec 2026-10-05-타로톡-메뉴판-별경제 §9).
   *     ui_events 는 경로를 안 남겨 어느 화면의 실패인지는 source 로만 안다: 해로운 지면(tarot_router·tarot_draw·recharge_sheet·shop·continuation_modal)만
   *     "고장"으로 세고, home·reading_end·result 는 알약·카드가 안 뜰 뿐이라 참고용이다 */
  "wallet_fetch_failed",
  /** 타로톡 메뉴판 노출(메뉴판 그룹) — 마운트당 1회. meta:{tag, giftUnused, balance, guest?}
   *  (spec 2026-10-05-타로톡-메뉴판-별경제 §8 · 그룹은 user_id 끝 글자로 SQL 에서 가른다 — §9)
   *  guest=true = 로그인 전 방문자(입구 새 흐름) — 이때 balance·giftUnused 는 표시용 지갑(가입 선물 15별·미사용)이 지어낸 값이다. 회원 이벤트엔 guest 키가 없다 */
  "tarot_menu_viewed",
  /** 메뉴판 상품 탭 — meta:{tag, product, spread, tier, price, balance, guest?}
   *  product = lib/tarot/menu.ts 의 key(예: feelings_deep). 맛보기는 이 탭이 곧 시작이고, 유료는 비교 창이 열린다.
   *  비교 창의 '맛보기부터 해볼래'도 맛보기 선택으로 여기 찍힌다
   *  guest=true = 로그인 전 방문자 — balance 는 표시용 지갑 값이다(위 tarot_menu_viewed 와 같다) */
  "tarot_product_selected",
  /** 비교 창 열림(유료 상품 탭) — meta:{product} */
  "tarot_compare_opened",
  /** 비교 창 '이걸로 볼래' — 가격 동의를 겸한다. meta:{product} */
  "tarot_compare_confirmed",
  /** 맛보기 끝 "이어서 깊게" 노출 — meta:{surface:"reading_end"|"result", deepProduct}. 지면·마운트당 1회, readingId = 맛보기 리딩 */
  "teaser_upsell_shown",
  /** "이어서 깊게" 탭 — meta:{surface, deepProduct} */
  "teaser_upsell_clicked",
  /** 입구 반반(2026-10-25~11-07)은 끝났다 — 판정: 옛 흐름(먼저 로그인) 고정. 새 흐름 코드는 걷어냈고, 아래 이름들은 쌓인 데이터와
   *  판정·감시 SQL(scripts/entry-ab-*.sql)을 읽으려고 남긴다. 지금도 찍히는 건 home_tag_clicked(flow old|member 만, armKnown 없음)·
   *  login_kakao_clicked·login_apple_clicked(surface login_page|start_page)·concern_safety_banner_shown 뿐이다.
   *  아래 설명은 실험 때 기준이다. */
  /** 홈 태그 탭 — meta:{tag, flow:"new"|"old"|"member", armKnown}. 입구 반반(spec 2026-10-11-타로-로그인전-맛보기 §6).
   *  flow = 실제로 탄 흐름(새 흐름 그룹이어도 지갑 응답 전에 누르면 old) — 배정은 anon_id 끝 글자로 SQL 에서 가른다.
   *  armKnown=false = 지갑 응답 전에 눌렀다 — 비로그인(flow old)이면 홈이 그룹을 모른 채 옛 흐름(로그인 먼저)으로 보낸 것이다.
   *  회원도 응답 전에 누르면 false 로 찍히니(flow member) 노출 어긋남은 flow='old' 로 걸러 센다.
   *  입구 반반에서 새 그룹 방문자가 옛 흐름을 타 버리는(새 흐름 쪽 노출이 줄어드는) 경로라 감시 때 센다.
   *  🔴 지갑 조회가 실패한 뒤 누른 건 armKnown=true·flow old 로 찍힌다(실패 폴백이 old) —
   *  노출 어긋남을 셀 땐 wallet_fetch_failed{source:"home"} 와 합쳐 읽을 것 */
  "home_tag_clicked",
  /** 로그인 전 맛보기 — 새로 뽑은 판의 카드 공개. meta:{spread, count} */
  "cards_revealed",
  /** 로그인 창 노출 — meta:{spread, price, short, trigger:"auto"|"reopen"|"fail"}
   *  ⚠️ short = 가격 − 가입 선물(WELCOME_BONUS_STARS, 현재 15), 0 하한 — '신규 회원이 된다고 가정했을 때' 모자란 별이다(실제 잔액이 아니다).
   *     returning_short_shown.meta.short(= 가격 − 실제 잔액)와 이름만 같고 뜻이 다르니 합치지 말 것 */
  "login_sheet_shown",
  /** 카카오 로그인 버튼 탭 — meta:{surface:"login_page"|"draw_sheet", spread?, next?}
   *  login_page = 옛 로그인 화면(/login) — 화면 변화 없이 측정만. '버튼 안 누름 vs 카카오 화면 이탈'을 처음으로 가른다
   *  login_page 에만 next = 로그인 뒤 갈 경로(쿼리·해시를 뗀 경로 부분 · next 가 없으면 "/" · 영숫자·/·_·- 밖이거나 40자를 넘으면 "other") — 어느 로그인 벽에서 눌렀는지 가른다 */
  "login_kakao_clicked",
  /** 애플 로그인 버튼 탭 — meta:{surface:"login_page"|"start_page"|"draw_sheet", spread?, next?}
   *  버튼 노출: 웹=스위치(APPLE_LOGIN_WEB) · iOS 앱=늘 · 안드로이드 앱=숨김(lib/auth/apple-login-flag.ts). iOS 앱에선 앱이 이동을 가로채 네이티브 로그인을 띄운다
   *  ⚠️ start_page 는 짝이 없다 — /start 카카오 버튼엔 login_kakao_clicked 가 없다. 앱/웹은 meta 로 못 가른다 — anon_id 로 page_views.browser_env='app' 과 이어 가른다 */
  "login_apple_clicked",
  /** 로그인 창 '나중에 할래'·바깥 탭·Esc — meta:{spread} */
  "login_sheet_dismissed",
  /** 로그인 실패로 뽑기 화면에 돌아옴 — meta:{reason}(콜백 failRedirect 의 reason)
   *  ⚠️ 화면 진입 순간에 찍히므로 안내를 실제로 보여 주지 못한 경우(저장이 없어 /tarot 로 빠짐 등)도 센다 — 과대 집계다.
   *     안내를 실제로 본 수는 login_sheet_shown{trigger:"fail"} 이니 둘을 같이 읽을 것 */
  "login_fail_shown",
  /** 저장된 판 복원 — meta:{via:"login"|"payment"|"home"|"match", loginFailed?:true}
   *  match = 이어가기 표시 없이 같은 판으로 돌아옴 · loginFailed = 로그인 실패로 돌아온 복원(성공 복귀로 오독하지 말 것) */
  "pending_draw_resumed",
  /** 🔴 고장 신호 — 이어가기 표시로 왔는데 저장된 판이 없다(localStorage 유실·다른 브라우저). meta:{via} */
  "pending_draw_missing",
  /** 다시 온 회원 안내 노출 — 로그인 전 맛보기에서 '가입 선물'을 보고 왔는데 선물이 없고 별이 모자람. meta:{short}
   *  ⚠️ short = 가격 − 실제 잔액. login_sheet_shown.meta.short(= 가격 − 가입 선물 15, 가정값)와 뜻이 다르다 */
  "returning_short_shown",
  /** 고민 쓰기 위기 배너 노출(정규식 확신 high) — meta:{severity, category}. 모두에게(회원·옛 흐름 포함 — 사용자 결정 2026-10-11, 정규식 권장안 뒤) */
  "concern_safety_banner_shown",
  /** 가이드 글에서 이어서 묻기 — meta:{surface:"chip"|"inline"|"sticky"|"position", page:"question"|"card", slug}
   *  로그인 안 한 손님은 이 뒤 /login 으로 간다. 도착은 concern 화면 조회로 따로 읽는다 */
  "guide_ask_clicked",
  /** 가이드 글 아래 "같이 보면 좋은 것" 클릭 — meta:{kind, href, page, slug} */
  "guide_next_clicked",
] as const;

export type UiEvent = (typeof UI_EVENTS)[number];

export function isUiEvent(v: unknown): v is UiEvent {
  return typeof v === "string" && (UI_EVENTS as readonly string[]).includes(v);
}

/** 유저가 실제로 발화한 턴 수. ephemeral(부재·출구 멘트)은 화면 전용이라 제외한다. */
export function countUserTurns(
  messages: readonly { role: string; ephemeral?: boolean }[]
): number {
  return messages.filter((m) => m.role === "user" && !m.ephemeral).length;
}

/**
 * 클라 → /api/event 발사 후 망각(fire-and-forget).
 *
 * 절대 throw 하지 않고 절대 await 하지 않는다 — 계측이 제품 동작(종료 → 결과 화면)을
 * 1ms 도 붙잡으면 안 된다. 오프라인·4xx·네트워크 끊김 전부 무음이고, unhandled rejection
 * 조차 남기지 않는다(콘솔 노이즈가 곧 다음 사람의 오진이 된다).
 *
 * 탭 직후 화면 전환과 경쟁할 수 있어 sendBeacon 우선 + keepalive fetch 폴백
 * (components/analytics/PageViewBeacon 과 동일 관행).
 */
export function trackUiEvent(
  event: UiEvent,
  payload?: { readingId?: string | null; meta?: Record<string, unknown> }
): void {
  if (typeof navigator === "undefined") return;
  try {
    const body = JSON.stringify({
      event,
      readingId: payload?.readingId ?? undefined,
      meta: payload?.meta,
    });
    const blob = new Blob([body], { type: "application/json" });
    // sendBeacon 은 큐가 차면 false 를 준다(예외 아님) → 그때만 fetch 로 재시도
    if (navigator.sendBeacon?.("/api/event", blob)) return;
    void fetch("/api/event", {
      method: "POST",
      body,
      keepalive: true,
      headers: { "Content-Type": "application/json" },
    }).catch(() => {});
  } catch {
    // 계측 실패는 무음
  }
}
