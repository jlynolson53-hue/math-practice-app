import React from 'react';
import { Check, RefreshCw, Sparkles, X } from 'lucide-react';
import { MathFormula } from './MathText';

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

interface RecognitionSheetProps {
  open: boolean;
  latex: string;
  ocrLatencyMs?: number;
  grading: boolean;
  onChangeLatex: (val: string) => void;
  onConfirmGrade: () => void;
  onReRecognize: () => void;
  onClose: () => void;
}

export const RecognitionSheet: React.FC<RecognitionSheetProps> = ({
  open,
  latex,
  ocrLatencyMs,
  grading,
  onChangeLatex,
  onConfirmGrade,
  onReRecognize,
  onClose
}) => {
  if (!open) return null;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-title-row">
          <h3 className="sheet-title">
            <Sparkles size={18} color="#2563eb" />
            确认识别结果
            {ocrLatencyMs !== undefined && (
              <span className="badge">{ocrLatencyMs} ms</span>
            )}
          </h3>
          <button type="button" className="sheet-close-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="katex-preview-stage">
          <MathFormula latex={latex} displayMode />
        </div>

        <input
          type="text"
          className="latex-field"
          value={latex}
          onChange={(e) => onChangeLatex(e.target.value)}
          placeholder="可直接微调 LaTeX，例如 \frac{2}{3}"
          spellCheck={false}
          disabled={grading}
        />

        <div className="chip-scroll">
          {QUICK_SNIPPETS.map((item) => (
            <button
              key={item.label}
              type="button"
              className="math-chip"
              onClick={() => onChangeLatex(`${latex}${item.value}`)}
              disabled={grading}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="btn-row-2">
          <button
            type="button"
            className="btn-3d neutral"
            onClick={onReRecognize}
            disabled={grading}
          >
            <RefreshCw size={16} />
            重新识别
          </button>
          <button
            type="button"
            className="btn-3d primary"
            onClick={onConfirmGrade}
            disabled={grading || !latex.trim()}
          >
            <Check size={17} />
            {grading ? '判分中...' : '确认判分'}
          </button>
        </div>
      </div>
    </div>
  );
};
