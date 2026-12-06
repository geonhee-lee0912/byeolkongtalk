import Image from "next/image";
import { contentMetadata } from "@/lib/seo/metadata";
import { buildQuestionJsonLd } from "@/lib/seo/questions";
import Crumbs from "@/components/seo/Crumbs";
import FaqList from "@/components/seo/FaqList";
import TarotTalkTopics from "@/components/seo/TarotTalkTopics";

// 타로톡 소개(운영자 12-06) — 검색으로 온 손님이 타로톡이 뭔지 알고 바로 고민을 고르는 입구.
// 메뉴·첫 화면에서는 잇지 않는다(이미 쓰는 손님·앱 손님 길은 그대로). 가이드 첫 화면 '타로 길잡이'에서만 잇는다.
export const metadata = contentMetadata({
  title: "타로톡 — 채팅으로 보는 AI 타로 상담",
  description:
    "고민을 고르고 적으면 별콩이가 카드를 펼쳐 읽어 줘. 연애·재회·일·사람 관계 고민을 1장부터 7장 배열로 보고, 읽어 준 뒤에도 대화로 이어서 물어볼 수 있어.",
  path: "/guide/tarot-talk",
});

const CHIPS = ["카드 직접 뽑기", "1~7장 배열", "이어서 묻기"];

const STEPS = [
  "위에서 고민 고르기",
  "고민 적기",
  "배열 고르고 카드 직접 뽑기",
  "별콩이가 읽어 주고, 궁금한 건 대화로 더 묻기",
];

const FAQ = [
  { q: "어떤 고민을 물어봐도 돼?", a: "연애·재회·짝사랑부터 일·진로·사람 관계까지, 마음에 걸리는 건 뭐든 적어도 돼." },
  { q: "카드는 누가 뽑아?", a: "네가 직접 골라. 별콩이는 나온 카드를 네가 적은 고민에 맞춰 읽어 줘." },
  { q: "AI가 읽어 주는 거야?", a: "응, 별콩이는 AI야. 카드 뜻과 네 고민을 같이 놓고 읽어 줘." },
  { q: "카드는 몇 장으로 봐?", a: "한 장으로 가볍게 보는 것부터 7장 배열까지 있어. 고민에 맞는 배열을 고르면 돼." },
  { q: "읽어 준 뒤에 더 물어볼 수 있어?", a: "응, 리딩이 끝나도 그 자리에서 대화로 이어서 물어볼 수 있어." },
];

export default function TarotTalkPage() {
  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildQuestionJsonLd({ faq: FAQ }) }} />
      <Crumbs items={[{ href: "/guide", label: "별콩이의 타로 보는 법" }]} current="타로톡 소개" />

      {/* 첫 화면 배너와 같은 크기 — 높이 200에 가로 꽉(운영자 12-06). 그림은 채팅 타로 장면(운영자 12-06 후보 2) */}
      <div className="relative w-full overflow-hidden rounded-2xl bg-lilac-soft" style={{ height: 200 }}>
        <Image
          src="/guide-tarot-talk-hero.webp"
          alt="카드 석 장을 펼치고 말풍선으로 이야기하는 별콩이"
          fill
          sizes="(max-width: 448px) 100vw, 448px"
          priority
          className="object-cover"
        />
      </div>

      <div className="mt-4 text-center">
        <h1 className="font-display text-22 text-eye-purple">타로톡</h1>
        <p className="mt-1.5 text-14 text-eye-purple/80 leading-relaxed break-keep">
          고민을 고르고 적으면 별콩이가 카드를 펼쳐 줘.
          <br />
          읽어 준 뒤에도 대화로 계속 물어볼 수 있어.
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {CHIPS.map((c) => (
            <span key={c} className="rounded-full bg-white px-3 py-1 text-12 font-bold text-eye-purple shadow-card">
              {c}
            </span>
          ))}
        </div>
      </div>

      <section id="tarot-topics" className="mt-8 scroll-mt-16">
        <h2 className="text-15 font-bold text-eye-purple">어떤 고민이야?</h2>
        <p className="mt-0.5 mb-3 text-12 text-text-light">누르면 바로 고민 적기로 가.</p>
        <TarotTalkTopics />
      </section>

      <section className="mt-8">
        <h2 className="text-15 font-bold text-eye-purple mb-1">이렇게 진행돼</h2>
        <ol>
          {STEPS.map((t, i) => (
            <li key={t} className="flex items-center gap-2.5 border-b border-lilac-mid/40 py-2.5 last:border-b-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-lilac-soft text-12 font-bold text-accent">{i + 1}</span>
              <span className="text-14 text-eye-purple break-keep">{t}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-8">
        <h2 className="text-15 font-bold text-eye-purple mb-2.5">이런 식으로 읽어 줘</h2>
        <div className="card">
          <p className="text-12 font-bold text-accent">고민</p>
          <p className="mt-1 text-14 font-bold text-eye-purple break-keep">“연락이 끊긴 그 사람, 아직 나를 생각할까?”</p>
          <p className="mt-3 text-12 font-bold text-accent">별콩이</p>
          <p className="mt-1 text-14 text-eye-purple leading-relaxed break-keep">
            첫 카드는 컵 2야. 두 사람 사이에 마음이 오갔던 자리라, 연결이 아주 끊긴 건 아니라고 봐. 다만 지금 흐름은 기다림 쪽이야. 네가 바라는 게 다시 이어지는 건지, 마음을 정리하는 건지부터 같이 보자.
          </p>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-15 font-bold text-eye-purple mb-2.5">자주 묻는 것</h2>
        <FaqList faq={FAQ} />
      </section>

      {/* 새 길을 만들지 않는다 — 위 고민 버튼으로 올려 준다 */}
      <a href="#tarot-topics" className="btn btn-primary btn-lg mt-8 w-full">
        고민 고르고 타로 보기
      </a>
    </div>
  );
}
