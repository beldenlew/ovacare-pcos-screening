import { useState, useRef, useEffect } from "react";
import { callGemini, hasApiKey } from "./gemini";
import {
  assessAtypicalPresentation,
  formatAtypicalReportBlock,
} from "./atypicalClusterDetection";
import { generateDifferentialBloodTestBlock } from "./differentialBloodTests";

// ─────────────────────────────────────────────
// DATA GROUNDED IN BIOHACKATHON.IPYNB ANALYSIS
// ─────────────────────────────────────────────
// From the Random Forest model with labs and ultrasound (test AUC 0.950):
// Top features: Follicle No (most important), Skin darkening, Hair growth,
// Weight gain, AMH, BMI, FSH/LH, LH, TSH, Vit D3

const PCOS_CONTEXT = `
You are OvaCare AI Clinical Assistant for doctors.

QUESTIONS (ask in order):
Q1: Patient age
Q2: BMI or weight status
Q3: Menstrual cycle regularity
Q4: Cycle length
Q5: Excess hair growth (hirsutism)
Q6: Skin darkening (acanthosis)
Q7: Persistent acne
Q8: Hair loss
Q9: Diet & exercise

SCORING:
Irregular cycles: 2pts | Hirsutism: 3pts | Skin darkening: 3pts | Weight gain: 3pts
Acne: 1.5pts | Hair loss: 1pt | BMI≥25: 2pts, BMI≥30: 4pts | Fast food: 1.5pts

RISK CLASSIFICATION & TEST RECOMMENDATIONS (VALIDATED ON 541 PATIENTS):
LOW (under 5 pts): 8.5% PCOS rate. No tests needed. Annual monitoring.
MEDIUM (5 to under 11 pts): 37.2% PCOS rate. Follow PRIMARY RECOMMENDATION below. GP consultation. IMPORTANT: Use Differential Diagnosis tab to rule out other conditions.
HIGH (11 to under 14 pts): 81.2% PCOS rate. Follow PRIMARY RECOMMENDATION below. Urgent evaluation. IMPORTANT: Use Differential Diagnosis tab to rule out thyroid, endometriosis, and other mimics.
VERY HIGH (14 pts or more): 90.9% PCOS rate. Follow PRIMARY RECOMMENDATION below. Immediate referral. IMPORTANT: Use Differential Diagnosis tab to exclude other conditions before confirming PCOS.

ATYPICAL PCOS CLUSTERS: Only report if the MANDATORY ATYPICAL CLUSTER section is present in the report prompt. Do NOT self-assign clusters based on symptoms.

ROTTERDAM CRITERIA (for final report):
HA (Hyperandrogenism): Hirsutism, acne, or hair loss (clinical) OR elevated androgens (biochemical)
OA (Ovulatory dysfunction): Irregular cycles (>35 days or <21 days) or amenorrhea
PCO (Polycystic ovaries): ≥12 follicles per ovary or ovarian volume >10mL
NOTE: Acanthosis nigricans is a METABOLIC marker (insulin resistance), NOT a Rotterdam criterion

Be brief and professional.
`;

