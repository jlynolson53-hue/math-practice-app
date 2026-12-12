import React from 'react';
import { MathText } from './MathText';

const LAYER_LABELS = [
  '第 1 层 · 方向思路',
  '第 2 层 · 关键步骤',
  '第 3 层 · 完整解析'
];

interface HintDrawerProps {
  hints: [string, string, string];
  unlockedCount: number; // 0 - 3
  onUnlockNext: () => void;
}

export const HintDrawer: React.FC<HintDrawerProps> = ({
  hints,
  unlockedCount,
  onUnlockNext
}) => {
  return (
    <div className="hint-drawer">
      <div className="hint-header">
        <span className="hint-title">分层提示（已看 {unlockedCount} / 3）</span>
        {unlockedCount < 3 && (
          <button
            type="button"
            className="chip-btn active"
            onClick={onUnlockNext}
          >
            {unlockedCount === 0
              ? '看第 1 层提示'
              : `展开第 ${unlockedCount + 1} 层`}
          </button>
        )}
      </div>

      {unlockedCount > 0 && (
        <div className="hint-list">
          {hints.slice(0, unlockedCount).map((hint, idx) => (
            <div key={idx} className="hint-item">
              <div className="hint-layer-tag">{LAYER_LABELS[idx]}</div>
              <div className="hint-body">
                <MathText text={hint} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
