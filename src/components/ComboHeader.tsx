import React from 'react';

export type ActiveTab = 'fast' | 'deep' | 'settings';

interface ComboHeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  combo: number;
  maxCombo: number;
  elapsedSec?: number;
}

export const ComboHeader: React.FC<ComboHeaderProps> = ({
  activeTab,
  onSelectTab,
  combo,
  maxCombo,
  elapsedSec
}) => {
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <header className="top-bar">
      <nav className="mode-tabs" aria-label="模式切换">
        <button
          type="button"
          className={`mode-tab ${activeTab === 'fast' ? 'active' : ''}`}
          onClick={() => onSelectTab('fast')}
        >
          速刷
        </button>
        <button
          type="button"
          className={`mode-tab ${activeTab === 'deep' ? 'active' : ''}`}
          onClick={() => onSelectTab('deep')}
        >
          深练
        </button>
        <button
          type="button"
          className={`mode-tab ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => onSelectTab('settings')}
        >
          设置
        </button>
      </nav>

      <div className="status-pills">
        {elapsedSec !== undefined && activeTab !== 'settings' && (
          <span className="pill timer-pill">{formatTime(elapsedSec)}</span>
        )}
        <span
          className={`pill combo-pill ${combo >= 3 ? 'hot' : ''}`}
          title={`最高连对 ${maxCombo}`}
        >
          连对 {combo}
        </span>
      </div>
    </header>
  );
};
