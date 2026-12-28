"""
Extract atypical PCOS cluster centroids for the chatbot.
Run from the analysis folder: python extract_atypical_clusters.py
"""
import json
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestClassifier
from sklearn.cluster import KMeans

DATASET = "(Main_Dataset)_PCOS_data_without_infertility.xlsx"
TARGET = "PCOS (Y/N)"
STAGE1_FEATURES = [
    " Age (yrs)",
    "BMI",
    "Cycle(R/I)",
    "Cycle length(days)",
    "hair growth(Y/N)",
    "Skin darkening (Y/N)",
    "Pimples(Y/N)",
    "Hair loss(Y/N)",
    "Fast food (Y/N)",
    "Reg.Exercise(Y/N)",
]
ATYPICAL_PROB_CUTOFF = 0.4  # part 4 notebook: Stage1 prob < 0.4
N_CLUSTERS = 2  # part 4 notebook: "use 2 clusters first" (7 atypical cases)


def main():
    df = pd.read_excel(DATASET, sheet_name="Full_new")
    features = [c for c in STAGE1_FEATURES if c in df.columns]
    for col in features + [TARGET]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    X = df[features]
    y = df[TARGET]
    X_train, _, y_train, _ = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    stage1_rf = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
            ("model", RandomForestClassifier(n_estimators=200, random_state=42)),
        ]
    )
    stage1_rf.fit(X_train, y_train)
    df["Stage1_PCOS_probability"] = stage1_rf.predict_proba(X)[:, 1]

    atypical = df[(df[TARGET] == 1) & (df["Stage1_PCOS_probability"] < ATYPICAL_PROB_CUTOFF)].copy()
    total = len(atypical)

    prep = Pipeline(
        [("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]
    )
    X_scaled = prep.fit_transform(atypical[features])
    atypical["Atypical_cluster"] = KMeans(
        n_clusters=N_CLUSTERS, random_state=42, n_init=10
    ).fit_predict(X_scaled)

    summary = atypical.groupby("Atypical_cluster")[features].mean()
    counts = atypical["Atypical_cluster"].value_counts().sort_index()

    # Name clusters from part 4 printed means (Cycle 4 = irregular in dataset)
    cluster_meta = {
        0: {
            "name": "Subclinical Androgenic",
            "pattern": (
                "Some androgenic/metabolic signs (skin darkening, acne) but Stage 1 "
                "model still assigns low PCOS probability."
            ),
            "whyMissed": (
                "Symptoms are present but not severe enough for the RF model to reach "
                "moderate/high risk — classic 'missed' atypical PCOS in cluster 0 (71% of cohort)."
            ),
            "primaryRec": "Androgen panel + metabolic screen (glucose/insulin if available)",
            "doNotOrder": "Do not stop at symptom score alone — confirm biochemically",
            "rotterdam": "Possible clinical HA signals | OA unclear | PCO needs imaging",
            "followUp": "Confirm biochemical hyperandrogenism; acanthosis reflects insulin resistance (not Rotterdam HA alone).",
        },
        1: {
            "name": "Cycle-Dominant",
            "pattern": (
                "Irregular cycles (Cycle R/I elevated) with fewer other androgenic features; "
                "BMI often lower in this cluster."
            ),
            "whyMissed": (
                "Ovulatory dysfunction pattern without strong androgenic score contribution — "
                "Stage 1 model under-estimates PCOS (cluster 1, 29% of atypical cohort)."
            ),
            "primaryRec": "Cycle diary + LH/FSH, AMH; pelvic ultrasound (Day 2–5)",
            "doNotOrder": "Do not rely on symptom total score without cycle labs/imaging",
            "rotterdam": "OA likely | HA often absent on history | PCO requires ultrasound",
            "followUp": "Timed ultrasound is critical if prior scan was not done Day 2–5.",
        },
    }

    clusters_out = {}
    for cl in sorted(summary.index):
        row = summary.loc[cl]
        n = int(counts[cl])
        pct = round(100 * n / total, 1)
        cyc = float(row["Cycle(R/I)"])
        meta = cluster_meta[int(cl)]
        clusters_out[str(int(cl))] = {
            "id": int(cl),
            "name": meta["name"],
            "prevalence": f"{n} of {total} atypical PCOS patients ({pct}%)",
            "pattern": meta["pattern"],
            "whyMissed": meta["whyMissed"],
            "primaryRec": meta["primaryRec"],
            "doNotOrder": meta["doNotOrder"],
            "rotterdam": meta["rotterdam"],
            "followUp": meta["followUp"],
            "centroid": {
                "bmi": float(row["BMI"]),
                "hirsutism": float(row["hair growth(Y/N)"]),
                "acanthosis": float(row["Skin darkening (Y/N)"]),
                "acne": float(row["Pimples(Y/N)"]),
                "hairLoss": float(row["Hair loss(Y/N)"]),
                "fastFood": float(row["Fast food (Y/N)"]),
                "irregularCycle": 1.0 if cyc >= 3.5 else 0.0,
                "exercise": float(row["Reg.Exercise(Y/N)"]),
            },
        }

    out = {
        "source": "analysis/pcos_analysis.ipynb",
        "stage1Model": "RandomForest n_estimators=200, train/test split as notebook",
        "atypicalDefinition": f"PCOS=1 and Stage1_probability < {ATYPICAL_PROB_CUTOFF}",
        "atypicalCount": total,
        "k": N_CLUSTERS,
        "clusters": clusters_out,
    }

    path = "../app/src/atypicalClusterData.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    print(f"Wrote {path} — {total} atypical patients, k={N_CLUSTERS}")


if __name__ == "__main__":
    main()
