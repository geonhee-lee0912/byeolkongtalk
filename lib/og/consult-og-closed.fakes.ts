// consult-og-closed.test.ts 전용 가짜 — @/lib/supabase 자리에 들어간다(테스트의 resolve 훅).
// 공유 그림이 리딩·대화를 읽으려 하면 그 횟수가 남는다.

export const state = { reads: 0 };

export function getServiceSupabase() {
  return {
    from() {
      state.reads++;
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: null, error: null }),
        order: async () => ({ data: [], error: null }),
      };
      return q;
    },
  };
}
