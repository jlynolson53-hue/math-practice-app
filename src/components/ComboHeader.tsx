import React, { useEffect, useState } from 'react';
import { Flame, Layers, Settings, Timer, Zap } from 'lucide-react';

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
  const [pop, setPop] = useState(false);

  useEffect(() => {
    if (combo > 0) {
      setPop(true);
      const t = window.setTimeout(() => setPop(false), 380);
      return () => window.clearTimeout(t);
    }
  }, [combo]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <header className="top-bar">
      <nav className="segmented-nav" aria-label="模式切换">
        <button
          type="button"
          className={`seg-btn ${activeTab === 'fast' ? 'active' : ''}`}
          onClick={() => onSelectTab('fast')}
        >
          <Zap size={15} />
          <span>速刷</span>
        </button>
        <button
          type="button"
          className={`seg-btn ${activeTab === 'deep' ? 'active' : ''}`}
          onClick={() => onSelectTab('deep')}
        >
          <Layers size={15} />
          <span>深练</span>
        </button>
        <button
          type="button"
          className={`seg-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => onSelectTab('settings')}
          aria-label="设置"
        >
          <Settings size={15} />
        </button>
      </nav>

      <div className="header-metrics">
        {elapsedSec !== undefined && activeTab !== 'settings' && (
          <span className="metric-pill">
            <Timer size={14} />
            {formatTime(elapsedSec)}
          </span>
        )}
        <span
          className={`metric-pill combo-pill ${combo === 0 ? 'zero' : ''} ${pop ? 'pop' : ''}`}
          title={`最高连对 ${maxCombo}`}
        >
          <Flame size={14} fill={combo > 0 ? 'currentColor' : 'none'} />
          {combo}
        </span>
      </div>
    </header>
  );
};
