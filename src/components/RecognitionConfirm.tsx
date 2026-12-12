import React from 'react';
import { MathFormula } from './MathText';
import type { GradeResult } from '../types/question';

const QUICK_SNIPPETS = [
  { label: '分数', value: '\\frac{}{}' },
  { label: '根号', value: '\\sqrt{}' },
  { label: 'π', value: '\\pi' },
  { label: '上标', value: '^{}' },
  { label: '下标', value: '_{}' },
  { label: '±', value: '\\pm' },
  { label: 'sin', value: '\\sin' },
  { label: 'cos', value: '\\cos' }
];

interface RecognitionConfirmProps {
  latex: string;
  ocrLatencyMs?: number;
  standardAnswer: string;
  gradeResult: GradeResult | null;
  overridden: boolean;
  grading: boolean;
  onChangeLatex: (val: string) => void;
  onConfirmGrade: () => void;
  onOverrideCorrect: () => void;
  onReRecognize: () => void;
}

export const RecognitionConfirm: React.FC<RecognitionConfirmProps> = ({
  latex,
  ocrLatencyMs,
  standardAnswer,
  gradeResult,
  overridden,
  grading,
  onChangeLatex,
  onConfirmGrade,
  onOverrideCorrect,
  onReRecognize
}) => {
  const effectiveCorrect = gradeResult ? gradeResult.isCorrect || overridden : false;

  return (
    <div className="confirm-card">
      <div className="confirm-header">
        <span>识别结果确认（可手动微调）</span>
        {ocrLatencyMs !== undefined && (
          <span className="latency-badge">识别 {ocrLatencyMs} ms</span>
        )}
      </div>

      <div className="katex-preview-box">
        <MathFormula latex={latex} displayMode />
      </div>

      <input
        type="text"
        className="latex-input"
        value={latex}
        onChange={(e) => onChangeLatex(e.target.value)}
        placeholder="在此修改 LaTeX，例如 \frac{2}{3}"
        spellCheck={false}
        disabled={grading}
      />

      <div className="snippet-row">
        {QUICK_SNIPPETS.map((item) => (
          <button
            key={item.label}
            type="button"
            className="snippet-chip"
            onClick={() => onChangeLatex(`${latex}${item.value}`)}
            disabled={grading}
          >
            {item.label}
          </button>
        ))}
      </div>

      {!gradeResult ? (
        <div className="confirm-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={onReRecognize}
            disabled={grading}
          >
            重新识别
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={onConfirmGrade}
            disabled={grading || !latex.trim()}
          >
            {grading ? '判分中...' : '确认并判分'}
          </button>
        </div>
      ) : (
        <div className={`grade-banner ${effectiveCorrect ? 'correct' : 'wrong'}`}>
          <div className="grade-banner-top">
            <strong>
              {effectiveCorrect
                ? overridden
                  ? '已手动覆盖为：正确'
                  : '回答正确'
                : '回答有误'}
            </strong>
            <span className="latency-badge">
              {gradeResult.method === 'ai' ? 'AI 判定' : '本地判定'} · {gradeResult.latencyMs} ms
            </span>
          </div>
          <p className="grade-reason">{gradeResult.reason}</p>
          <div className="std-answer-row">
            <span>标准答案：</span>
            <MathFormula latex={standardAnswer} displayMode={false} />
          </div>
          {!effectiveCorrect && (
            <button
              type="button"
              className="btn override-btn"
              onClick={onOverrideCorrect}
            >
              我这题其实对了（一键覆盖）
            </button>
          )}
        </div>
      )}
    </div>
  );
};
