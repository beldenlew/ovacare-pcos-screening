/**
 * Atypical PCOS cluster detection — from analysis/pcos_analysis.ipynb.
 * k=2 clusters on 7 atypical cases (PCOS + Stage1 RF probability < 0.4).
 * Regenerate: cd analysis && python extract_atypical_clusters.py
 */
import clusterData from "./atypicalClusterData.json" with { type: "json" };

export const CLUSTER_PROFILES = Object.fromEntries(
  Object.values(clusterData.clusters).map((c) => [
    c.id,
    {
      id: c.id,
      name: c.name,
      prevalence: c.prevalence,
      pattern: c.pattern,
      whyMissed: c.whyMissed,
      primaryRec: c.primaryRec,
      doNotOrder: c.doNotOrder,
      rotterdam: c.rotterdam,
      followUp: c.followUp,
      centroid: c.centroid,
    },
  ])
);

const SYMPTOM_CENTROIDS = Object.fromEntries(
  Object.values(clusterData.clusters).map((c) => [
    c.id,
    {
      bmi: c.centroid.bmi,
      hirsutism: c.centroid.hirsutism,
      acanthosis: c.centroid.acanthosis,
      acne: c.centroid.acne,
      weightGain: 0,
      irregularCycle: c.centroid.irregularCycle,
      fastFood: c.centroid.fastFood,
    },
  ])
);

const SCORING_WEIGHTS = {
  irregularCycle: 2,
  hirsutism: 3,
  acanthosis: 3,
  weightGain: 3,
  acne: 1.5,
  hairLoss: 1,
  fastFood: 1.5,
  bmi25: 2,
  bmi30: 4,
};

// Same cut-offs as analysis/calculate_risk_thresholds.py. Scores can end in .5.
const RISK_THRESHOLDS = [
  { below: 5, level: "LOW", pcosRate: "8.5%" },
  { below: 11, level: "MEDIUM", pcosRate: "37.2%" },
  { below: 14, level: "HIGH", pcosRate: "81.2%" },
  { below: Infinity, level: "VERY HIGH", pcosRate: "90.9%" },
];

function parseYesNo(text) {
  const t = (text || "").toLowerCase();
  if (/\b(no|none|not|never|without|skip)\b/.test(t) && !/\b(yes|sometimes)\b/.test(t)) return false;
  if (/\b(yes|yeah|yep|have|often|always|excess|persistent|noticeable|dark|irregular|infrequent)\b/.test(t)) return true;
  if (/\b(sometimes|mild|occasional)\b/.test(t)) return true;
  return null;
}

function parseAge(text) {
  const m = (text || "").match(/(\d{2})/);
  if (m) return parseInt(m[1], 10);
  if (/18-24|18\s*[-–]\s*24/.test(text)) return 21;
  if (/25-30|25\s*[-–]\s*30/.test(text)) return 27;
  if (/31-35|31\s*[-–]\s*35/.test(text)) return 33;
  if (/35-44|35\s*[-–]\s*44/.test(text)) return 39;
  return null;
}

function parseBmi(text) {
  const t = (text || "").toLowerCase();
  // "BMI 25", "my BMI is 25", or just "25". A weight or a weight change isn't a BMI.
  const named = t.match(/bmi\D{0,12}(\d{2}(?:\.\d+)?)/);
  const isWeight = /\d\s*(kgs?|lbs?|pounds)\b(?!\s*\/)|gain|lost/.test(t);
  const m = named || (isWeight ? null : t.match(/\b(\d{2}(?:\.\d+)?)(?!\d)/));
  if (m && parseFloat(m[1]) <= 80) return parseFloat(m[1]);
  if (/obese|bmi.*3[0-9]|≥\s*30|over\s*30/.test(t)) return 32;
  if (/overweight|bmi.*2[5-9]|≥\s*25/.test(t)) return 27;
  if (/weight gain|gained weight/.test(t)) return 28;
  if (/normal weight|stable|healthy weight/.test(t)) return 22;
  if (/underweight/.test(t)) return 18;
  return null;
}

