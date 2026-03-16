import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';

const STEP_CLEAR_MAP = {
  intake: ['symptomStatus'],
  asymptomaticLeftMain: ['leftMainStent'],
  asymptomaticAscvd: ['ascvdScore'],
  asymptomaticFamilyHistory: ['familyHistoryCAD'],
  chestPainUnstable: ['unstableFeatures'],
  chestPainAcute: ['isAcute'],
  stableKnownCAD: ['knownCAD'],
  stableNoKnownCADResult: [],
  stableCADType: ['cadType'],
  stableNonobstructiveSymptoms: ['persistentSymptoms'],
  stableObstructiveRisk: ['stableObstructiveHighRiskFeatures', 'stableObstructiveFrequentAngina'],
  acuteKnownCAD: ['knownCADAcute'],
  acuteNoKnownCADRecentTest: ['acuteRecentTest'],
  acuteCADType: ['acuteCadType'],
  acuteObstructiveRisk: ['acuteObstructiveHighRiskFeatures']
};

const STEP_TITLES = {
  intake: 'Patient Intake',
  asymptomaticLeftMain: 'Asymptomatic Pathway',
  asymptomaticAscvd: 'ASCVD Assessment',
  asymptomaticFamilyHistory: 'Family History',
  chestPainUnstable: 'Unstable Chest Pain Screen',
  chestPainAcute: 'Acute vs Non-Acute',
  stableKnownCAD: 'Known CAD?',
  stableNoKnownCADResult: 'Stable Chest Pain • No Known CAD',
  stableCADType: 'Type of Known CAD',
  stableNonobstructiveSymptoms: 'Persistent Symptoms?',
  stableObstructiveRisk: 'High-Risk CAD / Frequent Angina',
  acuteKnownCAD: 'Known CAD?',
  acuteNoKnownCADRecentTest: 'Recent Testing',
  acuteCADType: 'Type of Known CAD',
  acuteObstructiveRisk: 'High-Risk CAD Features',
  summary: 'Clinical Summary'
};

const initialForm = {
  date: new Date().toISOString().slice(0, 10),
  patientName: '',
  patientAge: '',
  sex: '',
  medicalNumber: '',
  symptomStatus: '',
  leftMainStent: '',
  ascvdScore: '',
  familyHistoryCAD: '',
  unstableFeatures: [],
  isAcute: '',
  knownCAD: '',
  cadType: '',
  persistentSymptoms: '',
  stableObstructiveHighRiskFeatures: [],
  stableObstructiveFrequentAngina: '',
  knownCADAcute: '',
  acuteRecentTest: '',
  acuteCadType: '',
  acuteObstructiveHighRiskFeatures: []
};

const unstableOptions = [
  'Pain occurring at rest',
  'Ischemic ECG changes not present on old ECG',
  'Presence of bundle branch block',
  'Severe chest pain',
  'Elevated cardiac enzymes'
];

const highRiskCadOptions = [
  'Left main stenosis ≥50%',
  'Obstructive CAD with FFR-CT ≤0.80'
];

function classBadge(level) {
  if (level === 'Class I') return 'badge badge-class1';
  if (level === 'Class 2A') return 'badge badge-class2a';
  return 'badge';
}

function optionCard(label, description, onClick, active = false) {
  return (
    <button type="button" className={`choice-card ${active ? 'active' : ''}`} onClick={onClick}>
      <span className="choice-title">{label}</span>
      {description ? <span className="choice-text">{description}</span> : null}
    </button>
  );
}

function getRiskCategory(age, sex, symptomStatus) {
  const ageNum = Number(age);
  if (symptomStatus !== 'chest_pain' || !ageNum || !sex) return null;

  if (sex === 'male') {
    if (ageNum <= 39) return 'Low risk';
    if (ageNum >= 40 && ageNum <= 69) return 'Intermediate risk';
    return 'High risk';
  }

  if (sex === 'female') {
    if (ageNum <= 59) return 'Low risk';
    return 'Intermediate risk';
  }

  return null;
}

