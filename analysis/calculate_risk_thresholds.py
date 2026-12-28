"""
Calculate Optimal PCOS Risk Score Thresholds
Based on 541-patient dataset analysis

This script:
1. Loads the PCOS dataset
2. Calculates symptom scores for each patient
3. Determines optimal risk thresholds using multiple methods
4. Validates thresholds against actual PCOS diagnoses
"""

import pandas as pd
import numpy as np
from sklearn.metrics import roc_curve, auc, confusion_matrix, classification_report
import matplotlib.pyplot as plt

# ============================================================================
# SCORING SYSTEM (from Random Forest feature importance)
# ============================================================================
SCORING_WEIGHTS = {
    'Cycle(R/I)': 2.0,           # Irregular cycles
    'hair growth(Y/N)': 3.0,     # Hirsutism
    'Skin darkening (Y/N)': 3.0, # Acanthosis nigricans
    'Weight gain(Y/N)': 3.0,     # Weight gain
    'Pimples(Y/N)': 1.5,         # Acne
    'hair loss(Y/N)': 1.0,       # Hair loss
    'Fast food (Y/N)': 1.5,      # Fast food diet
}

def load_data():
    """Load the PCOS dataset"""
    print("Loading dataset...")
    df = pd.read_excel('(Main_Dataset)_PCOS_data_without_infertility.xlsx', sheet_name='Full_new')
    print(f"Loaded {len(df)} patients")
    return df

def calculate_symptom_score(row):
    """Calculate symptom score for a single patient"""
    score = 0.0
    
    # Cycle irregularity
    if pd.notna(row.get('Cycle(R/I)')) and row['Cycle(R/I)'] == 4:  # 4 = Irregular
        score += SCORING_WEIGHTS['Cycle(R/I)']
    
    # Hirsutism
    if pd.notna(row.get('hair growth(Y/N)')) and row['hair growth(Y/N)'] == 1:
        score += SCORING_WEIGHTS['hair growth(Y/N)']
    
    # Skin darkening
    if pd.notna(row.get('Skin darkening (Y/N)')) and row['Skin darkening (Y/N)'] == 1:
        score += SCORING_WEIGHTS['Skin darkening (Y/N)']
    
    # Weight gain
    if pd.notna(row.get('Weight gain(Y/N)')) and row['Weight gain(Y/N)'] == 1:
        score += SCORING_WEIGHTS['Weight gain(Y/N)']
    
    # Acne
    if pd.notna(row.get('Pimples(Y/N)')) and row['Pimples(Y/N)'] == 1:
        score += SCORING_WEIGHTS['Pimples(Y/N)']
    
    # Hair loss
    if pd.notna(row.get('hair loss(Y/N)')) and row['hair loss(Y/N)'] == 1:
        score += SCORING_WEIGHTS['hair loss(Y/N)']
    
    # Fast food
    if pd.notna(row.get('Fast food (Y/N)')) and row['Fast food (Y/N)'] == 1:
        score += SCORING_WEIGHTS['Fast food (Y/N)']
    
    # BMI scoring
    bmi = row.get('BMI')
    if pd.notna(bmi):
        if bmi >= 30:
            score += 4.0
        elif bmi >= 25:
            score += 2.0
    
    return score

def calculate_all_scores(df):
    """Calculate scores for all patients"""
    print("\nCalculating symptom scores for all patients...")
    df['symptom_score'] = df.apply(calculate_symptom_score, axis=1)
    return df