function parseIrregularCycle(text) {
  const t = (text || "").toLowerCase();
  // Q3 asks whether cycles are regular, so a bare "no" means irregular.
  if (/\bnot irregular/.test(t)) return false;
  if (/irregular|infrequent|unpredictable|>\s*45|amenorrhea|oligomenorrhea/.test(t)) return true;
  if (/(\bnot|n't)\s+(\w+\s+)?regular/.test(t)) return true;
  if (/regular|normal cycle/.test(t)) return false;
  if (/^\s*(no|nope|n)\b/.test(t)) return true;
  if (/^\s*(yes|yeah|yep|y)\b/.test(t)) return false;
  return null;
}

function parseFastFood(text) {
  const t = (text || "").toLowerCase();
  if (/fast food often|no exercise|sedentary|poor diet/.test(t)) return true;
  if (/healthy|exercise|balanced/.test(t)) return false;
  return parseYesNo(text);
}

export function parseAnswerByQuestion(qIndex, text) {
  switch (qIndex) {
    case 1:
      return { age: parseAge(text) };
    case 2:
      return { bmi: parseBmi(text), weightGain: /weight gain|gained/i.test(text || "") };
    case 3:
      return { irregularCycle: parseIrregularCycle(text) };
    case 4: {
      const m = (text || "").match(/(\d{2,3})/);
      return { cycleLength: m ? parseInt(m[1], 10) : null };
    }
    case 5:
      return { hirsutism: parseYesNo(text) };
    case 6:
      return { acanthosis: parseYesNo(text) };
    case 7:
      return { acne: parseYesNo(text) };
    case 8:
      return { hairLoss: parseYesNo(text) };
    case 9:
      return { fastFood: parseFastFood(text), sedentary: /no exercise|sedentary/i.test(text || "") };
    case 10:
      return { pelvicPain: parseYesNo(text) };
    default:
      return {};
  }
}

export function buildPatientProfile(userAnswers) {
  const profile = {
    age: null,
    bmi: null,
    irregularCycle: false,
    cycleLength: null,
    hirsutism: false,
    acanthosis: false,
    acne: false,
    hairLoss: false,
    weightGain: false,
    fastFood: false,
    sedentary: false,
    pelvicPain: false,
  };
  for (const ans of userAnswers) {
    Object.assign(profile, ans);
  }
  if (profile.weightGain === true && profile.bmi == null) profile.bmi = 28;
  return profile;
}

export function calculateSymptomScore(profile) {
  let score = 0;
  const breakdown = [];

  if (profile.irregularCycle) {
    score += SCORING_WEIGHTS.irregularCycle;
    breakdown.push({ item: "Irregular cycles", pts: SCORING_WEIGHTS.irregularCycle });
  }
  if (profile.hirsutism) {
    score += SCORING_WEIGHTS.hirsutism;
    breakdown.push({ item: "Hirsutism", pts: SCORING_WEIGHTS.hirsutism });
  }
  if (profile.acanthosis) {
    score += SCORING_WEIGHTS.acanthosis;
    breakdown.push({ item: "Acanthosis nigricans (metabolic)", pts: SCORING_WEIGHTS.acanthosis });
  }
  if (profile.weightGain) {
    score += SCORING_WEIGHTS.weightGain;
    breakdown.push({ item: "Weight gain", pts: SCORING_WEIGHTS.weightGain });
  }
  if (profile.acne) {
    score += SCORING_WEIGHTS.acne;
    breakdown.push({ item: "Acne", pts: SCORING_WEIGHTS.acne });
  }
  if (profile.hairLoss) {
    score += SCORING_WEIGHTS.hairLoss;
    breakdown.push({ item: "Hair loss", pts: SCORING_WEIGHTS.hairLoss });
  }
  if (profile.fastFood) {
    score += SCORING_WEIGHTS.fastFood;
    breakdown.push({ item: "Fast food / poor diet", pts: SCORING_WEIGHTS.fastFood });
  }
  if (profile.bmi != null) {
    if (profile.bmi >= 30) {
      score += SCORING_WEIGHTS.bmi30;
      breakdown.push({ item: `BMI ${profile.bmi.toFixed(1)} (≥30)`, pts: SCORING_WEIGHTS.bmi30 });
    } else if (profile.bmi >= 25) {
      score += SCORING_WEIGHTS.bmi25;
      breakdown.push({ item: `BMI ${profile.bmi.toFixed(1)} (≥25)`, pts: SCORING_WEIGHTS.bmi25 });
    }
  }

  return { score, breakdown };
}

export function getRiskLevel(score) {
  for (const t of RISK_THRESHOLDS) {
    if (score < t.below) return { level: t.level, pcosRate: t.pcosRate };
  }
  return { level: "VERY HIGH", pcosRate: "90.9%" };
}

function profileToVector(profile) {
  return {
    bmi: profile.bmi ?? 24,
    hirsutism: profile.hirsutism ? 1 : 0,
    acanthosis: profile.acanthosis ? 1 : 0,
    acne: profile.acne ? 1 : 0,
    weightGain: profile.weightGain ? 1 : 0,
    irregularCycle: profile.irregularCycle ? 1 : 0,
    fastFood: profile.fastFood ? 1 : 0,
  };
}

function distanceToCentroid(vec, centroid) {
  const keys = Object.keys(centroid);
  let d = 0;
  let n = 0;
  for (const k of keys) {
    const v = vec[k] ?? 0;
    const c = centroid[k] ?? 0;
    const rng = Math.max(Math.abs(c), 1);
    d += ((v - c) / rng) ** 2;
    n += 1;
  }
  return n > 0 ? Math.sqrt(d / n) : 999;
}

/** Part 4 cluster 0 vs 1 symptom rules (from notebook cluster means). */
function ruleBasedClusterScores(profile) {
  const s = { 0: 0, 1: 0 };

  // Cluster 0: Subclinical Androgenic — androgenic signs WITHOUT irregular cycles.
  // The "atypical" signal is that the model misses these because cycles are regular
  // (so the high-weight irregular_cycle score is absent), yet androgenic signs exist.
  if (profile.acanthosis) s[0] += 3;
  if (profile.acne) s[0] += 2;
  if (profile.hirsutism) s[0] += 1;
  // Key: regular cycles is what makes cluster 0 "subclinical" — penalise if irregular
  if (profile.irregularCycle) s[0] -= 4;

  // Cluster 1: Cycle-Dominant — irregular cycles with few androgenic signs.
  if (profile.irregularCycle) s[1] += 4;
  if (!profile.acanthosis && !profile.hirsutism) s[1] += 2;
  if (profile.bmi != null && profile.bmi < 24) s[1] += 1;

  return s;
}

export function matchAtypicalCluster(profile) {
  const vec = profileToVector(profile);
  const ruleScores = ruleBasedClusterScores(profile);
  const maxRule = Math.max(...Object.values(ruleScores));

  const dists = {};
  for (const [id, centroid] of Object.entries(SYMPTOM_CENTROIDS)) {
    dists[id] = distanceToCentroid(vec, centroid);
  }
  const nearest = Object.entries(dists).sort((a, b) => a[1] - b[1])[0];
  const clusterByDist = parseInt(nearest[0], 10);
  const dist = nearest[1];
  const clusterByRule = ruleScores[0] >= ruleScores[1] ? 0 : 1;

  if (maxRule < 3 && dist >= 1.5) {
    return { cluster: null, confidence: "NONE", matchStrength: 0, distances: dists, ruleScores };
  }

  const cluster = maxRule >= 3 ? clusterByRule : dist < 1.5 ? clusterByDist : null;
  const confidence =
    maxRule >= 5 ? "HIGH" : maxRule >= 3 || dist < 1.0 ? "MODERATE" : "LOW";

  return {
    cluster,
    confidence,
    matchStrength: maxRule,
    distances: dists,
    ruleScores,
  };
}

export function assessAtypicalPresentation(userMessages) {
  const answers = [];
  for (let i = 0; i < Math.min(userMessages.length, 10); i++) {
    answers.push(parseAnswerByQuestion(i + 1, userMessages[i]));
  }

  const profile = buildPatientProfile(answers);
  const { score, breakdown } = calculateSymptomScore(profile);
  const risk = getRiskLevel(score);
  const clusterMatch = matchAtypicalCluster(profile);
  const cluster = clusterMatch.cluster;
  const clusterInfo = cluster != null ? CLUSTER_PROFILES[cluster] : null;

  // Atypical detection mirrors the notebook definition:
  // "PCOS=1 AND Stage1_probability < 0.4" — i.e. patients the model MISSES.
  // Only flag atypical when the symptom score is genuinely low (≤6).
  // Medium/high scorers are typical PCOS and must never be labelled atypical.
  const lowScoreHidden = score <= 6 && cluster != null && clusterMatch.matchStrength >= 3;
  const isAtypical = lowScoreHidden && clusterMatch.confidence !== "NONE";

  return {
    profile,
    score,
    breakdown,
    risk,
    cluster,
    clusterInfo,
    clusterMatch,
    isAtypical,
    lowScoreHidden,
    meta: {
      source: clusterData.source,
      atypicalDefinition: clusterData.atypicalDefinition,
      atypicalCount: clusterData.atypicalCount,
      k: clusterData.k,
    },
  };
}

export function formatAtypicalReportBlock(assessment) {
  if (!assessment.isAtypical || assessment.cluster == null) return "";

  const c = assessment.clusterInfo;
  const lines = [
    "",
    "══════════════════════════════════════",
    "⚠ ATYPICAL PCOS PROFILE",
    `Cluster ${assessment.cluster}: ${c.name}`,
    `Dataset: ${c.prevalence}`,
    `Cohort: ${assessment.meta.atypicalCount} patients with ${assessment.meta.atypicalDefinition}`,
    "",
    `PATTERN: ${c.pattern}`,
    `WHY OFTEN MISSED: ${c.whyMissed}`,
    "",
    `PRIMARY RECOMMENDATION: ${c.primaryRec}`,
    `REASON: ${c.followUp}`,
    `Do NOT order: ${c.doNotOrder}`,
    `Rotterdam (atypical): ${c.rotterdam}`,
    `Match confidence: ${assessment.clusterMatch.confidence}`,
    "══════════════════════════════════════",
  ];
  return lines.join("\n");
}

export function extractUserMessagesFromHistory(conversationHistory) {
  return conversationHistory
    .filter((h) => h.role === "user")
    .map((h) => h.text)
    .filter(
      (t) =>
        !t.includes("PCOS_CONTEXT") &&
        !t.includes("Doctor provided:") &&
        t.length < 500
    );
}
