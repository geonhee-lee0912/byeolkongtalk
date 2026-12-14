"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { fortuneConfigFromTag, FORTUNE_CONFIG, type FortuneType } from "@/lib/fortune/types";
import ResultUpsell from "@/components/upsell/ResultUpsell";
import PushMomentAsk from "@/components/push/PushMomentAsk";
import Sheet from "@/components/common/Sheet";
import { ShareOption, SHARE_ICON, KAKAO_ICON, LINK_ICON } from "@/components/tarot/TarotShareButtons";
import DailyReportCard from "@/components/fortune/DailyReportCard";
import MonthlyReportView from "@/components/fortune/monthly/MonthlyReportView";
import {
  tryParseStoredDailyReport,
  DAILY_SECTIONS,
  type DailyReport,
} from "@/lib/fortune/daily-report";
import {
  tryParseStoredMonthlyReport,
  type MonthlyReport,
} from "@/lib/fortune/monthly-report";
import {
  tryParseStoredSajuFullReport,
  isSajuYearType,
  type SajuFullReport,
} from "@/lib/fortune/saju-full-report";
import {
  tryParseStoredCompatReport,
  type CompatReport,
  type CompatSajuPair,
} from "@/lib/fortune/compat-report";
import {
  tryParseStoredTarotReport,
  type TarotReport,
} from "@/lib/fortune/tarot-report";
import type { DrawnCard } from "@/lib/tarot/spreads";
import TarotReportView from "@/components/fortune/TarotReportView";
import SajuFullReportView from "@/components/fortune/saju-full/SajuFullReportView";
import CompatReportView from "@/components/fortune/compat/CompatReportView";
import GenericReportView from "@/components/fortune/GenericReportView";
import ReportCardView from "@/components/fortune/ReportCardView";
import LifeGraphView from "@/components/fortune/LifeGraphView";
import {
  tryParseStoredGenericReport,
  isGenericFortuneType,
  type GenericReport,
} from "@/lib/fortune/generic-report";
import { tryParseStoredReportCardReport, type ReportCardReport } from "@/lib/fortune/report-card-report";
import { tryParseStoredLifeGraphReport, alignDecadeAges, type LifeGraphReport } from "@/lib/fortune/life-graph-report";
import { fortuneArtKey, fortuneHeroSrc } from "@/lib/fortune/hero";
import { MarkdownLite } from "@/lib/markdown-lite";
import FortuneGeneratingScreen from "@/components/fortune/FortuneGeneratingScreen";
import type { SajuResult } from "@/lib/saju/calc";
import { shareToKakao } from "@/lib/kakao-share";
import SurveyResultCard from "@/components/survey/SurveyResultCard";
import { AppInstallCard } from "@/components/common/AppInstall";

interface Section {
  title: string;
  body: string;
}

