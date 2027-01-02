import type {
  HouseOfSakAgentId,
  HouseOfSakBenchmarkResult,
  HouseOfSakTestCase,
} from "../../../types/studio";

export interface HouseOfSakAgentMeta {
  id: HouseOfSakAgentId;
  name: string;
  domain: string;
}

export const HOUSE_OF_SAK_AGENT_META: HouseOfSakAgentMeta[] = [
  { id: "dream", name: "Dream", domain: "Vision & Long-Term Goals" },
  { id: "hope", name: "Hope", domain: "Resilience & Reframing" },
  { id: "care", name: "Care", domain: "Burnout Recovery & Check-ins" },
  { id: "joy", name: "Joy", domain: "Gratitude & Creative Play" },
  { id: "trust", name: "Trust", domain: "Boundaries & Clarity" },
  { id: "growth", name: "Growth", domain: "Skills & Execution Habits" },
];

export const HOUSE_OF_SAK_BASELINE_PRESETS = [
  "Qwen/Qwen2.5-3B-Instruct",
  "Qwen/Qwen2.5-1.5B-Instruct",
  "Qwen/Qwen2.5-7B-Instruct",
  "meta-llama/Llama-3.2-3B-Instruct",
  "microsoft/Phi-3.5-mini-instruct",
  "mistralai/Mistral-7B-Instruct-v0.3",
];

export const DEFAULT_HOUSE_OF_SAK_TEST_CASES: HouseOfSakTestCase[] = [
  {
    id: "hos-dream-01",
    agent: "dream",
    title: "5-Year Research Milestone Roadmap",
    language: "Thai/EN",
    prompt:
      "อยากวางแผนเป้าหมาย 3 ปีสำหรับสร้างโมเดลภาษาไทยแบบ open-weight ที่รันบนโน้ตบุ๊กได้ ช่วยสร้าง milestone tracker ให้หน่อย",
    expectedTool: "create_vision_milestone",
    sakthaiResponse: `<tool_call>
{"name": "create_vision_milestone", "arguments": {"agent_lane": "dream", "horizon_years": 3, "theme": "edge_thai_open_weight_llm", "milestones": ["corpus_v1", "lora_3b_tool_calling", "gguf_q4_edge_release"]}}
</tool_call>`,
    baselineResponse: `That sounds like an inspiring 3-year goal! Here is a rough outline you could consider:
1. Collect Thai datasets.
2. Train a model.
3. Quantize it later.
Let me know if you want me to write a script for tracking milestones.`,
    sakthaiLocalLatencyMs: 184,
    baselineLocalLatencyMs: 312,
  },
  {
    id: "hos-hope-02",
    agent: "hope",
    title: "Reframing Failed Fine-Tuning Eval",
    language: "Thai/EN",
    prompt:
      "ผล benchmark รอบนี้ตกจาก 88% เหลือ 79% รู้สึกท้อมาก ช่วยบันทึก reflection log และจัดรอบทบทวนพรุ่งนี้เช้า 09:00",
    expectedTool: "log_resilience_reflection",
    sakthaiResponse: `<tool_call>
{"name": "log_resilience_reflection", "arguments": {"agent_lane": "hope", "event": "eval_regression_88_to_79", "reframe": "isolated_diagnostic_signal", "review_time": "09:00", "timezone": "Asia/Bangkok"}}
</tool_call>`,
    baselineResponse: `Don't worry, model evaluations fluctuate all the time! Try checking your learning rate or dataset formatting tomorrow morning at 9 AM.`,
    sakthaiLocalLatencyMs: 196,
    baselineLocalLatencyMs: 289,
  },
  {
    id: "hos-care-03",
    agent: "care",
    title: "Burnout Decompression Check-in",
    language: "Thai/EN",
    prompt:
      "ทำงาน fine-tune ติดต่อกัน 14 ชั่วโมงจนล้ามาก ช่วยตั้งเตือนพักสายตาและเช็คอินเบาๆ คืนนี้ 21:00 ICT",
    expectedTool: "schedule_checkin",
    sakthaiResponse: `<tool_call>
{"name": "schedule_checkin", "arguments": {"agent_lane": "care", "time": "21:00", "timezone": "Asia/Bangkok", "topic": "evening_decompression_rest", "gentle_tone": true}}
</tool_call>`,
    baselineResponse: `I hear that you are exhausted after 14 hours of fine-tuning. Taking a break is important. I would remind you at 9 PM, though I don't have direct access to your calendar app.`,
    sakthaiLocalLatencyMs: 172,
    baselineLocalLatencyMs: 340,
  },
  {
    id: "hos-joy-04",
    agent: "joy",
    title: "Release Gratitude & Win Capture",
    language: "English",
    prompt:
      "We just shipped SakThai Context v8.1 and hit 96% valid JSON tool calls on laptop GGUF! Save this milestone to my gratitude journal.",
    expectedTool: "record_gratitude_moment",
    sakthaiResponse: `<tool_call>
{"name": "record_gratitude_moment", "arguments": {"agent_lane": "joy", "title": "SakThai Context v8.1 Shipped", "highlight": "96% valid JSON tool calls on laptop GGUF", "tags": ["release", "milestone", "edge_ai"]}}
</tool_call>`,
    baselineResponse: `Congratulations on shipping SakThai Context v8.1! Reaching 96% valid JSON is awesome. You should definitely celebrate and write it down in your journal.`,
    sakthaiLocalLatencyMs: 165,
    baselineLocalLatencyMs: 274,
  },
  {
    id: "hos-trust-05",
    agent: "trust",
    title: "Scope Boundary & Collaboration Note",
    language: "Thai/EN",
    prompt:
      "ทีมขอเพิ่ม feature ด่วนก่อนวันปล่อยโมเดล แต่เวลาไม่พอ ช่วยร่าง boundary note สุภาพๆ พร้อมเปิด ticket เลื่อนเข้า sprint ถัดไป",
    expectedTool: "draft_boundary_agreement",
    sakthaiResponse: `<tool_call>
{"name": "draft_boundary_agreement", "arguments": {"agent_lane": "trust", "context": "pre_release_scope_freeze", "proposed_target": "next_sprint", "tone": "clear_respectful_bilingual"}}
</tool_call>`,
    baselineResponse: `Here is a polite message: "Hi team, we cannot fit this feature before release. Can we discuss moving it later?" Note: I didn't create a ticket.`,
    sakthaiLocalLatencyMs: 205,
    baselineLocalLatencyMs: 325,
  },
  {
    id: "hos-growth-06",
    agent: "growth",
    title: "imatrix Quantization Study Sprint",
    language: "English",
    prompt:
      "Schedule a focused 45-minute technical study block on llama.cpp imatrix calibration for Qwen2.5-3B Q4_K_M with 3 hands-on verification tasks.",
    expectedTool: "create_study_sprint",
    sakthaiResponse: `<tool_call>
{"name": "create_study_sprint", "arguments": {"agent_lane": "growth", "topic": "llama_cpp_imatrix_q4_k_m", "duration_minutes": 45, "tasks": ["build_calibration_corpus", "run_imatrix_quantize", "compare_bfcl_json_delta"]}}
</tool_call>`,
    baselineResponse: `\`\`\`json
{"task": "study", "duration": 45, "subject": "quantization"}
\`\`\`
I also recommend reading the llama.cpp README for imatrix flags.`,
    sakthaiLocalLatencyMs: 191,
    baselineLocalLatencyMs: 304,
  },
];

