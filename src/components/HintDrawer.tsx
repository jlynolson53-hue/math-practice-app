import React from 'react';
import { Lightbulb, X } from 'lucide-react';
import { MathText } from './MathText';

const LAYER_LABELS = [
  '第 1 层 · 方向思路',
  '第 2 层 · 关键步骤',
  '第 3 层 · 完整解析'
];

interface HintSheetProps {
  open: boolean;
  hints: [string, string, string];
  unlockedCount: number;
  onUnlockNext: () => void;
  onClose: () => void;
}

export const HintSheet: React.FC<HintSheetProps> = ({
  open,
  hints,
  unlockedCount,
  onUnlockNext,
  onClose
}) => {
  if (!open) return null;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-title-row">
          <h3 className="sheet-title">
            <Lightbulb size={18} color="#f59e0b" />
            分层提示（{unlockedCount} / 3）
          </h3>
          <button type="button" className="sheet-close-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        {unlockedCount === 0 ? (
          <p className="helper-note">
            卡住时逐层解锁：先看方向，再看关键步骤，最后看完整解析。
          </p>
        ) : (
          hints.slice(0, unlockedCount).map((hint, idx) => (
            <div key={idx} className="hint-card-item">
              <div className="hint-step-label">{LAYER_LABELS[idx]}</div>
              <div className="hint-step-body">
                <MathText text={hint} />
              </div>
            </div>
          ))
        )}

        {unlockedCount < 3 ? (
          <button type="button" className="btn-3d amber full" onClick={onUnlockNext}>
            <Lightbulb size={17} />
            {unlockedCount === 0 ? '解锁第 1 层：方向思路' : `解锁第 ${unlockedCount + 1} 层`}
          </button>
        ) : (
          <button type="button" className="btn-3d neutral full" onClick={onClose}>
            收起解析，继续作答
          </button>
        )}
      </div>
    </div>
  );
};

interface HintPanelProps {
  hints: [string, string, string];
  unlockedCount: number;
  onUnlockNext: () => void;
}

/** 平板横屏：常驻在左栏的分层提示面板 */
export const HintPanel: React.FC<HintPanelProps> = ({ hints, unlockedCount, onUnlockNext }) => (
  <section className="hint-panel">
    <div className="hint-panel-title">
      <Lightbulb size={16} color="#f59e0b" />
      分层提示（{unlockedCount} / 3）
    </div>

    {unlockedCount === 0 ? (
      <p className="helper-note">卡住时逐层解锁：先看方向，再看关键步骤，最后看完整解析。</p>
    ) : (
      hints.slice(0, unlockedCount).map((hint, idx) => (
        <div key={idx} className="hint-card-item">
          <div className="hint-step-label">{LAYER_LABELS[idx]}</div>
          <div className="hint-step-body">
            <MathText text={hint} />
          </div>
        </div>
      ))
    )}

    {unlockedCount < 3 && (
      <button type="button" className="btn-3d amber full compact" onClick={onUnlockNext}>
        <Lightbulb size={15} />
        {unlockedCount === 0 ? '解锁第 1 层：方向思路' : `解锁第 ${unlockedCount + 1} 层`}
      </button>
    )}
  </section>
);
