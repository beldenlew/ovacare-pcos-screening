/**
 * differentialBloodTests.js
 *
 * Maps chatbot patient answers → differential condition probabilities →
 * condition-specific blood test recommendations.
 *
 * Logic mirrors the probabilistic model in pcos_differential_tool.html,
 * adapted to work from free-text chatbot answers (Q1–Q10).
 */
import { buildPatientProfile, parseAnswerByQuestion } from "./atypicalClusterDetection.js";

// ─────────────────────────────────────────────────────────────────────────────
// CONDITION → BLOOD TEST INVESTIGATIONS
// Sourced directly from pcos_differential_tool.html INVESTIGATIONS object
// ─────────────────────────────────────────────────────────────────────────────
export const DIFFERENTIAL_INVESTIGATIONS = {
  Endometriosis: {
    label: "Endometriosis",
    emoji: "🔴",
    tests: [
      "CA-125 (elevated in moderate–severe endometriosis; low sensitivity for early disease)",
      "Pelvic ultrasound (endometrioma: classic ground-glass cyst)",
      "MRI pelvis if ultrasound inconclusive (deep infiltrating endometriosis mapping)",
    ],
    rationale:
      "Pelvic pain without hyperandrogenism is the key distinguishing feature from PCOS.",
  },
  Hypothyroidism: {
    label: "Hypothyroidism",
    emoji: "🔵",
    tests: [
      "TSH + free T4 (must exclude before confirming PCOS — Rotterdam requirement)",
      "Anti-TPO + anti-thyroglobulin antibodies (Hashimoto's thyroiditis)",
      "Full thyroid function panel",
    ],
    rationale:
      "Shared symptoms (irregular cycles, weight gain, hair loss, fatigue) are thyroid-mediated, not androgen-driven.",
  },
  Hyperprolactinemia: {
    label: "Hyperprolactinemia",
    emoji: "🟣",
    tests: [
      "Fasting serum prolactin (PRL) — repeat if >25 ng/mL to rule out stress elevation",
      "MRI pituitary with gadolinium contrast if PRL confirmed elevated",
      "LH + FSH (suppressed LH distinguishes from PCOS)",
    ],
    rationale:
      "Elevated prolactin suppresses GnRH → oligomenorrhoea/amenorrhoea without hyperandrogenism.",
  },
  "Non-Classical CAH": {
    label: "Non-Classical CAH",
    emoji: "🟢",
    tests: [
      "Early morning 17-hydroxyprogesterone (<9am, Day 3–5 of cycle) — key distinguishing test",
      "ACTH stimulation test (250μg synacthen IV) if 17-OHP is 2–10 ng/mL",
      "DHEAS + androstenedione + testosterone panel",
    ],
    rationale:
      "21-hydroxylase deficiency causes androgen excess phenotypically identical to PCOS — hirsutism, acne, oligomenorrhoea.",
  },
  "Premature Ovarian Insufficiency": {
    label: "Premature Ovarian Insufficiency (POI)",
    emoji: "🟡",
    tests: [
      "FSH (repeat ≥4 weeks apart — ESHRE 2016 requires 2× FSH >25 mIU/mL)",
      "AMH (depleted ovarian reserve marker; very low in POI)",
      "Oestradiol (E2) — low in POI vs. normal/elevated in PCOS",
      "Karyotype if age <30 (Turner syndrome mosaic 45X/46XX)",
    ],
    rationale:
      "Hormonal pattern is the OPPOSITE of PCOS: high FSH, very low AMH, hypo-oestrogenic state.",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// SYMPTOM EXTRACTION
// Parses the array of patient free-text answers (Q1–Q10) into a symptom map
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Extracts a structured symptom object from the chatbot's collected answers.
 * @param {string[]} userAnswers - Array of patient answers in order Q1–Q10
 * @returns {{ symptoms: object, bmi: number|null }}
 */
export function extractSymptomsFromAnswers(userAnswers) {
  const text = userAnswers.join(" ").toLowerCase();
  const profile = buildPatientProfile(
    userAnswers.map((answer, i) => parseAnswerByQuestion(i + 1, answer))
  );

  // Symptoms the chatbot asks about directly (Q2–Q9)
  const symptoms = {};
  if (profile.irregularCycle) symptoms.irregular_cycles = true;
  if (profile.hirsutism) symptoms.hirsutism = true;
  if (profile.acanthosis) symptoms.skin_darkening = true;
  if (profile.acne) symptoms.acne = true;
  if (profile.hairLoss) symptoms.hair_loss = true;
  if (profile.weightGain) symptoms.weight_gain = true;
  if (profile.fastFood) symptoms.fast_food = true;

  // Symptoms only picked up if the doctor mentions them
  if (/no period|absent period|amenorrh|haven.t had|stopped period/i.test(text)) {
    symptoms.amenorrhoea = true;
  }

  // Pelvic pain (Q10)
  if (/pelvic pain|chronic pain|cramp|dysmenorrh|painful period|pain during/i.test(text)) {
    symptoms.pelvic_pain = true;
  }

  // Fatigue
  if (/fatigue|tired|exhausted|low energy/i.test(text)) {
    symptoms.fatigue = true;
  }

  // Infertility
  if (/infertil|difficulty conceiv|trying to conceive|can.t get pregnant/i.test(text)) {
    symptoms.infertility = true;
  }

  return { symptoms, bmi: profile.bmi };
}

// ─────────────────────────────────────────────────────────────────────────────
// PROBABILISTIC SCORING
// Mirrors computeProbs() from pcos_differential_tool.html
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Computes differential condition probabilities from symptoms.
 * @param {object} syms - Symptom flags object
 * @param {number|null} bmi
 * @returns {object} - Normalised probability map per condition
 */
export function computeDifferentialProbs(syms, bmi) {
  const p = {
    PCOS: 0.12,
    Endometriosis: 0.10,
    Hypothyroidism: 0.08,
    Hyperprolactinemia: 0.06,
    "Non-Classical CAH": 0.05,
    "Premature Ovarian Insufficiency": 0.04,
    Healthy: 0.55,
  };

  if (syms.hirsutism) {
    p["PCOS"] += 0.18;
    p["Non-Classical CAH"] += 0.18;
    p["Endometriosis"] -= 0.04;
    p["Hypothyroidism"] -= 0.04;
    p["Hyperprolactinemia"] -= 0.04;
    p["Healthy"] -= 0.12;
  }
  if (syms.acne) {
    p["PCOS"] += 0.10;
    p["Non-Classical CAH"] += 0.10;
  }
  if (syms.skin_darkening) {
    p["PCOS"] += 0.14;
    p["Healthy"] -= 0.10;
  }
  if (syms.irregular_cycles) {
    p["PCOS"] += 0.08;
    p["Endometriosis"] += 0.06;
    p["Hypothyroidism"] += 0.06;
    p["Hyperprolactinemia"] += 0.07;
    p["Premature Ovarian Insufficiency"] += 0.06;
    p["Healthy"] -= 0.16;
  }
  if (syms.amenorrhoea) {
    p["Premature Ovarian Insufficiency"] += 0.13;
    p["Hyperprolactinemia"] += 0.11;
    p["PCOS"] += 0.05;
    p["Healthy"] -= 0.12;
  }
  if (syms.pelvic_pain) {
    p["Endometriosis"] += 0.22;
    p["PCOS"] += 0.04;
    p["Healthy"] -= 0.08;
  }
  if (syms.infertility) {
    p["Endometriosis"] += 0.09;
    p["PCOS"] += 0.07;
    p["Premature Ovarian Insufficiency"] += 0.08;
    p["Healthy"] -= 0.08;
  }
  if (syms.weight_gain) {
    p["PCOS"] += 0.07;
    p["Hypothyroidism"] += 0.13;
  }
  if (syms.hair_loss) {
    p["Hypothyroidism"] += 0.11;
    p["PCOS"] += 0.04;
  }
  if (syms.fatigue) {
    p["Hypothyroidism"] += 0.09;
  }
  if (syms.fast_food) {
    p["PCOS"] += 0.05;
  }

  if (bmi !== null) {
    if (bmi >= 30) {
      p["PCOS"] += 0.07;
      p["Hypothyroidism"] += 0.04;
    } else if (bmi >= 25) {
      p["PCOS"] += 0.04;
      p["Hypothyroidism"] += 0.02;
    }
  }

  // No androgen signs → lower androgen-related conditions
  if (!syms.hirsutism && !syms.acne && !syms.skin_darkening) {
    p["Non-Classical CAH"] -= 0.04;
    p["PCOS"] -= 0.04;
  }
  if (syms.pelvic_pain && !syms.hirsutism) {
    p["Endometriosis"] += 0.06;
  }

  // Normalise — clip negatives, sum to 1
  const total = Object.values(p).reduce((a, b) => a + Math.max(0, b), 0);
  const norm = {};
  for (const k in p) norm[k] = Math.max(0, p[k]) / total;
  return norm;
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN EXPORT: Generate blood test recommendation block
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Threshold: only recommend additional tests if a non-PCOS condition
 * reaches at least this probability (avoids noise for very low scores).
 */
const MIN_PROB_THRESHOLD = 0.12;

/**
 * Analyses patient answers and returns a formatted recommendation block
 * for additional blood tests based on the most likely co-condition.
 *
 * @param {string[]} userAnswers - Array of patient free-text answers (Q1–Q10)
 * @returns {string|null} - Formatted text block, or null if no strong signal
 */
export function generateDifferentialBloodTestBlock(userAnswers) {
  if (!userAnswers || userAnswers.length < 5) return null;

  const { symptoms, bmi } = extractSymptomsFromAnswers(userAnswers);
  const probs = computeDifferentialProbs(symptoms, bmi);

  // Sort non-PCOS, non-Healthy conditions by probability descending
  const candidates = Object.entries(probs)
    .filter(([cond]) => cond !== "PCOS" && cond !== "Healthy")
    .sort((a, b) => b[1] - a[1]);

  if (!candidates.length) return null;

  const [topCond, topProb] = candidates[0];
  const [secondCond, secondProb] = candidates[1] || [null, 0];

  // Only surface if probability is meaningful
  if (topProb < MIN_PROB_THRESHOLD) return null;

  const info = DIFFERENTIAL_INVESTIGATIONS[topCond];
  if (!info) return null;

  const pct = Math.round(topProb * 100);
  const secondInfo = secondCond && secondProb >= MIN_PROB_THRESHOLD
    ? DIFFERENTIAL_INVESTIGATIONS[secondCond]
    : null;

  let block = `\n\n---\n🧪 **ADDITIONAL BLOOD TESTS — DIFFERENTIAL OVERLAP DETECTED**\n\n`;
  block += `Based on the patient's symptom profile, there is a **${pct}% overlap** with **${info.label}** alongside PCOS.\n`;
  block += `*Typical pattern, not this patient's results: ${info.rationale}*\n\n`;
  block += `**Recommended tests to rule out ${info.label}:**\n`;
  info.tests.forEach((t, i) => {
    block += `${i + 1}. ${t}\n`;
  });

  if (secondInfo) {
    const secondPct = Math.round(secondProb * 100);
    block += `\n**Also consider ruling out ${secondInfo.label}** (${secondPct}% overlap):\n`;
    secondInfo.tests.slice(0, 2).forEach((t, i) => {
      block += `${i + 1}. ${t}\n`;
    });
  }

  block += `\n⚠️ *Use the Differential Diagnosis tab for full workup details.*`;

  return block;
}
