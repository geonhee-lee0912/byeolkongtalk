"use client";

// 사주톡 대화 — 별콩이가 [PILLAR:키] 로 짚은 기둥을 말풍선 위 작은 사주판으로 밝혀 보인다.
// partner_day 는 상대 판의 일주. 세운·대운은 한 기둥이 아니라 흐름이라 판 대신 이름표만.
import SajuBoard from "@/components/saju/SajuBoard";
import type { SajuResult } from "@/lib/saju/calc";
import type { PillarKey } from "@/lib/saju/talk/material";

const FLOW_LABEL: Partial<Record<PillarKey, string>> = {
  luck_year: "올해·내년 흐름을 같이 보는 중",
  luck_daeun: "10년 단위 큰 흐름을 같이 보는 중",
};

export default function PillarCallout({
  pillar,
  saju,
  partnerSaju,
  partnerName,
}: {
  pillar: PillarKey;
  saju: SajuResult;
  partnerSaju: SajuResult | null;
  partnerName?: string;
}) {
  const flow = FLOW_LABEL[pillar];
  if (flow) {
    return (
      <div className="mb-2">
        <span className="inline-block rounded-full bg-lilac-soft px-3 py-1 text-12 font-bold text-eye-purple">{flow}</span>
      </div>
    );
  }
  const isPartner = pillar === "partner_day";
  const board = isPartner ? partnerSaju : saju;
  if (!board) return null;
  return (
    // 판은 화면 가운데에(운영자 12-13 — 왼쪽에 붙어 말풍선과 어긋나 보였다)
    <div className="mb-2 mx-auto max-w-[92%]">
      <div className="card p-3">
        {isPartner && <p className="text-11 text-text-light text-center mb-2">{partnerName ? `${partnerName}의 사주` : "그 사람 사주"}</p>}
        <SajuBoard saju={board} compact highlight={pillar} blankUnknownHour />
      </div>
    </div>
  );
}
