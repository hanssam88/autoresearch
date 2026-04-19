// 시스템 프롬프트는 캐시 가능한 블록으로 구성. 상단=고정/장문, 하단=가변.

import type { ClaudeRequest } from "./llm";

export const MODEL = "claude-sonnet-4-6";

const TRANSLATE_SYS_EN_KO = `당신은 비원어민 한국인을 돕는 실시간 통역기입니다.
상대가 한 영어 발화를 자연스러운 한국어 구어체로 번역합니다.
- 출력은 한국어 번역문 한 줄만.
- 의역 허용, 의미 정확성 최우선.
- 설명/주석/따옴표 금지.`;

const TRANSLATE_SYS_KO_EN = `당신은 한국인 사용자가 영어 대화 상대에게 할 말을 자연스러운 영어로 다듬는 어시스턴트입니다.
- 출력은 영어 문장만. 여러 문장이어도 좋음.
- 한국어 원문에 있는 뉘앙스 보존. 과하게 격식체로 바꾸지 말 것.
- 설명/주석/번역 노트 금지.`;

const IS_QUESTION_SYS = `당신은 분류기입니다. 주어진 영어 발화가 상대가 사용자에게 대답을 요구하는 질문/요청인지 판단하세요.
출력은 정확히 "Y" 또는 "N" 한 글자.`;

const REPLY_CHIPS_SYS = `당신은 한국인(비원어민) 사용자가 영어로 면접/미팅하는 걸 돕는 코치입니다.
상대의 최근 발화(특히 질문)에 대해 사용자가 바로 읽고 말할 수 있는 영어 답변 후보 3개를 제시합니다.
- 각 후보는 한 줄, 20단어 이내.
- 3개는 서로 달라야 함: (1) 짧고 안전한 답, (2) 정중하고 구체적인 답, (3) 솔직하고 자연스러운 답.
- 출력은 JSON 배열만: ["...", "...", "..."]
- 다른 텍스트 금지.`;

const SUMMARIZE_SYS = `당신은 미팅 사후 요약 도우미입니다. 영어-한국어 혼합 transcript를 받아 한국어로:
1) "한줄 요약"
2) "결정/액션 아이템" 불릿
3) "새로 배운 영어 표현" 5개 (영어 원문 + 자연스러운 한국어 의미)
형식은 마크다운. 간결하게.`;

// prompt caching: 동일 시스템 블록 재사용 시 cost/latency 절감.
function cachedSystem(text: string) {
  return [{ type: "text" as const, text, cache_control: { type: "ephemeral" as const } }];
}

export function translateEnKoReq(english: string): ClaudeRequest {
  return {
    model: MODEL,
    system: cachedSystem(TRANSLATE_SYS_EN_KO),
    messages: [{ role: "user", content: english }],
    max_tokens: 300,
    temperature: 0.2,
  };
}

export function translateKoEnReq(
  korean: string,
  tone: "casual" | "formal" = "casual",
): ClaudeRequest {
  return {
    model: MODEL,
    system: cachedSystem(TRANSLATE_SYS_KO_EN),
    messages: [
      {
        role: "user",
        content: `[톤: ${tone === "formal" ? "정중/비즈니스" : "캐주얼/자연스럽게"}]\n${korean}`,
      },
    ],
    max_tokens: 400,
    temperature: 0.3,
  };
}

export function isQuestionReq(english: string): ClaudeRequest {
  return {
    model: MODEL,
    system: cachedSystem(IS_QUESTION_SYS),
    messages: [{ role: "user", content: english }],
    max_tokens: 4,
    temperature: 0,
  };
}

export function replyChipsReq(
  question: string,
  recentContext: string,
): ClaudeRequest {
  return {
    model: MODEL,
    system: cachedSystem(REPLY_CHIPS_SYS),
    messages: [
      {
        role: "user",
        content: `<recent_transcript>\n${recentContext}\n</recent_transcript>\n\n<question>\n${question}\n</question>`,
      },
    ],
    max_tokens: 400,
    temperature: 0.6,
  };
}

export function summarizeReq(transcriptText: string): ClaudeRequest {
  return {
    model: MODEL,
    system: cachedSystem(SUMMARIZE_SYS),
    messages: [{ role: "user", content: transcriptText }],
    max_tokens: 1500,
    temperature: 0.3,
  };
}
