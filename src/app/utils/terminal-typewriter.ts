import type { BenchmarkLogEvent, HouseOfSakAgentId } from "../../types/studio";

export type TerminalStreamPhase =
  | "idle"
  | "initializing"
  | "generating"
  | "evaluating"
  | "complete"
  | "error";

export type TerminalBadgeTone = "gold" | "silver" | "copper";

export interface SakCycleTerminalMeta {
  index: string;
  name: string;
  persona: string;
  tone: TerminalBadgeTone;
}

export const SAK_CYCLE_TERMINAL_META: Record<HouseOfSakAgentId, SakCycleTerminalMeta> = {
  dream: { index: "01", name: "Dream", persona: "SakThai", tone: "gold" },
  hope: { index: "02", name: "Hope", persona: "SakKing", tone: "silver" },
  care: { index: "03", name: "Care", persona: "SakSit", tone: "copper" },
  joy: { index: "04", name: "Joy", persona: "SakTan", tone: "gold" },
  trust: { index: "05", name: "Trust", persona: "SakJules", tone: "silver" },
  growth: { index: "06", name: "Growth", persona: "SakSee", tone: "copper" },
};

export interface TerminalStreamStatus {
  phase: TerminalStreamPhase;
  isActive: boolean;
  isGeneratingTokens: boolean;
  badgeLabel: string;
  badgeTone: TerminalBadgeTone;
  activeStage: HouseOfSakAgentId | null;
  activeStageLabel: string | null;
  activeStageTone: TerminalBadgeTone;
  activeCaseId: string | null;
  totalTokens: number;
  tokensPerSec: number | null;
  liveTokenText: string;
  liveTokenSource: "gguf" | "candidate" | null;
  completedCases: number;
}

const graphemeSegmenter: Intl.Segmenter | null =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("th", { granularity: "grapheme" })
    : null;

/**
 * Splits text into grapheme clusters so Thai combining vowels/tone marks
 * and multi-code-unit characters never tear mid-character during typewriter playback.
 */
export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  if (graphemeSegmenter) {
    const out: string[] = [];
    for (const seg of graphemeSegmenter.segment(text)) {
      out.push(seg.segment);
    }
    return out;
  }
  return Array.from(text);
}

export function countGraphemes(text: string): number {
  if (!text) return 0;
  return splitGraphemes(text).length;
}

export function sliceTypewriterText(text: string, visibleUnits: number): string {
  if (!text || visibleUnits <= 0) return "";
  const units = splitGraphemes(text);
  if (visibleUnits >= units.length) return text;
  return units.slice(0, Math.floor(visibleUnits)).join("");
}

export interface TypewriterStepResult {
  progress: number;
  visibleCount: number;
  done: boolean;
}

/**
 * Frame-rate-independent typewriter cursor progression with adaptive backlog
 * acceleration so bursty SSE streams remain silky without falling far behind.
 */
export function advanceTypewriterProgress(
  currentProgress: number,
  targetUnits: number,
  deltaMs: number,
  baseUnitsPerSec = 135
): TypewriterStepResult {
  const safeTarget = Math.max(0, Math.floor(targetUnits));
  const safeCurrent = Math.max(0, currentProgress);

  if (safeTarget === 0 || safeCurrent >= safeTarget) {
    return {
      progress: safeTarget,
      visibleCount: safeTarget,
      done: true,
    };
  }

  const clampedDeltaMs = Math.min(100, Math.max(0, deltaMs));
  if (clampedDeltaMs === 0) {
    return {
      progress: safeCurrent,
      visibleCount: Math.floor(safeCurrent),
      done: false,
    };
  }

  const backlog = safeTarget - safeCurrent;
  const backlogBoost = backlog > 36 ? Math.min(420, (backlog - 36) * 2.6) : 0;
  const effectiveRate = Math.max(24, baseUnitsPerSec) + backlogBoost;
  const nextProgress = Math.min(safeTarget, safeCurrent + (effectiveRate * clampedDeltaMs) / 1000);
  const visibleCount = Math.min(safeTarget, Math.floor(nextProgress));

  return {
    progress: nextProgress,
    visibleCount,
    done: nextProgress >= safeTarget,
  };
}

/**
 * Derives live SSE streaming state, glowing badge metadata, active Sak Cycle
 * stage, throughput, and live token stream buffer from BenchmarkLogEvent logs.
 */