// ─────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────
const styles = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@300;400;500;600&display=swap');

  * { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --rose-50: #fff1f2;
    --rose-100: #ffe4e6;
    --rose-200: #fecdd3;
    --rose-400: #fb7185;
    --rose-500: #f43f5e;
    --rose-600: #e11d48;
    --rose-700: #be123c;
    --plum-800: #3b0764;
    --plum-900: #2e0d52;
    --lilac: #c084fc;
    --lilac-light: #e9d5ff;
    --cream: #fdf8f5;
    --warm-gray: #9d8f8f;
    --text-primary: #1a0a0a;
    --text-secondary: #6b5b5b;
  }

  body {
    font-family: 'DM Sans', sans-serif;
    background: var(--cream);
    min-height: 100vh;
    overflow-x: hidden;
  }

  .app-wrapper {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: linear-gradient(160deg, #fff1f2 0%, #fdf8f5 40%, #f5f0ff 100%);
    position: relative;
  }

  .app-wrapper::before {
    content: '';
    position: fixed;
    top: -200px;
    right: -200px;
    width: 600px;
    height: 600px;
    background: radial-gradient(circle, rgba(192,132,252,0.12) 0%, transparent 70%);
    pointer-events: none;
    z-index: 0;
  }

  .app-wrapper::after {
    content: '';
    position: fixed;
    bottom: -100px;
    left: -100px;
    width: 400px;
    height: 400px;
    background: radial-gradient(circle, rgba(244,63,94,0.08) 0%, transparent 70%);
    pointer-events: none;
    z-index: 0;
  }

  /* HEADER */
  .header {
    position: sticky;
    top: 0;
    z-index: 100;
    background: rgba(255,255,255,0.85);
    backdrop-filter: blur(16px);
    border-bottom: 1px solid rgba(244,63,94,0.12);
    padding: 14px 24px;
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .header-logo {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: linear-gradient(135deg, #f43f5e, #c084fc);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
    flex-shrink: 0;
    box-shadow: 0 4px 12px rgba(244,63,94,0.3);
  }

  .header-text h1 {
    font-family: 'DM Serif Display', serif;
    font-size: 20px;
    color: var(--text-primary);
    line-height: 1;
  }

  .header-text p {
    font-size: 11px;
    color: var(--warm-gray);
    font-weight: 400;
    letter-spacing: 0.5px;
    margin-top: 2px;
  }

  .header-badge {
    margin-left: auto;
    background: linear-gradient(135deg, rgba(244,63,94,0.1), rgba(192,132,252,0.1));
    border: 1px solid rgba(244,63,94,0.2);
    border-radius: 20px;
    padding: 4px 12px;
    font-size: 11px;
    font-weight: 500;
    color: var(--rose-600);
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .status-dot {
    width: 6px;
    height: 6px;
    background: #22c55e;
    border-radius: 50%;
    animation: pulse-dot 2s infinite;
  }

  @keyframes pulse-dot {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.6; transform: scale(0.8); }
  }

  /* PROGRESS */
  .progress-bar-container {
    padding: 10px 24px 6px;
    background: rgba(255,255,255,0.6);
    border-bottom: 1px solid rgba(244,63,94,0.06);
  }

  .progress-labels {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--warm-gray);
    margin-bottom: 6px;
  }

  .progress-bar {
    height: 4px;
    background: rgba(244,63,94,0.12);
    border-radius: 2px;
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #f43f5e, #c084fc);
    border-radius: 2px;
    transition: width 0.5s ease;
  }

  /* CHAT AREA */
  .chat-area {
    flex: 1;
    overflow-y: auto;
    padding: 24px 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    position: relative;
    z-index: 1;
    scroll-behavior: smooth;
  }

  /* MESSAGES */
  .message {
    display: flex;
    gap: 10px;
    max-width: 80%;
    animation: fadeSlideIn 0.3s ease;
  }

  @keyframes fadeSlideIn {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .message.user {
    margin-left: auto;
    flex-direction: row-reverse;
  }

  .message-avatar {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    flex-shrink: 0;
    align-self: flex-end;
  }

  .message.ai .message-avatar {
    background: linear-gradient(135deg, #f43f5e, #c084fc);
    box-shadow: 0 3px 10px rgba(244,63,94,0.25);
  }

  .message.user .message-avatar {
    background: linear-gradient(135deg, #7c3aed, #4f46e5);
    box-shadow: 0 3px 10px rgba(124,58,237,0.25);
  }

  .message-bubble {
    padding: 12px 16px;
    border-radius: 16px;
    font-size: 14px;
    line-height: 1.65;
    color: var(--text-primary);
  }

  .message.ai .message-bubble {
    background: white;
    border-bottom-left-radius: 4px;
    box-shadow: 0 2px 12px rgba(0,0,0,0.06);
    border: 1px solid rgba(244,63,94,0.08);
  }

  .message.user .message-bubble {
    background: linear-gradient(135deg, #f43f5e, #e11d48);
    border-bottom-right-radius: 4px;
    color: white;
    box-shadow: 0 2px 12px rgba(244,63,94,0.3);
  }

  /* RESULT CARD */
  .result-card {
    border-radius: 20px;
    padding: 20px;
    margin-top: 4px;
    border: 1px solid;
    animation: fadeSlideIn 0.4s ease;
  }

  .result-card.low {
    background: linear-gradient(135deg, rgba(34,197,94,0.08), rgba(16,185,129,0.08));
    border-color: rgba(34,197,94,0.3);
  }

  .result-card.medium {
    background: linear-gradient(135deg, rgba(245,158,11,0.08), rgba(234,179,8,0.08));
    border-color: rgba(245,158,11,0.3);
  }

  .result-card.high {
    background: linear-gradient(135deg, rgba(244,63,94,0.08), rgba(192,132,252,0.08));
    border-color: rgba(244,63,94,0.3);
  }

  .result-card.very-high {
    background: linear-gradient(135deg, rgba(190,18,60,0.1), rgba(244,63,94,0.12));
    border-color: rgba(190,18,60,0.4);
  }

  .result-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    border-radius: 20px;
    font-weight: 600;
    font-size: 13px;
    margin-bottom: 12px;
  }

  .result-card.low .result-badge { background: rgba(34,197,94,0.15); color: #15803d; }
  .result-card.medium .result-badge { background: rgba(245,158,11,0.15); color: #b45309; }
  .result-card.high .result-badge { background: rgba(244,63,94,0.15); color: #be123c; }
  .result-card.very-high .result-badge { background: rgba(190,18,60,0.2); color: #9f1239; }

  /* TYPING INDICATOR */
  .typing-indicator {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 14px 16px;
    background: white;
    border-radius: 16px;
    border-bottom-left-radius: 4px;
    box-shadow: 0 2px 12px rgba(0,0,0,0.06);
    border: 1px solid rgba(244,63,94,0.08);
    width: fit-content;
  }

  .typing-dot {
    width: 7px;
    height: 7px;
    background: var(--rose-400);
    border-radius: 50%;
    animation: typingBounce 1.2s infinite;
  }

  .typing-dot:nth-child(2) { animation-delay: 0.15s; }
  .typing-dot:nth-child(3) { animation-delay: 0.3s; }

  @keyframes typingBounce {
    0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
    30% { transform: translateY(-6px); opacity: 1; }
  }

  /* INPUT AREA */
  .input-area {
    position: sticky;
    bottom: 0;
    z-index: 100;
    background: rgba(255,255,255,0.92);
    backdrop-filter: blur(16px);
    border-top: 1px solid rgba(244,63,94,0.1);
    padding: 14px 20px 18px;
  }

  .quick-replies {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }

  .quick-reply-btn {
    padding: 6px 14px;
    border-radius: 20px;
    font-size: 12px;
    font-family: 'DM Sans', sans-serif;
    font-weight: 500;
    cursor: pointer;
    border: 1px solid rgba(244,63,94,0.25);
    background: rgba(244,63,94,0.06);
    color: var(--rose-600);
    transition: all 0.2s;
  }

  .quick-reply-btn:hover {
    background: rgba(244,63,94,0.12);
    border-color: rgba(244,63,94,0.4);
    transform: translateY(-1px);
  }

  .input-row {
    display: flex;
    gap: 10px;
    align-items: flex-end;
  }

  .text-input {
    flex: 1;
    min-height: 44px;
    max-height: 120px;
    padding: 11px 16px;
    border-radius: 14px;
    border: 1.5px solid rgba(244,63,94,0.2);
    background: white;
    font-family: 'DM Sans', sans-serif;
    font-size: 14px;
    color: var(--text-primary);
    resize: none;
    outline: none;
    transition: border-color 0.2s, box-shadow 0.2s;
    line-height: 1.5;
  }

  .text-input:focus {
    border-color: var(--rose-400);
    box-shadow: 0 0 0 3px rgba(244,63,94,0.1);
  }

  .text-input::placeholder { color: #c4b0b0; }

  .send-btn {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    border: none;
    background: linear-gradient(135deg, #f43f5e, #e11d48);
    color: white;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;
    flex-shrink: 0;
    box-shadow: 0 4px 12px rgba(244,63,94,0.35);
  }

  .send-btn:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 6px 16px rgba(244,63,94,0.4);
  }

  .send-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
  }

  .disclaimer {
    text-align: center;
    font-size: 10px;
    color: var(--warm-gray);
    margin-top: 8px;
    line-height: 1.4;
  }

  /* WELCOME CARD */
  .welcome-card {
    background: white;
    border-radius: 20px;
    padding: 22px;
    border: 1px solid rgba(244,63,94,0.1);
    box-shadow: 0 4px 24px rgba(0,0,0,0.05);
    margin-bottom: 4px;
  }

  .welcome-card h2 {
    font-family: 'DM Serif Display', serif;
    font-size: 22px;
    color: var(--text-primary);
    margin-bottom: 8px;
  }

  .welcome-card p {
    font-size: 13px;
    color: var(--text-secondary);
    line-height: 1.6;
  }

  .data-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 14px;
  }

  .data-chip {
    padding: 4px 10px;
    border-radius: 12px;
    font-size: 11px;
    font-weight: 500;
    background: rgba(244,63,94,0.07);
    color: var(--rose-600);
    border: 1px solid rgba(244,63,94,0.15);
  }

  /* Scrollbar */
  .chat-area::-webkit-scrollbar { width: 4px; }
  .chat-area::-webkit-scrollbar-track { background: transparent; }
  .chat-area::-webkit-scrollbar-thumb { background: rgba(244,63,94,0.2); border-radius: 2px; }

  /* Markdown-like in bubbles */
  .message-bubble strong { font-weight: 600; }
  .message-bubble em { font-style: italic; }

  /* PDF Print Styles */
  @media print {
    .header, .input-area, .progress-bar-container { display: none; }
    .chat-area { padding: 20px; }
    .message.user { display: none; }
    .message.ai .message-avatar { display: none; }
    .message.ai .message-bubble { 
      box-shadow: none; 
      border: 1px solid #ddd;
      page-break-inside: avoid;
    }
    .result-card { 
      page-break-inside: avoid;
      border: 2px solid #333;
    }
    body { background: white; }
    .app-wrapper { background: white; }
    .app-wrapper::before, .app-wrapper::after { display: none; }
  }

  @media (max-width: 600px) {
    .message { max-width: 92%; }
    .header { padding: 12px 16px; }
    .chat-area { padding: 16px 12px; }
  }
`;

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
function formatMessage(text) {
  // Simple markdown-like formatting
  return text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/\n/g, "<br/>");
}

function getRiskEmoji(level) {
  if (level === "very-high") return "🚨";
  if (level === "high") return "⚠️";
  if (level === "medium") return "🔶";
  return "✅";
}

function getRiskLabel(level) {
  if (level === "very-high") return "VERY HIGH RISK — Urgent Workup";
  if (level === "high") return "HIGH RISK — Action Needed";
  if (level === "medium") return "MEDIUM RISK — Consult a Doctor";
  return "LOW RISK — Monitor Annually";
}

// The app asks these itself, so none can be skipped or reworded.
const QUESTIONS = [
  "What is the patient's age?",
  "What is the patient's BMI or weight status?",
  "Are the patient's menstrual cycles regular?",
  "What is the patient's typical cycle length, in days?",
  "Does the patient have excess hair growth (hirsutism)?",
  "Does the patient have skin darkening (acanthosis nigricans)?",
  "Does the patient have persistent acne?",
  "Does the patient have hair loss (alopecia)?",
  "How are the patient's diet and exercise?",
];

const askQuestion = (n) => `**Q${n}: ${QUESTIONS[n - 1]}**`;

// Keeps the model's short acknowledgement and drops any question it adds.
function shortLine(text, fallback) {
  const line = (text || "").trim().split("\n")[0];
  return line && line.length <= 160 && !line.includes("?") ? line : fallback;
}

// These replies only put the cursor in the text box.
const TYPE_IT_REPLIES = ["I know my BMI", "I'll type my answer"];

// Quick reply sets per question stage (Q1–Q9, pelvic pain removed)
const QUICK_REPLIES_SETS = [
  ["I'm 18-24", "I'm 25-30", "I'm 31-35", "I'm 35-44"],
  ["I know my BMI", "I've had weight gain", "My weight is stable", "I'm not sure"],
  ["No, irregular periods", "Yes, regular periods", "Very infrequent (>45 days)", "Skip this"],
  ["Skip", "I'll type my answer"],
  ["Yes, excess hair growth", "No, nothing unusual"],
  ["Yes, dark patches", "No, nothing like that"],
  ["Yes, persistent acne", "Sometimes", "No acne"],
  ["Yes, noticeable hair loss", "Mild thinning", "No hair loss"],
  ["Fast food often, no exercise", "Occasional fast food", "I eat healthy & exercise"],
];

// ─────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────
export default function PCOSChatbot() {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0); // 0-9
  const [conversationHistory, setConversationHistory] = useState([]);
  const [started, setStarted] = useState(false);
  const [resultLevel, setResultLevel] = useState(null);
  const [atypicalAssessment, setAtypicalAssessment] = useState(null);
  const chatEndRef = useRef(null);
  const textareaRef = useRef(null);
  // Stores raw patient answers in order (Q1 → index 0, Q2 → index 1, …)
  // Used directly for scoring — avoids reconstructing from filtered history.
  const patientAnswersRef = useRef([]);

  useEffect(() => {
    const styleEl = document.createElement("style");
    styleEl.textContent = styles;
    document.head.appendChild(styleEl);
    return () => document.head.removeChild(styleEl);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const startConversation = async () => {
    setStarted(true);
    setIsLoading(true);
    patientAnswersRef.current = []; // reset answers for new session

    try {
      const initPrompt = PCOS_CONTEXT + "\n\nIntroduce yourself to the doctor in one short sentence. Don't ask a question.";

      const data = await callGemini({
        contents: [{ role: "user", parts: [{ text: initPrompt }] }],
        generationConfig: { maxOutputTokens: 200 }
      });

      
      const greeting = shortLine(
        data.candidates?.[0]?.content?.parts?.[0]?.text,
        "Hello, Doctor. I'm OvaCare AI. Let's start the assessment."
      );
      const aiText = `${greeting}\n\n${askQuestion(1)}`;

      setMessages([{ role: "ai", text: aiText, id: Date.now() }]);
      setConversationHistory([
        { role: "user", text: initPrompt },
        { role: "model", text: aiText }
      ]);
      setQuestionIndex(1);
    } catch (e) {
      setMessages([{ role: "ai", text: `Hello, Doctor. I'm OvaCare AI. I'll ask nine short questions about the patient.\n\n${askQuestion(1)}`, id: Date.now() }]);
      setQuestionIndex(1);
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async (text) => {
    const userText = (text || inputText).trim();
    if (!userText || isLoading) return;

    setInputText("");
    const userMsg = { role: "user", text: userText, id: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    const newHistory = [
      ...conversationHistory,
      { role: "user", text: userText }
    ];

    // Record this raw answer against its question index (1-based)
    if (questionIndex >= 1 && questionIndex <= 9) {
      patientAnswersRef.current[questionIndex - 1] = userText;
    }

    try {
      // Determine next question index
      const nextQIdx = Math.min(questionIndex + 1, 10);

      let atypicalBlock = "";
      let computedAssessment = null;
      if (questionIndex >= 9) {
        // Use the directly-recorded answers — never reconstruct from history
        const userMsgs = patientAnswersRef.current.slice(0, 9);
        computedAssessment = assessAtypicalPresentation(userMsgs);
        setAtypicalAssessment(computedAssessment);
        atypicalBlock = formatAtypicalReportBlock(computedAssessment);
      }

      // Build full prompt with context
      const atypicalPromptSection =
        computedAssessment?.isAtypical && computedAssessment.clusterInfo
          ? `
MANDATORY ATYPICAL CLUSTER (pre-computed from dataset clustering — include prominently):
Cluster ${computedAssessment.cluster}: ${computedAssessment.clusterInfo.name}
Pattern: ${computedAssessment.clusterInfo.pattern}
Primary test: ${computedAssessment.clusterInfo.primaryRec}
Do NOT order: ${computedAssessment.clusterInfo.doNotOrder}
Validated score: ${computedAssessment.score} pts → ${computedAssessment.risk.level} risk
`
          : computedAssessment
            ? "\nATYPICAL PROFILE: None detected (typical symptom pattern for score).\n"
            : "";

      // Compute recommendation based on cycle regularity + hyperandrogenism profile.
      // The same 4-case logic applies across ALL risk levels (MEDIUM, HIGH, VERY HIGH).
      const profile = computedAssessment?.profile;
      const hasHyperandrogenism = profile?.hirsutism || profile?.acne || profile?.hairLoss;
      const hasIrregularCycle = profile?.irregularCycle;

      function getRecommendation() {
        if (computedAssessment?.risk?.level === "LOW") {
          return "Annual monitoring. No tests needed at this time.";
        }
        if (hasIrregularCycle && hasHyperandrogenism) {
          return "Androgen panel (testosterone total & free, DHEAS, androstenedione) to confirm biochemical hyperandrogenism. Pelvic ultrasound (follicle count, ovarian volume) after androgen panel.";
        } else if (!hasIrregularCycle && hasHyperandrogenism) {
          return "Androgen panel (testosterone total & free, DHEAS, androstenedione) to confirm biochemical hyperandrogenism. Pelvic ultrasound ONLY if androgen panel is positive.";
        } else if (hasIrregularCycle && !hasHyperandrogenism) {
          return "Androgen panel (testosterone total & free, DHEAS, androstenedione) to consider biochemical hyperandrogenism. Pelvic ultrasound if androgen panel is negative (ovulatory dysfunction criterion still present).";
        } else {
          return "Androgen panel (testosterone total & free, DHEAS, androstenedione) to consider biochemical hyperandrogenism. Pelvic ultrasound ONLY if androgen panel is positive.";
        }
      }

      const standardRecommendation = getRecommendation();

      const systemGuide = questionIndex < 9
        ? `Doctor provided: "${userText}". This answers Q${questionIndex}. Acknowledge it in one short sentence, with no advice. Don't ask a question: the app asks the next one.`
        : `Generate detailed clinical report. Use these PRE-COMPUTED values (do not change scores):
${atypicalPromptSection}
Validated symptom score: ${computedAssessment?.score ?? "?"} points → ${computedAssessment?.risk?.level ?? "?"} risk (${computedAssessment?.risk?.pcosRate ?? "?"} PCOS rate in dataset)

Format:

PATIENT PROFILE:
Age: [from answers] | BMI: [from answers]

SCORE CALCULATION:
${computedAssessment?.breakdown?.map((b) => `${b.item}: +${b.pts}pts`).join("\n") || "[list symptoms]"}
TOTAL SCORE: ${computedAssessment?.score ?? "[X]"} points

PCOS RATE AT THIS LEVEL: ${computedAssessment?.risk?.pcosRate ?? "[X]"} of patients in the 541-patient dataset
RISK LEVEL: ${computedAssessment?.risk?.level ?? "[LOW/MEDIUM/HIGH/VERY HIGH]"}
CONFIDENCE: [HIGH/MODERATE/LOW]

⚠ ATYPICAL PROFILE: ${computedAssessment?.isAtypical ? `YES — Cluster ${computedAssessment.cluster} (${computedAssessment.clusterInfo?.name})` : "None detected — do NOT mention any cluster in this report"}

PRIMARY RECOMMENDATION:
${computedAssessment?.isAtypical ? computedAssessment.clusterInfo.primaryRec : standardRecommendation}

REASON: [1-2 sentences]

Do NOT order: ${computedAssessment?.isAtypical ? computedAssessment.clusterInfo.doNotOrder : "[if applicable]"}

NEXT STEPS:
[For MEDIUM/HIGH/VERY HIGH: "⚠️ IMPORTANT: Use Differential Diagnosis tab to rule out thyroid, endometriosis, hyperprolactinemia."]
[For atypical: include cluster-specific follow-up from pattern above]

ROTTERDAM CRITERIA:
HA (Hyperandrogenism): [hirsutism, acne, hair loss ONLY — NOT acanthosis]
OA (Ovulatory dysfunction): [irregular cycles]
PCO: [requires ultrasound]
METABOLIC: [acanthosis = insulin resistance marker, NOT Rotterdam HA]

STRICT RULES — NEVER VIOLATE:
1. Do NOT mention "Cluster 0", "Cluster 1", "Subclinical Androgenic", or "Cycle-Dominant" unless the ⚠ ATYPICAL PROFILE line above says YES.
2. Do NOT use the word "atypical" in any form unless ⚠ ATYPICAL PROFILE says YES.
3. The pre-computed score and risk level above are final — do not recalculate or override them.

Max 220 words. ALWAYS mention Differential Diagnosis tab for MEDIUM+ risk.`;

      const fullContents = [
        { role: "user", parts: [{ text: PCOS_CONTEXT }] },
        { role: "model", parts: [{ text: "Understood." }] },
        ...newHistory.map(h => ({
          role: h.role === "model" ? "model" : "user",
          parts: [{ text: h.text }]
        })),
        { role: "user", parts: [{ text: systemGuide }] }
      ];

      const data = await callGemini({
        contents: fullContents,
        generationConfig: { maxOutputTokens: questionIndex < 9 ? 200 : 1000 }
      });

      
      let aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || "Thank you. Please continue.";
      if (questionIndex < 9) {
        aiText = `${shortLine(aiText, "Noted.")}\n\n${askQuestion(nextQIdx)}`;
      }

      if (questionIndex >= 9 && atypicalBlock && !aiText.includes("ATYPICAL PCOS PROFILE")) {
        aiText = aiText + "\n\n" + atypicalBlock;
      }

      // Differential blood test recommendations based on symptom overlap
      if (questionIndex >= 9) {
        const userMsgsForDiff = patientAnswersRef.current.slice(0, 9);
        const diffBloodTestBlock = generateDifferentialBloodTestBlock(userMsgsForDiff);
        if (diffBloodTestBlock) {
          aiText = aiText + diffBloodTestBlock;
        }
      }

      // Always progress to next question after receiving input
      setQuestionIndex(nextQIdx);

      // The badge follows the calculated level, never the model's wording.
      const risk = computedAssessment
        ? computedAssessment.risk.level.toLowerCase().replace(" ", "-")
        : null;
      if (risk) setResultLevel(risk);

      setMessages(prev => [
        ...prev,
        {
          role: "ai",
          text: aiText,
          id: Date.now(),
          risk,
          atypical: computedAssessment?.isAtypical ? computedAssessment : null,
        },
      ]);
      setConversationHistory([...newHistory, { role: "model", text: aiText }]);

    } catch (e) {
      console.error("Error calling Gemini API:", e);
      setMessages(prev => [...prev, {
        role: "ai",
        text: `I'm having trouble connecting to the AI service. Error: ${e.message}. Please check your internet connection and try again.`,
        id: Date.now()
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const progressPercent = Math.min((questionIndex / 9) * 100, 100);
  const currentQuickReplies = questionIndex >= 1 && questionIndex <= 9
    ? QUICK_REPLIES_SETS[questionIndex - 1] || []
    : [];

  return (
    <div className="app-wrapper">
      {/* HEADER */}
      <div className="header">
        <div className="header-logo">🌸</div>
        <div className="header-text">
          <h1>OvaCare AI Clinical</h1>
          <p>PCOS ASSESSMENT & REPORTING TOOL</p>
        </div>
        <div className="header-badge">
          <div className="status-dot" />
          {hasApiKey ? "AI ready" : "No API key set"}
        </div>
      </div>

      {/* PROGRESS */}
      {started && (
        <div className="progress-bar-container">
          <div className="progress-labels">
            <span>Question {Math.min(questionIndex, 9)} of 9</span>
            <span>{Math.round(progressPercent)}% complete</span>
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      )}

      {/* CHAT */}
      <div className="chat-area">
        {!started && (
          <div className="welcome-card">
            <h2>PCOS Clinical Assessment Tool</h2>
            <p>
              This AI-powered tool helps you assess PCOS risk and generate patient reports. 
              The symptom score was built on <strong>541 patients</strong> and separates PCOS from non-PCOS with an <strong>AUC of 0.86</strong> on that same data.
            </p>
            <p style={{ marginTop: 10 }}>
              <strong>For Healthcare Providers:</strong> Input patient data through nine clinical questions. 
              The system will generate a comprehensive report with risk assessment, test recommendations, 
              and atypical pattern detection. Takes <strong>~2 minutes</strong>.
            </p>
            <div className="data-chips">
              <span className="data-chip">🔬 AUC 0.86</span>
              <span className="data-chip">📊 541 Patients</span>
              <span className="data-chip">🏥 Evidence-Based</span>
              <span className="data-chip">📄 PDF-Ready Output</span>
              <span className="data-chip">⏱ ~2 Minutes</span>
            </div>
            <button
              onClick={startConversation}
              disabled={isLoading}
              style={{
                marginTop: 18,
                width: "100%",
                padding: "13px",
                borderRadius: 14,
                border: "none",
                background: "linear-gradient(135deg, #f43f5e, #c084fc)",
                color: "white",
                font: "600 15px 'DM Sans', sans-serif",
                cursor: isLoading ? "not-allowed" : "pointer",
                boxShadow: "0 4px 16px rgba(244,63,94,0.35)",
                transition: "all 0.2s",
                opacity: isLoading ? 0.7 : 1
              }}
            >
              {isLoading ? "Starting..." : "Begin Assessment →"}
            </button>
          </div>
        )}

        {atypicalAssessment?.isAtypical && questionIndex > 9 && (
          <div className="welcome-card" style={{ border: "2px solid #f59e0b", background: "linear-gradient(135deg, rgba(251,191,36,0.12), rgba(244,63,94,0.08))" }}>
            <h2 style={{ fontSize: 16, color: "#b45309", marginBottom: 8 }}>
              ⚠ Atypical PCOS — Cluster {atypicalAssessment.cluster}: {atypicalAssessment.clusterInfo?.name}
            </h2>
            <p style={{ fontSize: 13, color: "#78350f", lineHeight: 1.55 }}>{atypicalAssessment.clusterInfo?.whyMissed}</p>
            <p style={{ fontSize: 12, color: "#92400e", marginTop: 10 }}>
              <strong>Order:</strong> {atypicalAssessment.clusterInfo?.primaryRec} · <strong>Avoid:</strong> {atypicalAssessment.clusterInfo?.doNotOrder}
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`message ${msg.role === "ai" ? "ai" : "user"}`}>
            <div className="message-avatar">
              {msg.role === "ai" ? "🌸" : "👤"}
            </div>
            <div>
              {msg.risk && (
                <div className={`result-card ${msg.risk}`}>
                  <div className="result-badge">
                    {getRiskEmoji(msg.risk)} {getRiskLabel(msg.risk)}
                  </div>
                </div>
              )}
              <div
                className="message-bubble"
                dangerouslySetInnerHTML={{ __html: formatMessage(msg.text) }}
              />
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="message ai">
            <div className="message-avatar">🌸</div>
            <div className="typing-indicator">
              <div className="typing-dot" />
              <div className="typing-dot" />
              <div className="typing-dot" />
            </div>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* INPUT */}
      {started && questionIndex <= 10 && (
        <div className="input-area">
          {currentQuickReplies.length > 0 && questionIndex <= 9 && (
            <div className="quick-replies">
              {currentQuickReplies.map((reply) => (
                <button
                  key={reply}
                  className="quick-reply-btn"
                  onClick={() =>
                    TYPE_IT_REPLIES.includes(reply)
                      ? textareaRef.current?.focus()
                      : sendMessage(reply)
                  }
                  disabled={isLoading}
                >
                  {reply}
                </button>
              ))}
            </div>
          )}
          
          {questionIndex > 9 && resultLevel && (resultLevel === 'medium' || resultLevel === 'high' || resultLevel === 'very-high') && (
            <div style={{
              background: 'linear-gradient(135deg, rgba(244,63,94,0.1), rgba(192,132,252,0.1))',
              border: '2px solid #f43f5e',
              borderRadius: '14px',
              padding: '16px',
              marginBottom: '12px',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '14px', fontWeight: '600', color: '#be123c', marginBottom: '8px' }}>
                ⚠️ NEXT STEP REQUIRED
              </div>
              <div style={{ fontSize: '13px', color: '#6b6b6b', marginBottom: '12px', lineHeight: '1.5' }}>
                Please use the Differential Diagnosis tool to rule out thyroid dysfunction, endometriosis, and other PCOS mimics.
              </div>
              <button
                onClick={() => {
                  // This will be handled by the parent App component
                  window.dispatchEvent(new CustomEvent('switchToDifferential'));
                }}
                style={{
                  padding: '12px 24px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #f43f5e, #e11d48)',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(244,63,94,0.3)',
                  transition: 'all 0.2s',
                  fontFamily: "'DM Sans', sans-serif"
                }}
                onMouseOver={(e) => e.target.style.transform = 'translateY(-2px)'}
                onMouseOut={(e) => e.target.style.transform = 'translateY(0)'}
              >
                🔬 Go to Differential Diagnosis →
              </button>
            </div>
          )}
          
          {questionIndex > 9 && resultLevel && (
            <button
              onClick={() => window.print()}
              style={{
                width: "100%",
                padding: "13px",
                borderRadius: 14,
                border: "none",
                background: "linear-gradient(135deg, #10b981, #059669)",
                color: "white",
                font: "600 15px 'DM Sans', sans-serif",
                cursor: "pointer",
                boxShadow: "0 4px 16px rgba(16,185,129,0.35)",
                transition: "all 0.2s",
                marginBottom: 10
              }}
            >
              📄 Generate PDF Report
            </button>
          )}
          
          <div className="input-row">
            <textarea
              ref={textareaRef}
              className="text-input"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={questionIndex <= 9 ? "Enter patient data..." : "Ask a follow-up question..."}
              rows={1}
              disabled={isLoading}
            />
            <button
              className="send-btn"
              onClick={() => sendMessage()}
              disabled={isLoading || !inputText.trim()}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M22 2L11 13" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
          <p className="disclaimer">
            🏥 Clinical decision support tool. For healthcare provider use only.
          </p>
        </div>
      )}
    </div>
  );
}
