// 대화 글자 효과 — 받은 글을 한 틱에 한 글자씩 보여 준다(사주 대화가 타로 대화처럼 타자 치듯, 사주톡 타로 흐름 12-13).
// [PILLAR:day]·[RECO:x]·[END] 같은 표시는 통째로 넘긴다(그리는 쪽이 지운다 — 글자 하나씩 넘기면 멈춘 듯 보인다).
const MARKER_START = /^\[[A-Z]/;

/** 다음에 보여 줄 글자 수. done = 스트림이 끝났다(닫히지 않은 '['는 표시가 아니었다) */
export function nextTyped(text: string, shown: number, done: boolean): number {
  if (shown >= text.length) return text.length;
  if (text[shown] !== "[") return shown + 1;
  const head = text.slice(shown, shown + 2);
  if (head.length < 2) return done ? shown + 1 : shown;
  if (!MARKER_START.test(head)) return shown + 1;
  const close = text.indexOf("]", shown);
  if (close === -1) return done ? shown + 1 : shown;
  return close + 1;
}