function parseSections(text: string): Section[] {
  const lines = text.split("\n");
  const out: Section[] = [];
  let cur: Section | null = null;
  for (const line of lines) {
    const m = line.match(/^##\s+(.+)$/);
    if (m) {
      if (cur) out.push(cur);
      cur = { title: m[1].trim(), body: "" };
    } else if (cur) {
      cur.body += (cur.body ? "\n" : "") + line;
    } else if (line.trim()) {
      cur = { title: "", body: line };
    }
  }
  if (cur) out.push(cur);
  return out
    .map((s) => ({ title: s.title, body: s.body.trim() }))
    .filter((s) => s.title || s.body);
}

function buildDailyShareText(r: DailyReport, label: string, url: string): string {
  const stars = "★".repeat(r.stars) + "☆".repeat(5 - r.stars);
  const domains = DAILY_SECTIONS.map((m) => {
    const sec = r.sections.find((s) => s.key === m.key);
    return sec ? `▪ ${m.title}\n${sec.body}` : "";
  })
    .filter(Boolean)
    .join("\n\n");
  return (
    `[별콩 운세] ${label}\n` +
    `${r.iljin.hanja} · ${r.summary}\n` +
    `오늘 종합운 ${stars}\n\n` +
    `${r.intro}\n\n` +
    `${domains}\n\n` +
    `✅ ${r.balance.good}\n⚠️ ${r.balance.warn}\n\n` +
    `🌙 별콩이의 한마디\n${r.note}\n\n` +
    `${url}`
  );
}

function buildMonthlyShareText(r: MonthlyReport, label: string, url: string): string {
  const stars = "★".repeat(r.stars) + "☆".repeat(5 - r.stars);
  const weekly = r.weekly.map((w) => `${w.week}주차\n${w.body}`).join("\n\n");
  const domains = DAILY_SECTIONS.map((m) => {
    const sec = r.sections.find((s) => s.key === m.key);
    return sec ? `▪ ${m.title}\n${sec.body}` : "";
  })
    .filter(Boolean)
    .join("\n\n");
  return (
    `[별콩 운세] ${label}\n` +
    `${r.wolgeon.hanja} · ${r.theme}\n` +
    `이번 달 종합운 ${stars}\n${r.summary}\n\n` +
    `${r.intro}\n\n` +
    `[주차별 흐름]\n${weekly}\n\n` +
    `${domains}\n\n` +
    `[주목할 시기]\n흐름이 좋아: ${r.timing.good}\n점검할 때: ${r.timing.caution}\n\n` +
    (r.action ? `[이번 달 실천 포인트]\n${r.action}\n\n` : "") +
    `✅ ${r.balance.good}\n⚠️ ${r.balance.warn}\n\n` +
    `🌙 별콩이의 한마디\n${r.note}\n\n` +
    `${url}`
  );
}

function buildSajuFullShareText(r: SajuFullReport, label: string, url: string): string {
  const months = r.monthly.map((m) => `${m.month}월: ${m.body}`).join("\n");
  return (
    `[별콩 운세] ${label}\n` +
    `${r.yearPillar.hanja}년 · ${r.theme}\n` +
    `${r.summary}\n\n` +
    `🍀 행운: ${r.lucky.color} · ${r.lucky.direction} · ${r.lucky.months} · ${r.lucky.keyword}\n\n` +
    `[나라는 사람]\n${r.self.nature}\n\n${r.self.strength}\n\n${r.self.caution}\n\n` +
    `오행 밸런스: ${r.self.balance.lack}\n적성: ${r.self.aptitude}\n\n` +
    `[${r.yearPillar.year}년 총운]\n큰 흐름: ${r.year.flow}\n마음: ${r.year.mind}\n사랑: ${r.year.love}\n` +
    `관계: ${r.year.relationship}\n일: ${r.year.career}\n재물: ${r.year.wealth}\n건강: ${r.year.health}\n\n` +
    (r.relations2026 ? `[${r.yearPillar.year} 인연 지도]\n${r.relations2026}\n\n` : "") +
    (r.mission ? `[올해의 성장 과제]\n${r.mission}\n\n` : "") +
    `[월별 흐름]\n${months}\n\n` +
    `[주목할 시기]\n흐름 좋은 달: ${r.timing.good}\n점검할 달: ${r.timing.caution}\n\n` +
    `[올해 실천]\n${r.actions.map((a, i) => `${i + 1}. ${a}`).join("\n")}\n\n` +
    `🌙 별콩이의 한마디\n${r.note}\n\n` +
    `${url}`
  );
}

function buildCompatShareText(r: CompatReport, label: string, url: string): string {
  return (
    `[별콩 운세] ${label}\n` +
    `${r.grade} · ${r.theme}\n` +
    `${r.summary}\n\n` +
    `[오행 케미]\n${r.chemistry}\n\n` +
    `[끌림·성격]\n${r.attraction}\n\n` +
    `[갈등 포인트]\n${r.conflict}\n\n` +
    (r.communication ? `[잘 통하는 대화법]\n${r.communication}\n\n` : "") +
    `[장기 전망]\n${r.longterm}\n\n` +
    (r.growth ? `[관계 성장 포인트]\n${r.growth}\n\n` : "") +
    `[관계 조언]\n${r.advice.map((a, i) => `${i + 1}. ${a}`).join("\n")}\n\n` +
    `🌙 별콩이의 한마디\n${r.note}\n\n` +
    `${url}`
  );
}

function buildTarotShareText(label: string, report: TarotReport, url: string): string {
  const cards = report.cards
    .map((c) => `${c.position}: ${c.cardName}(${c.direction === "upright" ? "정" : "역"})`)
    .join("\n");
  return (
    `[별콩 타로] ${label}\n` +
    `${report.headline}\n\n` +
    `${cards}\n\n` +
    `✨ ${report.summary}\n\n` +
    `${url}`
  );
}

function FortuneResultInner() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id");

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const [label, setLabel] = useState("별콩 운세");
  const [emoji, setEmoji] = useState("");
  const [ftType, setFtType] = useState<FortuneType | null>(null);
  // 연도별 판의 판 연도 — 연간 사주 분석은 해마다 그림이 다르다(fortuneArtKey)
  const [ftYear, setFtYear] = useState<number | undefined>(undefined);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [dailyReport, setDailyReport] = useState<DailyReport | null>(null);
  const [monthlyReport, setMonthlyReport] = useState<MonthlyReport | null>(null);
  const [sajuFullReport, setSajuFullReport] = useState<SajuFullReport | null>(null);
  const [compatReport, setCompatReport] = useState<CompatReport | null>(null);
  const [tarotReport, setTarotReport] = useState<TarotReport | null>(null);
  const [genericReport, setGenericReport] = useState<GenericReport | null>(null);
  const [reportCardReport, setReportCardReport] = useState<ReportCardReport | null>(null);
  const [lifeGraphReport, setLifeGraphReport] = useState<LifeGraphReport | null>(null);
  const [tarotDrawn, setTarotDrawn] = useState<DrawnCard[]>([]);
  const [sajuData, setSajuData] = useState<SajuResult | null>(null);
  const [compatSaju, setCompatSaju] = useState<CompatSajuPair | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  // 누구 사주로 본 리포트인지 — 내 리포트일 때만(공유 링크로 연 남의 결과엔 이름을 보이지 않는다)
  const [subject, setSubject] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      router.replace("/fortune");
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    const MAX_ATTEMPTS = 120; // ~5분 (2.5초 간격) — 백그라운드 생성 대기

    const load = async () => {
      if (cancelled) return;
      let res = await fetch(`/api/readings/${id}`, { cache: "no-store" }).catch(
        () => null
      );
      // 비로그인 또는 비소유자(공유 링크) — 공개 조회로 폴백
      let usedPublic = false;
      if (res && (res.status === 401 || res.status === 403)) {
        usedPublic = true;
        res = await fetch(`/api/readings/${id}/public`, {
          cache: "no-store",
        }).catch(() => null);
      }
      if (cancelled) return;
      // 404 — 백그라운드 생성 실패로 리딩이 삭제됨(별은 환불됨)
      if (res && res.status === 404) {
        setGenerating(false);
        setError(true);
        setLoading(false);
        return;
      }
      const r = res && res.ok ? await res.json().catch(() => null) : null;
      if (!r?.reading) {
        setError(true);
        setLoading(false);
        return;
      }
      // 이름은 판 연도까지 붙은 설정에서(연도별 판 상품 — 2026년 나의 연애 흐름 등)
      const fcfg = fortuneConfigFromTag(r.reading.emotionTag);
      const ft = fcfg?.type ?? null;
      const report =
        (r.messages ?? []).find((m: { role: string }) => m.role === "assistant")
          ?.content ?? "";

      // assistant 메시지가 아직 없으면 백그라운드 생성 중 — 폴링하며 생성 화면 노출
      if (!report) {
        if (usedPublic) setIsPublic(true);
        if (fcfg) {
          setFtType(fcfg.type);
          setFtYear(fcfg.year);
          setLabel(fcfg.label);
          setEmoji(fcfg.emoji);
        }
        setGenerating(true);
        setLoading(false);
        attempts += 1;
        if (attempts < MAX_ATTEMPTS) {
          timer = setTimeout(() => void load(), 2500);
        }
        return;
      }

      if (usedPublic) setIsPublic(true);
      if (fcfg) {
        setFtType(fcfg.type);
        setFtYear(fcfg.year);
        setLabel(fcfg.label);
        setEmoji(fcfg.emoji);
      }
      if (r.reading.createdAt) setCreatedAt(r.reading.createdAt);
      if (!usedPublic && r.profile) {
        setSubject(r.profile.relation_type === "self" ? "내 사주" : r.profile.display_name ? `${r.profile.display_name} 사주` : null);
      }
      if (r.reading.sajuData) {
        if (ft === "compat" || ft === "compat_social") {
          setCompatSaju(r.reading.sajuData as CompatSajuPair);
        } else {
          setSajuData(r.reading.sajuData as SajuResult);
        }
      }
      const daily = ft === "daily" ? tryParseStoredDailyReport(report) : null;
      const monthly = ft === "monthly" ? tryParseStoredMonthlyReport(report) : null;
      const sajuFull = isSajuYearType(ft) ? tryParseStoredSajuFullReport(report) : null;
      const compat =
        ft === "compat" || ft === "compat_social"
          ? tryParseStoredCompatReport(report)
          : null;
      const tarot =
        ft && FORTUNE_CONFIG[ft].base === "tarot"
          ? tryParseStoredTarotReport(report)
          : null;
      const generic = ft && isGenericFortuneType(ft) ? tryParseStoredGenericReport(report) : null;
      const reportCard = ft === "saju_report_card" ? tryParseStoredReportCardReport(report) : null;
      const lifeGraph = ft === "life_graph" ? tryParseStoredLifeGraphReport(report) : null;
      if (daily) {
        setDailyReport(daily);
      } else if (monthly) {
        setMonthlyReport(monthly);
      } else if (sajuFull) {
        setSajuFullReport(sajuFull);
      } else if (compat) {
        setCompatReport(compat);
      } else if (tarot) {
        setTarotReport(tarot);
        setTarotDrawn((r.reading.drawnCards as DrawnCard[] | null) ?? []);
      } else if (reportCard) {
        setReportCardReport(reportCard);
      } else if (lifeGraph) {
        // 이미 저장된 리포트도 10년 구간 이름표를 대운 표로 다시 맞춘다(AI 가 '4~13'을 '40~49'로 적은 실물 — alignDecadeAges)
        const daeun = (r.reading.sajuData as SajuResult | null)?.daeun;
        setLifeGraphReport({ ...lifeGraph, decades: alignDecadeAges(lifeGraph.decades, daeun) });
      } else if (generic) {
        setGenericReport(generic);
      } else {
        setSections(parseSections(report));
      }
      setGenerating(false);
      setLoading(false);
      // 리포트를 실제로 열어봤으니 /fortune 의 '보러가기' 인디케이터에서 이 id 를 제거한다.
      try {
        const raw = sessionStorage.getItem("byeolkong:fortune-seen-generating");
        if (raw) {
          const arr = (JSON.parse(raw) as string[]).filter((x) => x !== id);
          sessionStorage.setItem(
            "byeolkong:fortune-seen-generating",
            JSON.stringify(arr)
          );
        }
      } catch {
        /* ignore */
      }
      // 생성 직후 차감이 DB 에 반영됐으니 헤더 별 잔액을 새로고침
      try {
        window.dispatchEvent(new Event("byeolkong:balance-updated"));
      } catch {
        /* ignore */
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [id, router]);

  const handleShare = async () => {
    // 공유 카드 착지는 死페이지(/fortune/result) 대신 별마루로 — 열람 자체(현재 페이지)는 그대로.
    const url = typeof window !== "undefined" ? `${window.location.origin}/byeolmaru` : "";
    const isMobile =
      typeof navigator !== "undefined" &&
      (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.maxTouchPoints ?? 0) > 1);

    const shareText = dailyReport
      ? buildDailyShareText(dailyReport, label, url)
      : monthlyReport
        ? buildMonthlyShareText(monthlyReport, label, url)
        : sajuFullReport
          ? buildSajuFullShareText(sajuFullReport, label, url)
          : compatReport
            ? buildCompatShareText(compatReport, label, url)
            : tarotReport
              ? buildTarotShareText(label, tarotReport, url)
              : `[별콩 운세] ${label}\n\n` +
              sections.map((s) => (s.title ? `▪ ${s.title}\n${s.body}` : s.body)).join("\n\n") +
              `\n\n🌙 ${url}`;

    // 모바일: 네이티브 공유 시트
    if (isMobile && navigator.share) {
      try {
        await navigator.share({ title: `별콩 운세 · ${label}`, text: shareText });
        return;
      } catch {
        /* 취소 — 링크 복사로 폴백 */
      }
    }

    // 데스크탑: 링크 클립보드 복사
    try {
      await navigator.clipboard.writeText(url);
      setToast("링크를 복사했어");
      setTimeout(() => setToast(null), 2000);
    } catch {
      setToast("복사를 못 했어");
      setTimeout(() => setToast(null), 2000);
    }
  };

  // 카카오톡 카드(피드) 공유 — OG 이미지 + 한마디. SDK 미준비 시 텍스트 공유로 폴백.
  const shareDescription = (): string => {
    const raw =
      dailyReport?.note ??
      monthlyReport?.note ??
      sajuFullReport?.note ??
      compatReport?.note ??
      tarotReport?.summary ??
      sections[0]?.body ??
      "별콩이가 너의 흐름을 읽어줬어 ✨";
    return raw.length > 120 ? raw.slice(0, 118) + "…" : raw;
  };

  const handleKakaoShare = () => {
    if (typeof window === "undefined" || !id) return;
    const origin = window.location.origin;
    const ok = shareToKakao({
      title: `별콩 운세 · ${label}`,
      description: shareDescription(),
      imageUrl: `${origin}/api/og/fortune/${id}`,
      link: `${origin}/byeolmaru`,
      buttonTitle: "나도 운세 보기",
    });
    if (!ok) void handleShare();
  };

  const isDaily = ftType === "daily";
  const dateLabel =
    isDaily && createdAt
      ? new Date(createdAt).toLocaleDateString("ko-KR", {
          year: "numeric",
          month: "long",
          day: "numeric",
          weekday: "long",
          timeZone: "Asia/Seoul",
        })
      : null;
  const shortDate = createdAt
    ? new Date(createdAt).toLocaleDateString("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" })
    : null;
  const isMonthly = ftType === "monthly";
  const isSajuFull = isSajuYearType(ftType);
  const isCompat = ftType === "compat" || ftType === "compat_social";
  const isTarot = ftType ? FORTUNE_CONFIG[ftType].base === "tarot" : false;
  const isTarotDaily = ftType === "tarot_daily";
  const compatVariant = ftType === "compat_social" ? "social" : "romantic";
  const monthLabel =
    isMonthly && createdAt
      ? new Date(createdAt).toLocaleDateString("ko-KR", {
          year: "numeric",
          month: "long",
          timeZone: "Asia/Seoul",
        })
      : null;

  if (generating) {
    return <FortuneGeneratingScreen label={label} emoji={emoji} type={ftType ?? undefined} year={ftYear} />;
  }

  if (loading) {
    return (
      <main className="flex flex-1 items-center justify-center px-5">
        <p className="text-text-light text-14">별콩이가 운세를 펼치는 중…</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-5 gap-3">
        <p className="text-text-light text-14">운세를 찾을 수 없어.</p>
        <Link href="/fortune" className="text-accent text-14 font-bold underline">
          별콩 운세로 돌아가기
        </Link>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col items-center py-8 w-full animate-fade-in">
      {!((isDaily && dailyReport) || (isMonthly && monthlyReport) || (isSajuFull && sajuFullReport) || (isCompat && compatReport) || (isTarot && tarotReport)) && (
        <div className="w-full max-w-md mx-auto px-5 flex flex-col items-center mb-5">
          {/* 맨 위 정돈(디자인 다듬기 묶음 4 결과 T1, 운영자 11-16) — 그림 조금 작게, 제목 앞 상품 그림 뺌(위 그림과 겹침),
              제목 아래 날짜·누구 사주인지 한 줄 */}
          <div className="relative w-[88px] h-[96px]">
            <Image src={fortuneHeroSrc(fortuneArtKey(ftType, ftYear)) ?? "/byeolkong-joy.png"} alt="별콩이" fill className="object-contain" />
          </div>
          {dateLabel && (
            <p className="mt-2 text-12 font-medium text-accent">{dateLabel}</p>
          )}
          <h1 className="mt-1 font-display text-22 font-bold text-eye-purple text-center">{label}</h1>
          {!dateLabel && (shortDate || subject) && (
            <p className="mt-1 text-12 text-text-light">
              {[shortDate, subject && `${subject}로 본 리포트`].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      )}

      {/* 앱에서도 리포트 본문은 복사할 수 있게(selectable). contents — 레이아웃에 상자를 더하지 않는다 */}
      <div className="selectable contents">
      {isDaily && dailyReport ? (
        <DailyReportCard report={dailyReport} dateLabel={dateLabel} />
      ) : isMonthly && monthlyReport ? (
        <MonthlyReportView report={monthlyReport} monthLabel={monthLabel} />
      ) : isSajuFull && sajuFullReport ? (
        <SajuFullReportView report={sajuFullReport} saju={sajuData} />
      ) : isCompat && compatReport ? (
        <CompatReportView report={compatReport} saju={compatSaju} variant={compatVariant} />
      ) : isTarot && tarotReport ? (
        <TarotReportView
          report={tarotReport}
          drawnCards={tarotDrawn}
          variant={isTarotDaily ? "daily" : "default"}
        />
      ) : reportCardReport ? (
        <ReportCardView report={reportCardReport} />
      ) : lifeGraphReport ? (
        <LifeGraphView report={lifeGraphReport} />
      ) : genericReport ? (
        <GenericReportView
          report={genericReport}
          accentEmoji={ftType ? FORTUNE_CONFIG[ftType].emoji : undefined}
          saju={sajuData}
          type={ftType}
        />
      ) : isDaily ? (
        <div className="w-full max-w-md mx-auto px-5">
          <div className="card-report">
            {sections.map((s, j) => (
              <MarkdownLite
                key={j}
                text={s.body}
                className="text-15 text-text leading-[1.9] [&:not(:first-child)]:mt-4"
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="w-full max-w-md mx-auto px-5 flex flex-col gap-3">
          {sections.map((s, i) => (
            <div
              key={i}
              className="card"
            >
              {s.title && (
                <h2 className="text-14 font-bold text-accent mb-2">{s.title}</h2>
              )}
              <MarkdownLite text={s.body} className="text-14 text-text leading-relaxed" />
            </div>
          ))}
        </div>
      )}
      </div>

      <div className="w-full max-w-md mx-auto px-5 mt-6 flex flex-col gap-2.5">
        {isPublic ? (
          <Link
            href="/login"
            className="btn btn-primary btn-lg"
          >
            로그인하고 오늘의 운세 무료로 보기
          </Link>
        ) : (
          <>
            {/* 공유 — '공유하기' 하나, 누르면 시트에서 카톡·링크(타로 결과와 같은 모양). 예전엔 노란 카톡 + 진보라 큰 버튼 둘.
                디자인 다듬기 운세 결과 ⑥ S1 운영자 11-16. 운세엔 스토리용 이미지가 없어 '이미지 저장' 칸은 없다 */}
            <button type="button" onClick={() => setShareOpen(true)} className="btn btn-secondary btn-lg gap-2">
              {SHARE_ICON}
              공유하기
            </button>
            {shareOpen && (
              <Sheet label="공유하기" onClose={() => setShareOpen(false)} z={80}>
                <p className="font-display text-17 text-eye-purple text-center mb-[22px]">어디로 공유할까?</p>
                <div className="grid grid-cols-2">
                  <ShareOption icon={KAKAO_ICON} label="카카오톡" circleClass="bg-[#FEE500] text-[#3C1E1E]" onPick={handleKakaoShare} />
                  <ShareOption icon={LINK_ICON} label="링크로 공유" circleClass="bg-lilac-soft text-eye-purple" onPick={() => void handleShare()} />
                </div>
              </Sheet>
            )}
            {/* '다른 운세 보기'·'내 고민톡에서 다시 보기' 뺌 — 아래 탭 '사주 운세'·'마이 › 보관함'과 같은 길이라
                공유 바로 아래 추천으로 잇는다(타로 결과와 같게). 디자인 다듬기 운세 결과 ⑦ B1 운영자 11-20 */}
          </>
        )}
      </div>

      {/* 웹(폰)에서만 '앱 받기' 카드 — 닫기 없음, 공유로 남이 연 화면엔 없음(웹 앱 받기 설계 4-3, 운영자 12-14) */}
      {!isPublic && <AppInstallCard slot="web_fortune_result" />}

      {/* 앱 알림 — 사주를 처음 볼 때 한 번 묻는다(앱 알림 설계 §4-3 ②). 내 리포트·사주 기반일 때만 */}
      {!isPublic && ftType && !isTarot && <PushMomentAsk moment="birthday" />}
      {!isPublic && ftType && <ResultUpsell variant={ftType} />}

      {!isPublic && <SurveyResultCard />}

      <p className="mt-5 text-11 text-text-light text-center px-8 leading-relaxed">
        운세는 정해진 미래가 아니라 흐름과 가능성이야. 선택은 늘 너에게 있어
      </p>

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-eye-purple text-white text-12 px-4 py-2 rounded-full shadow-float z-50">
          {toast}
        </div>
      )}
    </main>
  );
}

export default function FortuneResultPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center px-5">
          <p className="text-text-light text-14">잠시만…</p>
        </main>
      }
    >
      <FortuneResultInner />
    </Suspense>
  );
}
