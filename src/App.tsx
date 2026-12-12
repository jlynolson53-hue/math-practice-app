import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ComboHeader, type ActiveTab } from './components/ComboHeader';
import { FastMode } from './pages/FastMode';
import { DeepMode } from './pages/DeepMode';
import { SettingsPage } from './pages/SettingsPage';
import { loadActiveQuestions } from './data/questionBank';
import {
  DEFAULT_SETTINGS,
  getSettings,
  listAttempts,
  overrideAttemptCorrect,
  saveAttempt,
  saveSettings
} from './services/db';
import {
  triggerCorrectFeedback,
  triggerWrongFeedback
} from './services/feedback';
import type { AppSettings, AttemptRecord, Question } from './types/question';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('fast');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isCustomBank, setIsCustomBank] = useState(false);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [ready, setReady] = useState(false);

  const reloadBank = useCallback(async () => {
    const res = await loadActiveQuestions();
    setQuestions(res.questions);
    setIsCustomBank(res.isCustom);
  }, []);

  useEffect(() => {
    Promise.all([getSettings(), loadActiveQuestions(), listAttempts()]).then(
      ([s, bank, hist]) => {
        setSettings(s);
        setQuestions(bank.questions);
        setIsCustomBank(bank.isCustom);
        setAttempts(hist);
        setReady(true);
      }
    );
  }, []);

  const fastQuestions = useMemo(
    () => questions.filter((q) => q.difficulty === 'basic'),
    [questions]
  );

  const deepQuestions = useMemo(
    () => questions.filter((q) => q.difficulty === 'medium'),
    [questions]
  );

  const handleUpdateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next).catch(() => {});
  }, []);

  const handleAttemptComplete = useCallback(
    (record: AttemptRecord) => {
      setAttempts((prev) => [record, ...prev]);
      saveAttempt(record).catch(() => {});

      if (record.isCorrect) {
        setCombo((prev) => {
          const next = prev + 1;
          setMaxCombo((m) => Math.max(m, next));
          triggerCorrectFeedback(next, {
            sound: settings.soundEnabled,
            vibrate: settings.vibrateEnabled
          });
          return next;
        });
      } else {
        setCombo(0);
        triggerWrongFeedback({
          sound: settings.soundEnabled,
          vibrate: settings.vibrateEnabled
        });
      }
    },
    [settings.soundEnabled, settings.vibrateEnabled]
  );

  const handleOverrideCorrect = useCallback(
    (attemptId: string) => {
      setAttempts((prev) =>
        prev.map((item) =>
          item.id === attemptId
            ? { ...item, isCorrect: true, overridden: true }
            : item
        )
      );
      overrideAttemptCorrect(attemptId).catch(() => {});
      setCombo((prev) => {
        const next = prev + 1;
        setMaxCombo((m) => Math.max(m, next));
        triggerCorrectFeedback(next, {
          sound: settings.soundEnabled,
          vibrate: settings.vibrateEnabled
        });
        return next;
      });
    },
    [settings.soundEnabled, settings.vibrateEnabled]
  );

  if (!ready) {
    return (
      <div className="app-shell loading-screen">
        <span>正在加载本地题库与配置...</span>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <ComboHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        combo={combo}
        maxCombo={maxCombo}
        elapsedSec={elapsedSec}
      />

      <main className="main-stage">
        {activeTab === 'fast' && (
          <FastMode
            questions={fastQuestions}
            settings={settings}
            onAttemptComplete={handleAttemptComplete}
            onOverrideCorrect={handleOverrideCorrect}
            onElapsedChange={setElapsedSec}
          />
        )}

        {activeTab === 'deep' && (
          <DeepMode
            questions={deepQuestions}
            settings={settings}
            onAttemptComplete={handleAttemptComplete}
            onOverrideCorrect={handleOverrideCorrect}
            onElapsedChange={setElapsedSec}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            questions={questions}
            isCustomBank={isCustomBank}
            onBankChanged={reloadBank}
            attempts={attempts}
            onAttemptsCleared={() => {
              setAttempts([]);
              setCombo(0);
              setMaxCombo(0);
            }}
          />
        )}
      </main>
    </div>
  );
};
