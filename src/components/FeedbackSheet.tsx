import React from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { MathFormula } from './MathText';
import type { GradeResult } from '../types/question';

interface FeedbackSheetProps {
  open: boolean;
  gradeResult: GradeResult | null;
  overridden: boolean;
  standardAnswer: string;
  isChoice?: boolean;
  onOverrideCorrect?: () => void;
  onNext: () => void;
}

export const FeedbackSheet: React.FC<FeedbackSheetProps> = ({
  open,
  gradeResult,
  overridden,
  standardAnswer,
  isChoice = false,
  onOverrideCorrect,
  onNext
}) => {
  if (!open || !gradeResult) return null;

  const isCorrect = gradeResult.isCorrect || overridden;

  return (
    <div className={`feedback-sheet ${isCorrect ? 'correct' : 'wrong'}`}>
      <div className="feedback-head">
        <div className="feedback-verdict">
          {isCorrect ? (
            <>
              <CheckCircle2 size={24} />
              <span>{overridden ? '已覆盖为正确' : '漂亮，答对了！'}</span>
            </>
          ) : (
            <>
              <XCircle size={24} />
              <span>这题有偏差</span>
            </>
          )}
        </div>
        {!isChoice && gradeResult.method !== 'self' && (
          <span className="badge">
            {gradeResult.method === 'ai' ? 'AI 判分' : '本地秒判'} · {gradeResult.latencyMs}ms
          </span>
        )}
      </div>

      {gradeResult.reason && <p className="feedback-detail">{gradeResult.reason}</p>}

      {!isCorrect && (
        <div className="std-answer-pill">
          <span>标准答案：</span>
          {isChoice ? (
            <strong>{standardAnswer}</strong>
          ) : (
            <MathFormula latex={standardAnswer} displayMode={false} />
          )}
        </div>
      )}

      {!isCorrect && !isChoice && onOverrideCorrect && (
        <button type="button" className="btn-3d amber full compact" onClick={onOverrideCorrect}>
          <ShieldCheck size={16} />
          我这题其实对了（一键覆盖）
        </button>
      )}

      <button
        type="button"
        className={`btn-3d full ${isCorrect ? 'success' : 'danger'}`}
        onClick={onNext}
      >
        <span>下一题</span>
        <ArrowRight size={18} />
      </button>
    </div>
  );
};