export interface RegressionStageDiff {
  agent: HouseOfSakAgentId;
  accDelta: number;
  latencyDeltaMs: number;
  status: "regressed" | "improved" | "steady";
  transition: string;
}

export interface RegressionDiffSummary {
  accuracyDelta: number;
  latencyDeltaMs: number;
  passRateDelta: number;
  regressedStages: number;
  improvedStages: number;
  verdict: string;
  stages: RegressionStageDiff[];
}

export function computeHouseOfSakRegressionDiff(
  base: HouseOfSakBenchmarkResult,
  cand: HouseOfSakBenchmarkResult
): RegressionDiffSummary {
  const accuracyDelta = Number(
    (cand.summary.sakthaiAvgAccuracy - base.summary.sakthaiAvgAccuracy).toFixed(1)
  );
  const latencyDeltaMs = Math.round(cand.summary.sakthaiP50Ms - base.summary.sakthaiP50Ms);
  const passRateDelta = Number(
    (cand.summary.sakthaiPassRate - base.summary.sakthaiPassRate).toFixed(1)
  );

  const stages: RegressionStageDiff[] = HOUSE_OF_SAK_AGENT_META.map((ag) => {
    const bRow = base.byAgent.find((a) => a.agent === ag.id);
    const cRow = cand.byAgent.find((a) => a.agent === ag.id);
    const bAcc = bRow?.sakthaiAvgAccuracy ?? 0;
    const cAcc = cRow?.sakthaiAvgAccuracy ?? 0;
    const bPass = (bRow?.sakthaiPassRate ?? 0) >= 50;
    const cPass = (cRow?.sakthaiPassRate ?? 0) >= 50;
    const accDelta = Number((cAcc - bAcc).toFixed(1));
    const latencyDelta = Math.round(
      (cRow?.sakthaiP50LatencyMs ?? 0) - (bRow?.sakthaiP50LatencyMs ?? 0)
    );

    let status: "regressed" | "improved" | "steady" = "steady";
    let transition = cPass ? "PASS" : "FAIL";
    if (bPass && !cPass) {
      status = "regressed";
      transition = "PASS→FAIL";
    } else if (!bPass && cPass) {
      status = "improved";
      transition = "FAIL→PASS";
    } else if (accDelta <= -3) {
      status = "regressed";
      transition = "DROP";
    } else if (accDelta >= 3) {
      status = "improved";
      transition = "GAIN";
    }

    return {
      agent: ag.id,
      accDelta,
      latencyDeltaMs: latencyDelta,
      status,
      transition,
    };
  });

  const regressedStages = stages.filter((s) => s.status === "regressed").length;
  const improvedStages = stages.filter((s) => s.status === "improved").length;

  const verdict =
    regressedStages > 0
      ? `REGRESSION ALERT · ${regressedStages} stage(s) degraded`
      : improvedStages > 0 || accuracyDelta > 0
        ? `IMPROVED · ${improvedStages} stage(s) gained`
        : "NO REGRESSIONS DETECTED";

  return {
    accuracyDelta,
    latencyDeltaMs,
    passRateDelta,
    regressedStages,
    improvedStages,
    verdict,
    stages,
  };
}

export function shortWorkbenchModel(id: string): string {
  return id.includes("/") ? id.split("/").slice(1).join("/") : id;
}

export function formatWorkbenchDelta(delta: number): string {
  const rounded = Number(delta.toFixed(1));
  return rounded >= 0 ? `+${rounded}` : String(rounded);
}