def method1_roc_analysis(df):
    """Method 1: ROC curve analysis to find optimal threshold"""
    print("\n" + "="*70)
    print("METHOD 1: ROC CURVE ANALYSIS")
    print("="*70)
    
    # Get scores and true labels
    scores = df['symptom_score'].values
    y_true = df['PCOS (Y/N)'].values
    
    # Calculate ROC curve
    fpr, tpr, thresholds = roc_curve(y_true, scores)
    roc_auc = auc(fpr, tpr)
    
    print(f"\nAUC Score: {roc_auc:.4f}")
    
    # Find optimal threshold using Youden's Index
    youden_index = tpr - fpr
    optimal_idx = np.argmax(youden_index)
    optimal_threshold = thresholds[optimal_idx]
    
    print(f"\nOptimal Single Threshold (Youden's Index):")
    print(f"  Threshold: {optimal_threshold:.2f} points")
    print(f"  Sensitivity: {tpr[optimal_idx]:.3f}")
    print(f"  Specificity: {1-fpr[optimal_idx]:.3f}")
    
    # Find thresholds for different sensitivity levels
    # High sensitivity (catch most PCOS cases)
    high_sens_idx = np.where(tpr >= 0.90)[0][0]
    high_sens_threshold = thresholds[high_sens_idx]
    
    # High specificity (minimize false positives)
    high_spec_idx = np.where((1-fpr) >= 0.90)[0][-1]
    high_spec_threshold = thresholds[high_spec_idx]
    
    print(f"\nHigh Sensitivity Threshold (90% sensitivity):")
    print(f"  Threshold: {high_sens_threshold:.2f} points")
    print(f"  Sensitivity: {tpr[high_sens_idx]:.3f}")
    print(f"  Specificity: {1-fpr[high_sens_idx]:.3f}")
    
    print(f"\nHigh Specificity Threshold (90% specificity):")
    print(f"  Threshold: {high_spec_threshold:.2f} points")
    print(f"  Sensitivity: {tpr[high_spec_idx]:.3f}")
    print(f"  Specificity: {1-fpr[high_spec_idx]:.3f}")
    
    return {
        'optimal': optimal_threshold,
        'high_sensitivity': high_sens_threshold,
        'high_specificity': high_spec_threshold,
        'auc': roc_auc
    }

def method2_cluster_analysis(df):
    """Method 2: Cluster-based thresholds"""
    print("\n" + "="*70)
    print("METHOD 2: CLUSTER-BASED ANALYSIS")
    print("="*70)
    
    # Separate PCOS and non-PCOS patients
    pcos_scores = df[df['PCOS (Y/N)'] == 1]['symptom_score']
    non_pcos_scores = df[df['PCOS (Y/N)'] == 0]['symptom_score']
    
    print(f"\nPCOS Patients (n={len(pcos_scores)}):")
    print(f"  Mean score: {pcos_scores.mean():.2f}")
    print(f"  Median score: {pcos_scores.median():.2f}")
    print(f"  Std dev: {pcos_scores.std():.2f}")
    print(f"  Range: {pcos_scores.min():.2f} - {pcos_scores.max():.2f}")
    
    print(f"\nNon-PCOS Patients (n={len(non_pcos_scores)}):")
    print(f"  Mean score: {non_pcos_scores.mean():.2f}")
    print(f"  Median score: {non_pcos_scores.median():.2f}")
    print(f"  Std dev: {non_pcos_scores.std():.2f}")
    print(f"  Range: {non_pcos_scores.min():.2f} - {non_pcos_scores.max():.2f}")
    
    # Calculate percentiles for PCOS patients
    pcos_25 = pcos_scores.quantile(0.25)
    pcos_50 = pcos_scores.quantile(0.50)
    pcos_75 = pcos_scores.quantile(0.75)
    
    print(f"\nPCOS Score Percentiles:")
    print(f"  25th percentile: {pcos_25:.2f}")
    print(f"  50th percentile: {pcos_50:.2f}")
    print(f"  75th percentile: {pcos_75:.2f}")
    
    return {
        'pcos_mean': pcos_scores.mean(),
        'non_pcos_mean': non_pcos_scores.mean(),
        'pcos_25': pcos_25,
        'pcos_50': pcos_50,
        'pcos_75': pcos_75
    }

def method3_outcome_based(df):
    """Method 3: Outcome-based thresholds"""
    print("\n" + "="*70)
    print("METHOD 3: OUTCOME-BASED ANALYSIS")
    print("="*70)
    
    # Test different score ranges
    ranges = [
        (0, 5),
        (5, 8),
        (8, 11),
        (11, 14),
        (14, 17),
        (17, 25)
    ]
    
    print("\nPCOS Prevalence by Score Range:")
    print("-" * 70)
    
    results = []
    for low, high in ranges:
        mask = (df['symptom_score'] >= low) & (df['symptom_score'] < high)
        subset = df[mask]
        
        if len(subset) > 0:
            pcos_count = subset['PCOS (Y/N)'].sum()
            total = len(subset)
            prevalence = (pcos_count / total) * 100
            
            print(f"Score {low:2d}-{high:2d}: {pcos_count:3d}/{total:3d} = {prevalence:5.1f}% PCOS")
            
            results.append({
                'range': f"{low}-{high}",
                'prevalence': prevalence,
                'n': total,
                'pcos_count': pcos_count
            })
    
    return results

