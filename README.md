# OvaCare AI: PCOS screening support for GPs

A prototype that helps a doctor decide whether to investigate a patient for polycystic ovary syndrome (PCOS), using only what can be seen or asked in a short consultation.

Built by team **hall8bros** for BioHackathon 2026 at Nanyang Technological University. The full deck is in [docs/slides.pdf](docs/slides.pdf).

> This is a student prototype, not a medical device. Don't use it to diagnose or treat anyone.

## What it does

- **Assessment chatbot:** asks the doctor nine questions, works out a symptom score, and writes a short report with a risk level and suggested next tests.
- **Atypical check:** flags low-scoring patients whose pattern looks like PCOS cases that a symptom model tends to miss.
- **Differential diagnosis tool:** compares the symptoms and optional lab values against PCOS and five conditions that can look like it: endometriosis, hypothyroidism, hyperprolactinemia, non-classical CAH and premature ovarian insufficiency.

The questions, the score and the risk level are all in code. The language model only writes the final report.

## Results

The analysis uses 541 patient records, 177 of them with PCOS. The two models were tested on 109 patients held back from training.

| Random Forest model | Inputs | Accuracy | AUC |
|---|---|---|---|
| Stage 1 | Symptoms and lifestyle only | 83% | 0.91 |
| Stage 2 | Stage 1 plus blood tests and ultrasound | 90% | 0.95 |

The chatbot uses a simpler points score, with an AUC of 0.86 on the full dataset. This is how often patients at each level had PCOS:

| Risk level | Points | Patients | Had PCOS |
|---|---|---|---|
| Low | under 5 | 272 | 8.5% |
| Medium | 5 to under 11 | 156 | 37.2% |
| High | 11 to under 14 | 69 | 81.2% |
| Very high | 14 or more | 44 | 90.9% |

## Why the chatbot calls the model once

The chatbot used to send ten requests to Gemini per assessment: one for the greeting, one to acknowledge each of the first eight answers, and one for the report. The requests ran one after another, and each one blocked the next question.

**Bottleneck.** This is network latency, not computation. Scoring nine answers is almost instant, while every request is a full round trip to an external API.

**What changed.** The nine questions are fixed in the code, so the next one never depended on the model. The greeting and the questions now appear immediately, and the only request left is the one that needs a language model: writing the report.

| Per assessment | Before | After |
|---|---|---|
| Requests to Gemini | 10 | 1 |
| Time spent waiting, if every reply took 1 second | 10 s | 1 s |

The waiting time was measured with a stand-in for Gemini that always takes 1 second. Real replies vary, and the report is the longest one.

**What else improves**

- **Reliability:** one point of failure in place of ten. A dropped connection or a rate limit can no longer interrupt the questions.
- **Cost:** nine fewer requests against the API quota for each patient.
- **Privacy:** answers leave the browser once, not again with every question.

**Trade-off.** Each answer gets a plain "Noted." instead of a sentence written by the model. The score, the risk level and the instructions for the report are unchanged.

## Run the app

You need Node.js 20.19 or newer and a Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey).

```
cd app
npm install
cp .env.example .env.local
npm run dev
```

Paste your key into `app/.env.local` before the last step, then open the address it prints. On Windows, use `copy` in place of `cp`.

The key is sent from the browser, so run the app on your own computer only. Putting it online would show your key to anyone who visits. Without a key, the differential diagnosis tool still works, and the chatbot asks its questions but can't write the report.

## Run the analysis

1. Download the [PCOS dataset from Kaggle](https://www.kaggle.com/datasets/prasoonkottarathil/polycystic-ovary-syndrome-pcos). It isn't included here because it holds patient-level records.
2. Save the workbook in `analysis/` as `(Main_Dataset)_PCOS_data_without_infertility.xlsx`.
3. Then:

```
cd analysis
pip install -r requirements.txt
jupyter notebook pcos_analysis.ipynb
python calculate_risk_thresholds.py
```

Keep the pinned scikit-learn version. A newer one trains slightly different models and finds fewer atypical cases.

## What's in here

| Path | Contents |
|---|---|
| `analysis/pcos_analysis.ipynb` | Both models, feature importance and clustering of atypical cases |
| `analysis/calculate_risk_thresholds.py` | How the points and risk levels were set |
| `analysis/extract_atypical_clusters.py` | Exports the two atypical patterns for the app |
| `app/` | The React app |
| `docs/slides.pdf` | Competition slides |

## Limitations

- **One region:** all the records come from hospitals in Kerala, India, so the score would need checking on other populations.
- **No outside test:** the risk levels were set and measured on the same 541 patients, so expect lower accuracy on new ones.
- **Very few atypical cases:** the two atypical patterns come from only 7 patients.
- **Hand-set weights:** the differential tool in the app uses weights the team set by hand, guided by published research. The slides also report a six-condition Random Forest (95% accuracy), trained mostly on synthetic data. Its code isn't in this repo.
- **Hair loss:** it adds 1 point in the app but was left out when the risk levels were measured, because of a column name mismatch. Including it moves the four PCOS rates to 8.3%, 34.6%, 73.8% and 93.1%.

## Changes since the submission

- API keys moved out of the code and into a local file.
- The chatbot uses a newer Gemini model, because Google limits the original one to people who already used it.
- The notebook now runs from top to bottom.
- Answers such as "No acne" are no longer read as a yes when suggesting extra blood tests.
- The accuracy shown in the app now matches the notebook.
- A BMI typed as a plain number, like "25", now counts toward the score.
- Scores ending in .5 fall in the same risk levels as in the analysis.
- The app asks the nine questions itself, so none is skipped.
- The chatbot calls the language model once per assessment, for the report, in place of ten times. See [Why the chatbot calls the model once](#why-the-chatbot-calls-the-model-once).
- The report shows the PCOS rate measured at that risk level, in place of a percentage worked out from the points.