export function deriveTerminalStreamState(
  logs: BenchmarkLogEvent[],
  streaming: boolean
): TerminalStreamStatus {
  if (!logs || logs.length === 0) {
    return {
      phase: streaming ? "initializing" : "idle",
      isActive: streaming,
      isGeneratingTokens: false,
      badgeLabel: streaming ? "Connecting SSE" : "Standby",
      badgeTone: streaming ? "gold" : "silver",
      activeStage: null,
      activeStageLabel: null,
      activeStageTone: "gold",
      activeCaseId: null,
      totalTokens: 0,
      tokensPerSec: null,
      liveTokenText: "",
      liveTokenSource: null,
      completedCases: 0,
    };
  }

  let activeStage: HouseOfSakAgentId | null = null;
  let activeCaseId: string | null = null;
  let completedCases = 0;
  let totalTokens = 0;
  let latestTps: number | null = null;
  let hasComplete = false;
  let hasError = false;

  const caseTokenMax = new Map<string, number>();
  let currentTokenCaseKey: string | null = null;
  let liveTokenText = "";
  let liveTokenSource: "gguf" | "candidate" | null = null;

  for (const ev of logs) {
    if (ev.agent) {
      activeStage = ev.agent;
    }
    if (ev.caseId) {
      activeCaseId = ev.caseId;
    }

    if (ev.stage === "case_scored") {
      completedCases += 1;
    }
    if (ev.stage === "suite_complete") {
      hasComplete = true;
    }
    if (ev.level === "error" || ev.stage === "stream_error" || ev.stage === "aborted") {
      hasError = true;
    }

    if (typeof ev.tokensPerSec === "number" && Number.isFinite(ev.tokensPerSec) && ev.tokensPerSec > 0) {
      latestTps = ev.tokensPerSec;
    }

    const caseKey = ev.caseId ?? ev.agent ?? "global";
    if (typeof ev.tokenCount === "number" && ev.tokenCount > 0) {
      const prevMax = caseTokenMax.get(caseKey) ?? 0;
      if (ev.tokenCount > prevMax) {
        caseTokenMax.set(caseKey, ev.tokenCount);
      }
    }

    if (ev.stage === "gguf_infer_start") {
      currentTokenCaseKey = caseKey;
      liveTokenText = "";
      liveTokenSource = "gguf";
    } else if (ev.stage === "gguf_stream") {
      if (currentTokenCaseKey !== caseKey) {
        currentTokenCaseKey = caseKey;
        liveTokenText = "";
      }
      liveTokenSource = "gguf";
      if (ev.tokenChunk) {
        liveTokenText = `${liveTokenText}${ev.tokenChunk}`.slice(-720);
      } else if (ev.detail) {
        liveTokenText = ev.detail.slice(-720);
      }
    } else if (ev.stage === "gguf_infer_done" && ev.detail) {
      currentTokenCaseKey = caseKey;
      liveTokenSource = "gguf";
      liveTokenText = ev.detail.slice(-720);
    } else if (ev.stage === "candidate_loaded") {
      currentTokenCaseKey = caseKey;
      liveTokenSource = "candidate";
      liveTokenText = (ev.tokenChunk ?? ev.detail ?? "").slice(0, 480);
    }
  }

  for (const count of caseTokenMax.values()) {
    totalTokens += count;
  }

  const latest = logs[logs.length - 1];
  const stageMeta = activeStage ? SAK_CYCLE_TERMINAL_META[activeStage] : null;
  const activeStageLabel = stageMeta
    ? `${stageMeta.index} ${stageMeta.name} · ${stageMeta.persona}`
    : null;
  const activeStageTone: TerminalBadgeTone = stageMeta?.tone ?? "gold";

  if (streaming) {
    if (latest.stage === "gguf_stream" || latest.stage === "gguf_infer_start") {
      return {
        phase: "generating",
        isActive: true,
        isGeneratingTokens: true,
        badgeLabel: latest.stage === "gguf_stream" ? "Streaming Tokens" : "Inferring GGUF",
        badgeTone: "gold",
        activeStage,
        activeStageLabel,
        activeStageTone,
        activeCaseId,
        totalTokens,
        tokensPerSec: latestTps,
        liveTokenText,
        liveTokenSource,
        completedCases,
      };
    }

    if (latest.stage === "candidate_loaded") {
      return {
        phase: "generating",
        isActive: true,
        isGeneratingTokens: true,
        badgeLabel: "Streaming Output",
        badgeTone: "gold",
        activeStage,
        activeStageLabel,
        activeStageTone,
        activeCaseId,
        totalTokens,
        tokensPerSec: latestTps,
        liveTokenText,
        liveTokenSource,
        completedCases,
      };
    }

    if (latest.stage === "case_scored" || latest.stage === "gguf_infer_done") {
      return {
        phase: "evaluating",
        isActive: true,
        isGeneratingTokens: false,
        badgeLabel: "Scoring Stage",
        badgeTone: "silver",
        activeStage,
        activeStageLabel,
        activeStageTone,
        activeCaseId,
        totalTokens,
        tokensPerSec: latestTps,
        liveTokenText,
        liveTokenSource,
        completedCases,
      };
    }

    return {
      phase: "initializing",
      isActive: true,
      isGeneratingTokens: false,
      badgeLabel: "Dispatching Cycle",
      badgeTone: "gold",
      activeStage,
      activeStageLabel,
      activeStageTone,
      activeCaseId,
      totalTokens,
      tokensPerSec: latestTps,
      liveTokenText,
      liveTokenSource,
      completedCases,
    };
  }

  if (hasError && !hasComplete) {
    return {
      phase: "error",
      isActive: false,
      isGeneratingTokens: false,
      badgeLabel: "Stream Halted",
      badgeTone: "copper",
      activeStage,
      activeStageLabel,
      activeStageTone,
      activeCaseId,
      totalTokens,
      tokensPerSec: latestTps,
      liveTokenText,
      liveTokenSource,
      completedCases,
    };
  }

  return {
    phase: "complete",
    isActive: false,
    isGeneratingTokens: false,
    badgeLabel: hasComplete ? "Cycle Complete" : "Trace Ready",
    badgeTone: "silver",
    activeStage,
    activeStageLabel,
    activeStageTone,
    activeCaseId,
    totalTokens,
    tokensPerSec: latestTps,
    liveTokenText,
    liveTokenSource,
    completedCases,
  };
}