def recommend_thresholds(roc_results, cluster_results, outcome_results):
    """Recommend final thresholds based on all analyses"""
    print("\n" + "="*70)
    print("RECOMMENDED RISK THRESHOLDS")
    print("="*70)
    
    # Analyze outcome results to find natural breakpoints
    prevalences = [r['prevalence'] for r in outcome_results]
    
    # Find thresholds where prevalence jumps significantly
    print("\nAnalysis:")
    print("-" * 70)
    
    # LOW risk: < 20% PCOS prevalence
    low_threshold = None
    for i, r in enumerate(outcome_results):
        if r['prevalence'] < 20:
            low_threshold = int(r['range'].split('-')[1])
    
    # MEDIUM risk: 20-60% PCOS prevalence  
    medium_threshold = None
    for i, r in enumerate(outcome_results):
        if 20 <= r['prevalence'] < 60:
            medium_threshold = int(r['range'].split('-')[1])
    
    # HIGH risk: 60-85% PCOS prevalence
    high_threshold = None
    for i, r in enumerate(outcome_results):
        if 60 <= r['prevalence'] < 85:
            high_threshold = int(r['range'].split('-')[1])
    
    # VERY HIGH risk: > 85% PCOS prevalence
    
    print(f"\nBased on PCOS prevalence analysis:")
    print(f"  LOW risk cutoff:       < {low_threshold} points  (<20% PCOS prevalence)")
    print(f"  MEDIUM risk cutoff:    {low_threshold}-{medium_threshold} points  (20-60% PCOS prevalence)")
    print(f"  HIGH risk cutoff:      {medium_threshold}-{high_threshold} points  (60-85% PCOS prevalence)")
    print(f"  VERY HIGH risk cutoff: >{high_threshold} points  (>85% PCOS prevalence)")
    
    print(f"\nCross-validation with ROC analysis:")
    print(f"  Optimal threshold (Youden): {roc_results['optimal']:.2f}")
    print(f"  High sensitivity threshold: {roc_results['high_sensitivity']:.2f}")
    print(f"  High specificity threshold: {roc_results['high_specificity']:.2f}")
    
    print(f"\nCross-validation with cluster analysis:")
    print(f"  PCOS mean score: {cluster_results['pcos_mean']:.2f}")
    print(f"  Non-PCOS mean score: {cluster_results['non_pcos_mean']:.2f}")
    
    return {
        'low': low_threshold,
        'medium': medium_threshold,
        'high': high_threshold
    }

def validate_thresholds(df, thresholds):
    """Validate the recommended thresholds"""
    print("\n" + "="*70)
    print("THRESHOLD VALIDATION")
    print("="*70)
    
    # Create risk categories
    def categorize_risk(score):
        if score < thresholds['low']:
            return 'LOW'
        elif score < thresholds['medium']:
            return 'MEDIUM'
        elif score < thresholds['high']:
            return 'HIGH'
        else:
            return 'VERY HIGH'
    
    df['risk_category'] = df['symptom_score'].apply(categorize_risk)
    
    # Calculate metrics for each category
    print("\nPerformance by Risk Category:")
    print("-" * 70)
    
    for category in ['LOW', 'MEDIUM', 'HIGH', 'VERY HIGH']:
        subset = df[df['risk_category'] == category]
        if len(subset) > 0:
            pcos_count = subset['PCOS (Y/N)'].sum()
            total = len(subset)
            prevalence = (pcos_count / total) * 100
            
            print(f"\n{category} RISK:")
            print(f"  Patients: {total}")
            print(f"  PCOS cases: {pcos_count}")
            print(f"  PCOS prevalence: {prevalence:.1f}%")
            print(f"  Score range: {subset['symptom_score'].min():.1f} - {subset['symptom_score'].max():.1f}")

def main():
    """Main execution"""
    print("="*70)
    print("PCOS RISK THRESHOLD CALCULATOR")
    print("="*70)
    
    # Load data
    df = load_data()
    
    # Calculate scores
    df = calculate_all_scores(df)
    
    # Method 1: ROC analysis
    roc_results = method1_roc_analysis(df)
    
    # Method 2: Cluster analysis
    cluster_results = method2_cluster_analysis(df)
    
    # Method 3: Outcome-based
    outcome_results = method3_outcome_based(df)
    
    # Recommend thresholds
    thresholds = recommend_thresholds(roc_results, cluster_results, outcome_results)
    
    # Validate
    validate_thresholds(df, thresholds)
    
    print("\n" + "="*70)
    print("ANALYSIS COMPLETE")
    print("="*70)
    print("\nUpdate your chatbot with these validated thresholds!")

if __name__ == "__main__":
    main()
