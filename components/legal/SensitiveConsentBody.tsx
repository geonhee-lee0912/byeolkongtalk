// 민감정보 처리 동의서 본문 — 동의 화면(components/consent/ConsentGate)의 '보기' 시트가 쓴다.
// 초안 — 운영자 검토 전. 조문 단위로 운영자와 같이 다듬는다(설계 2026-12-10 §6-1).
// 법정 고지라 존댓말 조문체. 처리 항목과 보관 기간은 굵게 + 색으로 강조한다(시행령 제17조 ③, 고시 제4조).
// 보관 기간·국외 이전을 바꾸면 개인정보처리방침(components/legal/PrivacyBody)과 같이 고칠 것.

/** 항목·보관 기간 강조 — 본문 글자색(eye-purple)과 확실히 갈리는 색 */
function Em({ children }: { children: React.ReactNode }) {
  return <strong className="font-bold text-tone-love-text">{children}</strong>;
}

function Clause({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-14 font-bold text-eye-purple mb-1.5">{title}</h3>
      <div className="text-eye-purple text-13 leading-[1.7]">{children}</div>
    </section>
  );
}

export default function SensitiveConsentBody() {
  return (
    <div className="text-13 text-eye-purple leading-relaxed space-y-5 break-keep wrap-anywhere">
      <p className="leading-[1.7]">
        브레이브샤인(이하 &ldquo;회사&rdquo;)은 &lsquo;별콩톡&rsquo; 상담 서비스를 제공하기 위해 아래와 같이
        민감정보를 처리합니다. 「개인정보 보호법」 제23조에 따라 다른 개인정보 처리와 구분하여 동의를 받습니다.
      </p>

      <Clause title="1. 처리하는 민감정보 항목">
        <ul className="list-disc pl-5 space-y-1">
          <li>
            상담 중 회원이 적은 고민과 대화 내용에 담긴{" "}
            <Em>마음 상태·정신건강을 포함한 건강, 성생활 등에 관한 정보</Em>
            {" "}— <Em>지금까지 저장된 상담 대화를 포함합니다.</Em>
          </li>
          <li>
            <Em>위기 기록: 위기 표현 감지 결과(분류·심각도)와 해당 대화의 발췌</Em>
          </li>
        </ul>
      </Clause>

      <Clause title="2. 처리 목적">
        <ul className="list-disc pl-5 space-y-1">
          <li>AI 상담 답변과 운세 풀이의 생성</li>
          <li>위기 표현의 감지, 전문기관 연락처 안내, 안전성 검토</li>
          <li>
            오류 확인, 문의·환불 처리, 서비스 품질 개선을 위한 운영자의 열람(목적에 필요한 범위에서 최소한으로
            열람합니다)
          </li>
        </ul>
        <p className="mt-2">회사는 상담 대화를 광고·마케팅에 이용하지 않습니다.</p>
      </Clause>

      <Clause title="3. 보관 기간">
        <ul className="list-disc pl-5 space-y-1">
          <li>
            상담 대화 기록: <Em>회원 탈퇴 시까지</Em> 보관하며, 탈퇴하면 지체 없이 파기합니다.
          </li>
          <li>
            위기 기록(감지 결과·발췌): <Em>감지일부터 1년</Em> 보관한 뒤 파기합니다. 그 전에 탈퇴하면 지체 없이
            파기합니다.
          </li>
        </ul>
      </Clause>

      <Clause title="4. 국외로 보내는 경우">
        AI 답변을 만들기 위해 상담 내용을 <Em>OpenAI·Anthropic(미국)</Em>에 보냅니다. 받는 곳, 보내는 항목,
        시기와 방법, 보관 기간 등 자세한 내용은 개인정보처리방침의 국외 이전 조항에서 확인할 수 있습니다.
      </Clause>

      <Clause title="5. 동의를 거부할 권리와 거부할 때의 불이익">
        회원은 이 동의를 거부할 수 있습니다. 다만 상담과 운세는 회원이 적은 내용을 처리해야만 제공할 수 있어,
        동의하지 않으면 <Em>상담·운세 등 서비스를 이용할 수 없습니다.</Em> 남은 유료 별은 환불정책에 따라 환불받을
        수 있습니다.
      </Clause>
    </div>
  );
}