function buildRecommendations(form) {
  const risk = getRiskCategory(form.patientAge, form.sex, form.symptomStatus);
  const recs = [];
  const notes = [];

  if (form.symptomStatus === 'asymptomatic') {
    if (form.leftMainStent === 'yes') {
      recs.push({ level: 'Conditional', text: 'Consider screening with cardiac CT if needed and judged appropriate by the clinician.' });
    } else if (form.leftMainStent === 'no') {
      const ascvd = Number(form.ascvdScore);
      if (!Number.isNaN(ascvd)) {
        if (ascvd < 5) {
          if (form.familyHistoryCAD === 'yes') {
            recs.push({ level: 'Conditional', text: 'Recommend coronary artery calcium scoring because ASCVD risk is <5% and there is a family history of CAD.' });
          } else if (form.familyHistoryCAD === 'no') {
            recs.push({ level: 'Conditional', text: 'ASCVD risk is <5% without family history of CAD. Emphasize preventive care; calcium scoring is not routinely required.' });
            notes.push('This pathway assumes no routine calcium scoring when ASCVD risk is <5% and there is no family history of CAD.');
          }
        } else if (ascvd >= 5 && ascvd <= 20) {
          recs.push({ level: 'Conditional', text: 'Recommend coronary artery calcium scoring for risk stratification / risk modification.' });
        } else if (ascvd > 20) {
          recs.push({ level: 'Conditional', text: 'ASCVD risk is >20%. Focus on intensive preventive risk-factor management; calcium scoring may have limited incremental value.' });
          notes.push('A specific >20% ASCVD branch was not provided, so the tool gives a conservative preventive recommendation.');
        }
      }
    }
  }

  if (form.symptomStatus === 'chest_pain') {
    if (form.unstableFeatures.length > 0) {
      recs.push({ level: 'Class I', text: 'Hospitalize the patient.' });
      recs.push({ level: 'Class I', text: 'Proceed to cardiac catheterisation / invasive coronary angiography.' });
    } else if (form.isAcute === 'no') {
      if (form.knownCAD === 'no') {
        if (risk === 'Low risk') {
          recs.push({ level: 'Class I', text: 'No further testing.' });
          recs.push({ level: 'Class 2A', text: 'Coronary artery calcium scoring.' });
          recs.push({ level: 'Class 2A', text: 'Exercise stress testing.' });
        } else if (risk === 'Intermediate risk') {
          recs.push({ level: 'Class I', text: 'CCTA.' });
          recs.push({ level: 'Class I', text: 'Stress testing (Stress CMR, stress PET, stress SPECT, or stress echocardiography).' });
          recs.push({ level: 'Class 2A', text: 'Exercise ECG.' });
        } else if (risk === 'High risk') {
          recs.push({ level: 'Class I', text: 'CCTA.' });
          recs.push({ level: 'Class I', text: 'Stress testing (Stress CMR, stress PET, stress SPECT, or stress echocardiography).' });
          recs.push({ level: 'Class 2A', text: 'Exercise ECG.' });
          recs.push({ level: 'Conditional', text: 'Direct cardiac catheterisation can also be considered if the cardiologist finds it reasonable.' });
        }
      } else if (form.knownCAD === 'yes') {
        if (form.cadType === 'nonobstructive') {
          recs.push({ level: 'Class I', text: 'Intensify preventive strategies.' });
          recs.push({ level: 'Class I', text: 'Testing may be deferred.' });
          if (form.persistentSymptoms === 'yes') {
            recs.push({ level: 'Class 2A', text: 'CCTA ± FFR-CT.' });
            recs.push({ level: 'Class 2A', text: 'Stress testing (Stress CMR, stress PET, stress SPECT, or stress echocardiography).' });
          }
        } else if (form.cadType === 'obstructive') {
          recs.push({ level: 'Class I', text: 'Intensify guideline-directed / gold-standard medical therapy.' });
          const hasHighRisk = form.stableObstructiveHighRiskFeatures.length > 0;
          const frequentAngina = form.stableObstructiveFrequentAngina === 'yes';
          if (hasHighRisk || frequentAngina) {
            recs.push({ level: 'Class I', text: 'Invasive coronary angiography ± FFR studies.' });
          } else if (form.stableObstructiveFrequentAngina === 'no') {
            recs.push({ level: 'Class I', text: 'Stress testing (Stress CMR, stress PET, stress SPECT, or stress echocardiography).' });
            recs.push({ level: 'Class 2A', text: 'Exercise ECG.' });
          }
        }
      }
    } else if (form.isAcute === 'yes') {
      if (form.knownCADAcute === 'no') {
        if (form.acuteRecentTest === 'normal_recent') {
          recs.push({ level: 'Class I', text: 'Discharge from hospital.' });
        } else if (form.acuteRecentTest === 'inconclusive_mild') {
          recs.push({ level: 'Class 2A', text: 'CCTA.' });
        } else if (form.acuteRecentTest === 'moderate_severe') {
          recs.push({ level: 'Class I', text: 'Invasive coronary angiography.' });
        } else if (form.acuteRecentTest === 'no_recent') {
          recs.push({ level: 'Class I', text: 'CCTA.' });
          recs.push({ level: 'Class I', text: 'Stress testing (Stress CMR, stress PET, stress SPECT, or stress echocardiography).' });
        }
      } else if (form.knownCADAcute === 'yes') {
        if (form.acuteCadType === 'nonobstructive') {
          recs.push({ level: 'Class I', text: 'Intensify preventive strategies.' });
          recs.push({ level: 'Class 2A', text: 'CCTA.' });
          recs.push({ level: 'Class 2A', text: 'Stress testing (Stress CMR, stress PET, stress SPECT, or stress echocardiography).' });
        } else if (form.acuteCadType === 'obstructive') {
          recs.push({ level: 'Class I', text: 'Intensify guideline-directed / gold-standard medical therapy.' });
          if (form.acuteObstructiveHighRiskFeatures.length > 0) {
            recs.push({ level: 'Class I', text: 'Coronary angiography.' });
          } else {
            recs.push({ level: 'Class 2A', text: 'Stress testing (Stress CMR, stress PET, stress SPECT, or stress echocardiography).' });
          }
        }
      }
    }
  }

  return { risk, recs, notes };
}

