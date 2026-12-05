import tagContent from "@/data/seo/tag-content.json";
import DailyCardDraw from "@/components/seo/DailyCardDraw";
import GuideNext from "@/components/seo/GuideNext";
import { DAILY_CARD_GUIDE } from "@/lib/seo/daily-card";
import { nextForDailyCard } from "@/lib/seo/guide-links";
import { contentMetadata } from "@/lib/seo/metadata";
import { QUESTIONS, buildQuestionJsonLd } from "@/lib/seo/questions";

// '무료타로'·'오늘의타로' 검색에 걸리게 제목·글·FAQ 를 붙인다(12-05 검색 조사). 뽑기 기능은 그대로.
export const metadata = contentMetadata({
  title: "오늘의 무료 타로 — 가입 없이 바로 뽑는 오늘의 타로 카드",
  description:
    "회원가입 없이 바로 뽑는 무료 타로. 오늘의 타로 카드 한 장을 뽑고, 별콩이가 알려 주는 정방향·역방향 읽는 법으로 오늘의 결을 살펴봐.",
  path: "/free/daily-card",
});

const THEMES = tagContent as Record<string, { title: string }>;

export default function DailyCardPage() {
  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildQuestionJsonLd(DAILY_CARD_GUIDE) }} />
      <h1 className="font-display text-22 text-eye-purple text-center">
        오늘의 무료 타로
      </h1>
      <p className="text-13 text-text-light mt-1.5 mb-6 text-center leading-relaxed">
        가입 없이, 하루 한 장 — 오늘 너에게 온 카드의 결을 봐줄게.
      </p>
      <DailyCardDraw />

      <section className="space-y-5 text-14 text-eye-purple/90 leading-relaxed mt-8">
        {DAILY_CARD_GUIDE.sections.map((s) => (
          <div key={s.h}>
            <h2 className="text-15 font-bold text-eye-purple mb-1.5">{s.h}</h2>
            <p className="break-keep">{s.body}</p>
          </div>
        ))}
      </section>

      <section className="mt-8">
        <h2 className="text-15 font-bold text-eye-purple mb-2.5">자주 묻는 질문</h2>
        <div className="flex flex-col gap-2.5">
          {DAILY_CARD_GUIDE.faq.map((f) => (
            <div key={f.q} className="card">
              <p className="text-14 font-bold text-eye-purple break-keep">{f.q}</p>
              <p className="text-13 text-eye-purple/90 mt-1 leading-relaxed break-keep">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <GuideNext items={nextForDailyCard(QUESTIONS, THEMES)} page="free" slug="daily-card" title="고민이 있다면 이어서 보기" />
    </div>
  );
}