function App() {
  const [form, setForm] = useState(initialForm);
  const [currentStep, setCurrentStep] = useState('intake');
  const [history, setHistory] = useState(['intake']);
  const [pulse, setPulse] = useState(false);

  const { risk, recs, notes } = useMemo(() => buildRecommendations(form), [form]);

  const summarySelections = useMemo(() => {
    const items = [
      ['Date', form.date || '—'],
      ['Patient name', form.patientName || 'Not provided'],
      ['Age', form.patientAge || '—'],
      ['Sex', form.sex ? form.sex[0].toUpperCase() + form.sex.slice(1) : '—'],
      ['Medical number', form.medicalNumber || 'Not provided'],
      ['Presentation', form.symptomStatus === 'chest_pain' ? 'Chest pain' : form.symptomStatus === 'asymptomatic' ? 'Asymptomatic' : '—']
    ];

    if (risk) items.push(['Calculated risk category', risk]);
    if (form.unstableFeatures.length) items.push(['Unstable features', form.unstableFeatures.join(', ')]);
    if (form.isAcute) items.push(['Pain timing', form.isAcute === 'yes' ? 'Acute' : 'Not acute / chronic stable']);
    if (form.knownCAD) items.push(['Known CAD (stable pathway)', form.knownCAD === 'yes' ? 'Yes' : 'No']);
    if (form.cadType) items.push(['Stable CAD type', form.cadType === 'nonobstructive' ? 'Nonobstructive (<50%)' : 'Obstructive (>50%)']);
    if (form.knownCADAcute) items.push(['Known CAD (acute pathway)', form.knownCADAcute === 'yes' ? 'Yes' : 'No']);
    if (form.acuteCadType) items.push(['Acute CAD type', form.acuteCadType === 'nonobstructive' ? 'Nonobstructive (<50%)' : 'Obstructive (>50%)']);
    if (form.leftMainStent) items.push(['Left main stent', form.leftMainStent === 'yes' ? 'Yes' : 'No']);
    if (form.ascvdScore) items.push(['ASCVD score', `${form.ascvdScore}%`]);
    if (form.familyHistoryCAD) items.push(['Family history of CAD', form.familyHistoryCAD === 'yes' ? 'Yes' : 'No']);
    if (form.acuteRecentTest) {
      const labelMap = {
        normal_recent: 'Normal CCTA ≤2 years OR negative stress test ≤1 year',
        inconclusive_mild: 'Inconclusive or mildly abnormal stress test <1 year',
        moderate_severe: 'Prior moderate or severely abnormal test <1 year',
        no_recent: 'No recent test'
      };
      items.push(['Recent test', labelMap[form.acuteRecentTest]]);
    }
    return items;
  }, [form, risk]);

  const triggerTransition = () => {
    setPulse(true);
    setTimeout(() => setPulse(false), 420);
  };

  const clearFromStep = (stepId) => {
    const clearKeys = STEP_CLEAR_MAP[stepId] || [];
    setForm((prev) => {
      const next = { ...prev };
      clearKeys.forEach((key) => {
        next[key] = Array.isArray(initialForm[key]) ? [] : initialForm[key];
      });

      const downstream = {
        asymptomaticLeftMain: ['ascvdScore', 'familyHistoryCAD'],
        asymptomaticAscvd: ['familyHistoryCAD'],
        chestPainUnstable: ['isAcute', 'knownCAD', 'cadType', 'persistentSymptoms', 'stableObstructiveHighRiskFeatures', 'stableObstructiveFrequentAngina', 'knownCADAcute', 'acuteRecentTest', 'acuteCadType', 'acuteObstructiveHighRiskFeatures'],
        chestPainAcute: ['knownCAD', 'cadType', 'persistentSymptoms', 'stableObstructiveHighRiskFeatures', 'stableObstructiveFrequentAngina', 'knownCADAcute', 'acuteRecentTest', 'acuteCadType', 'acuteObstructiveHighRiskFeatures'],
        stableKnownCAD: ['cadType', 'persistentSymptoms', 'stableObstructiveHighRiskFeatures', 'stableObstructiveFrequentAngina'],
        stableCADType: ['persistentSymptoms', 'stableObstructiveHighRiskFeatures', 'stableObstructiveFrequentAngina'],
        stableNonobstructiveSymptoms: [],
        stableObstructiveRisk: [],
        acuteKnownCAD: ['acuteRecentTest', 'acuteCadType', 'acuteObstructiveHighRiskFeatures'],
        acuteCADType: ['acuteObstructiveHighRiskFeatures'],
        acuteNoKnownCADRecentTest: []
      }[stepId] || [];

      downstream.forEach((key) => {
        next[key] = Array.isArray(initialForm[key]) ? [] : initialForm[key];
      });

      return next;
    });
  };

  const goToStep = (nextStep, current = currentStep) => {
    triggerTransition();
    setCurrentStep(nextStep);
    setHistory((prev) => [...prev, nextStep]);
  };

  const goBack = () => {
    if (history.length <= 1) return;
    const previousStep = history[history.length - 2];
    clearFromStep(previousStep);
    triggerTransition();
    setCurrentStep(previousStep);
    setHistory((prev) => prev.slice(0, -1));
  };

  const handleIntakeAdvance = (patch = {}) => {
    const nextForm = { ...form, ...patch };
    if (!nextForm.patientAge || !nextForm.sex || !nextForm.symptomStatus) return;

    setForm(nextForm);
    if (nextForm.symptomStatus === 'asymptomatic') {
      goToStep('asymptomaticLeftMain', 'intake');
    } else {
      goToStep('chestPainUnstable', 'intake');
    }
  };

  const downloadPdf = () => {
    const doc = new jsPDF();
    let y = 16;
    doc.setFontSize(18);
    doc.text('Chest Pain Evaluation Summary', 14, y);
    y += 10;

    doc.setFontSize(10);
    summarySelections.forEach(([label, value]) => {
      const text = `${label}: ${value}`;
      const lines = doc.splitTextToSize(text, 180);
      doc.text(lines, 14, y);
      y += lines.length * 5 + 1;
      if (y > 250) {
        doc.addPage();
        y = 16;
      }
    });

    y += 4;
    doc.setFontSize(13);
    doc.text('Recommendations', 14, y);
    y += 8;
    doc.setFontSize(10);
    recs.forEach((rec, index) => {
      const text = `${index + 1}. [${rec.level}] ${rec.text}`;
      const lines = doc.splitTextToSize(text, 180);
      doc.text(lines, 14, y);
      y += lines.length * 5 + 2;
      if (y > 250) {
        doc.addPage();
        y = 16;
      }
    });

    if (notes.length) {
      y += 4;
      doc.setFontSize(12);
      doc.text('Notes', 14, y);
      y += 7;
      doc.setFontSize(10);
      notes.forEach((note, idx) => {
        const lines = doc.splitTextToSize(`${idx + 1}. ${note}`, 180);
        doc.text(lines, 14, y);
        y += lines.length * 5 + 2;
      });
    }

    y += 8;
    const disclaimer = 'This tool was made to help clinicians in decision making and should not replace clinical human reasoning.';
    const disclaimerLines = doc.splitTextToSize(disclaimer, 180);
    doc.setFontSize(10);
    doc.text(disclaimerLines, 14, y);

    doc.save(`chest-pain-summary-${form.patientName || 'patient'}.pdf`);
  };

  const renderStep = () => {
    switch (currentStep) {
      case 'intake':
        return (
          <div className="step-grid hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">Clinical Decision Support</div>
              <h1>Chest Pain Evaluation Tool</h1>
              <p>
                A modern step-by-step workflow to support clinicians evaluating asymptomatic patients,
                stable chest pain, and acute chest pain.
              </p>
              <div className="glass-list">
                <div><strong>Dynamic branching</strong><span>Each answer opens the correct pathway automatically.</span></div>
                <div><strong>Risk-aware recommendations</strong><span>Class I and Class 2A options are color-coded.</span></div>
                <div><strong>Exportable summary</strong><span>Generate a PDF at the end for documentation.</span></div>
              </div>
            </div>
            <div className="panel form-panel">
              <div className="panel-title">Start a new evaluation</div>
              <div className="form-grid">
                <label>
                  <span>Date</span>
                  <input type="date" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} />
                </label>
                <label>
                  <span>Patient name <em>(optional)</em></span>
                  <input type="text" value={form.patientName} placeholder="Enter patient name" onChange={(e) => setForm((p) => ({ ...p, patientName: e.target.value }))} />
                </label>
                <label>
                  <span>Patient age</span>
                  <input type="number" min="0" max="120" value={form.patientAge} placeholder="Enter age" onChange={(e) => {
                    const value = e.target.value;
                    setForm((p) => ({ ...p, patientAge: value }));
                    handleIntakeAdvance({ patientAge: value });
                  }} />
                </label>
                <label>
                  <span>Medical number <em>(optional)</em></span>
                  <input type="text" value={form.medicalNumber} placeholder="Enter medical number" onChange={(e) => setForm((p) => ({ ...p, medicalNumber: e.target.value }))} />
                </label>
              </div>

              <div className="section-label">Sex</div>
              <div className="choices two-cols">
                {optionCard('Male', 'Risk thresholds: ≤39 low, 40–69 intermediate, ≥70 high', () => {
                  handleIntakeAdvance({ sex: 'male' });
                }, form.sex === 'male')}
                {optionCard('Female', 'Risk thresholds: ≤59 low, ≥60 intermediate', () => {
                  handleIntakeAdvance({ sex: 'female' });
                }, form.sex === 'female')}
              </div>

              <div className="section-label">Presentation</div>
              <div className="choices two-cols">
                {optionCard('Chest pain', 'Starts the chest pain pathway and age / sex risk stratification', () => {
                  handleIntakeAdvance({ symptomStatus: 'chest_pain' });
                }, form.symptomStatus === 'chest_pain')}
                {optionCard('Asymptomatic', 'Starts the asymptomatic preventive pathway', () => {
                  handleIntakeAdvance({ symptomStatus: 'asymptomatic' });
                }, form.symptomStatus === 'asymptomatic')}
              </div>

              {risk ? <div className="risk-chip">Calculated chest pain risk: <strong>{risk}</strong></div> : null}
            </div>
          </div>
        );

      case 'asymptomaticLeftMain':
        return (
          <div className="panel">
            <div className="question">Is the patient known to have a left main stent?</div>
            <div className="choices two-cols">
              {optionCard('Yes', 'Cardiac CT screening may be considered if clinically appropriate.', () => {
                setForm((p) => ({ ...p, leftMainStent: 'yes' }));
                goToStep('summary');
              })}
              {optionCard('No', 'Proceed to ASCVD assessment.', () => {
                setForm((p) => ({ ...p, leftMainStent: 'no' }));
                goToStep('asymptomaticAscvd');
              })}
            </div>
          </div>
        );

      case 'asymptomaticAscvd':
        return (
          <div className="panel narrow-panel">
            <div className="question">Enter the ASCVD score (%)</div>
            <label className="single-field">
              <span>ASCVD score</span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={form.ascvdScore}
                placeholder="Example: 7.5"
                onChange={(e) => {
                  const value = e.target.value;
                  setForm((p) => ({ ...p, ascvdScore: value }));
                  if (value === '') return;
                  const score = Number(value);
                  if (score < 5) goToStep('asymptomaticFamilyHistory');
                  else goToStep('summary');
                }}
              />
            </label>
            <div className="hint">&lt;5% opens family history assessment. 5–20% goes directly to calcium scoring recommendation. &gt;20% receives intensive preventive guidance.</div>
          </div>
        );

      case 'asymptomaticFamilyHistory':
        return (
          <div className="panel">
            <div className="question">Is there a family history of CAD?</div>
            <div className="choices two-cols">
              {optionCard('Yes', 'Recommend calcium scoring.', () => {
                setForm((p) => ({ ...p, familyHistoryCAD: 'yes' }));
                goToStep('summary');
              })}
              {optionCard('No', 'Emphasize preventive care; no routine calcium scoring branch.', () => {
                setForm((p) => ({ ...p, familyHistoryCAD: 'no' }));
                goToStep('summary');
              })}
            </div>
          </div>
        );

      case 'chestPainUnstable':
        return (
          <div className="panel">
            <div className="question">Select any features suggesting unstable chest pain</div>
            <div className="subquestion">Select all that apply. If one or more are present, the patient is treated as unstable.</div>
            <div className="choices">
              {unstableOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`choice-card ${form.unstableFeatures.includes(option) ? 'active' : ''}`}
                  onClick={() => {
                    const exists = form.unstableFeatures.includes(option);
                    const next = exists
                      ? form.unstableFeatures.filter((item) => item !== option)
                      : [...form.unstableFeatures, option];
                    setForm((p) => ({ ...p, unstableFeatures: next }));
                  }}
                >
                  <span className="choice-title">{option}</span>
                </button>
              ))}
            </div>
            <div className="action-row">
              <button className="ghost-btn" type="button" onClick={() => {
                if (form.unstableFeatures.length > 0) goToStep('summary');
                else goToStep('chestPainAcute');
              }}>
                Continue
              </button>
            </div>
          </div>
        );

      case 'chestPainAcute':
        return (
          <div className="panel">
            <div className="question">Is the chest pain acute?</div>
            <div className="choices two-cols">
              {optionCard('Yes, acute chest pain', 'Proceed through the acute chest pain pathway.', () => {
                setForm((p) => ({ ...p, isAcute: 'yes' }));
                goToStep('acuteKnownCAD');
              })}
              {optionCard('No, not acute', 'Proceed through the stable chest pain pathway.', () => {
                setForm((p) => ({ ...p, isAcute: 'no' }));
                goToStep('stableKnownCAD');
              })}
            </div>
          </div>
        );

      case 'stableKnownCAD':
        return (
          <div className="panel">
            <div className="question">Does the patient have known CAD?</div>
            <div className="choices two-cols">
              {optionCard('No known CAD', 'Recommendation will be based on age / sex risk category.', () => {
                setForm((p) => ({ ...p, knownCAD: 'no' }));
                goToStep('summary');
              })}
              {optionCard('Known CAD', 'Proceed to define nonobstructive vs obstructive CAD.', () => {
                setForm((p) => ({ ...p, knownCAD: 'yes' }));
                goToStep('stableCADType');
              })}
            </div>
          </div>
        );

      case 'stableCADType':
        return (
          <div className="panel">
            <div className="question">What type of known CAD is present?</div>
            <div className="choices two-cols">
              {optionCard('Nonobstructive CAD', 'Stenosis <50%', () => {
                setForm((p) => ({ ...p, cadType: 'nonobstructive' }));
                goToStep('stableNonobstructiveSymptoms');
              })}
              {optionCard('Obstructive CAD', 'Stenosis >50%', () => {
                setForm((p) => ({ ...p, cadType: 'obstructive' }));
                goToStep('stableObstructiveRisk');
              })}
            </div>
          </div>
        );

      case 'stableNonobstructiveSymptoms':
        return (
          <div className="panel">
            <div className="question">Are symptoms persisting?</div>
            <div className="choices two-cols">
              {optionCard('Yes', 'Add CCTA ± FFR-CT and stress testing as Class 2A recommendations.', () => {
                setForm((p) => ({ ...p, persistentSymptoms: 'yes' }));
                goToStep('summary');
              })}
              {optionCard('No', 'Preventive intensification and deferral of testing only.', () => {
                setForm((p) => ({ ...p, persistentSymptoms: 'no' }));
                goToStep('summary');
              })}
            </div>
          </div>
        );

      case 'stableObstructiveRisk':
        return (
          <div className="panel">
            <div className="question">Select high-risk CAD features, then indicate whether angina is frequent</div>
            <div className="subquestion">Selecting one or more high-risk features automatically places the patient in the high-risk CAD branch.</div>
            <div className="choices two-cols">
              {highRiskCadOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`choice-card ${form.stableObstructiveHighRiskFeatures.includes(option) ? 'active' : ''}`}
                  onClick={() => {
                    const exists = form.stableObstructiveHighRiskFeatures.includes(option);
                    const next = exists
                      ? form.stableObstructiveHighRiskFeatures.filter((item) => item !== option)
                      : [...form.stableObstructiveHighRiskFeatures, option];
                    setForm((p) => ({ ...p, stableObstructiveHighRiskFeatures: next }));
                  }}
                >
                  <span className="choice-title">{option}</span>
                </button>
              ))}
            </div>
            <div className="section-label">Is angina frequent?</div>
            <div className="choices two-cols">
              {optionCard('Yes', 'Recommend invasive angiography ± FFR studies.', () => {
                setForm((p) => ({ ...p, stableObstructiveFrequentAngina: 'yes' }));
                goToStep('summary');
              }, form.stableObstructiveFrequentAngina === 'yes')}
              {optionCard('No', 'Recommendation depends on whether high-risk features were selected.', () => {
                setForm((p) => ({ ...p, stableObstructiveFrequentAngina: 'no' }));
                goToStep('summary');
              }, form.stableObstructiveFrequentAngina === 'no')}
            </div>
          </div>
        );

      case 'acuteKnownCAD':
        return (
          <div className="panel">
            <div className="question">In the acute chest pain setting, does the patient have known CAD?</div>
            <div className="choices two-cols">
              {optionCard('No known CAD', 'Proceed to recent test assessment.', () => {
                setForm((p) => ({ ...p, knownCADAcute: 'no' }));
                goToStep('acuteNoKnownCADRecentTest');
              })}
              {optionCard('Known CAD', 'Proceed to define CAD severity.', () => {
                setForm((p) => ({ ...p, knownCADAcute: 'yes' }));
                goToStep('acuteCADType');
              })}
            </div>
          </div>
        );

      case 'acuteNoKnownCADRecentTest':
        return (
          <div className="panel">
            <div className="question">Which recent test category applies?</div>
            <div className="choices">
              {optionCard('Normal CCTA ≤2 years OR negative stress test ≤1 year', 'Recommend discharge from hospital.', () => {
                setForm((p) => ({ ...p, acuteRecentTest: 'normal_recent' }));
                goToStep('summary');
              })}
              {optionCard('Inconclusive or mildly abnormal stress test <1 year', 'Recommend CCTA as Class 2A.', () => {
                setForm((p) => ({ ...p, acuteRecentTest: 'inconclusive_mild' }));
                goToStep('summary');
              })}
              {optionCard('Prior moderate or severely abnormal test <1 year', 'Recommend invasive coronary angiography as Class I.', () => {
                setForm((p) => ({ ...p, acuteRecentTest: 'moderate_severe' }));
                goToStep('summary');
              })}
              {optionCard('No recent test', 'Recommend CCTA or stress testing as Class I.', () => {
                setForm((p) => ({ ...p, acuteRecentTest: 'no_recent' }));
                goToStep('summary');
              })}
            </div>
          </div>
        );

      case 'acuteCADType':
        return (
          <div className="panel">
            <div className="question">What type of known CAD is present?</div>
            <div className="choices two-cols">
              {optionCard('Nonobstructive CAD', 'Stenosis <50%', () => {
                setForm((p) => ({ ...p, acuteCadType: 'nonobstructive' }));
                goToStep('summary');
              })}
              {optionCard('Obstructive CAD', 'Stenosis >50%', () => {
                setForm((p) => ({ ...p, acuteCadType: 'obstructive' }));
                goToStep('acuteObstructiveRisk');
              })}
            </div>
          </div>
        );

      case 'acuteObstructiveRisk':
        return (
          <div className="panel">
            <div className="question">Select any high-risk CAD features</div>
            <div className="subquestion">If at least one is selected, coronary angiography becomes a Class I recommendation.</div>
            <div className="choices two-cols">
              {highRiskCadOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`choice-card ${form.acuteObstructiveHighRiskFeatures.includes(option) ? 'active' : ''}`}
                  onClick={() => {
                    const exists = form.acuteObstructiveHighRiskFeatures.includes(option);
                    const next = exists
                      ? form.acuteObstructiveHighRiskFeatures.filter((item) => item !== option)
                      : [...form.acuteObstructiveHighRiskFeatures, option];
                    setForm((p) => ({ ...p, acuteObstructiveHighRiskFeatures: next }));
                  }}
                >
                  <span className="choice-title">{option}</span>
                </button>
              ))}
            </div>
            <div className="action-row">
              <button className="ghost-btn" type="button" onClick={() => goToStep('summary')}>
                Continue
              </button>
            </div>
          </div>
        );

      case 'summary':
        return (
          <div className="summary-grid">
            <div className="panel">
              <div className="panel-title">User selections</div>
              <div className="summary-list">
                {summarySelections.map(([label, value]) => (
                  <div className="summary-row" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            </div>
            <div className="panel">
              <div className="panel-title">Recommendations</div>
              <div className="recommendations">
                {recs.length ? recs.map((rec, index) => (
                  <div key={`${rec.level}-${index}`} className="recommendation-card">
                    <span className={classBadge(rec.level)}>{rec.level}</span>
                    <p>{rec.text}</p>
                  </div>
                )) : <div className="empty-state">Complete the pathway to generate recommendations.</div>}
              </div>

              {notes.length ? (
                <div className="notes-box">
                  <div className="section-label">Notes</div>
                  {notes.map((note, idx) => <p key={idx}>{note}</p>)}
                </div>
              ) : null}

              <div className="action-row wrap">
                <button className="primary-btn" type="button" onClick={downloadPdf}>Download PDF summary</button>
                <button className="ghost-btn" type="button" onClick={() => {
                  setForm(initialForm);
                  setCurrentStep('intake');
                  setHistory(['intake']);
                }}>Start new evaluation</button>
              </div>

              <div className="disclaimer">
                This tool was made to help clinicians in decision making and should not replace clinical human reasoning.
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="app-shell">
      <div className="bg-orb orb-1" />
      <div className="bg-orb orb-2" />
      <div className="bg-grid" />

      <main className={`main-card ${pulse ? 'animate-step' : ''}`}>
        <header className="topbar">
          <div>
            <div className="topbar-kicker">Interactive algorithm</div>
            <div className="topbar-title">{STEP_TITLES[currentStep]}</div>
          </div>
          <div className="topbar-right">
            {currentStep !== 'intake' ? <button className="ghost-btn" type="button" onClick={goBack}>← Previous</button> : null}
          </div>
        </header>
        {renderStep()}
      </main>
    </div>
  );
}

export default App;
