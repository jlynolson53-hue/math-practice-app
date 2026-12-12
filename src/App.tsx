import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ComboHeader, type ActiveTab } from './components/ComboHeader';
import { ConfettiBurst } from './components/ConfettiBurst';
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
import { triggerCorrectFeedback, triggerWrongFeedback } from './services/feedback';
import type { AppSettings, AttemptRecord, Question } from './types/question';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('fast');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isCustomBank, setIsCustomBank] = useState(false);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [confettiTrigger, setConfettiTrigger] = useState(0);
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

  const bumpCombo = useCallback(
    (sound: boolean, vibrate: boolean) => {
      setCombo((prev) => {
        const next = prev + 1;
        setMaxCombo((m) => Math.max(m, next));
        if (next === 3 || next === 5 || next % 10 === 0) {
          setConfettiTrigger((c) => c + 1);
        }
        triggerCorrectFeedback(next, { sound, vibrate });
        return next;
      });
    },
    []
  );

  const handleAttemptComplete = useCallback(
    (record: AttemptRecord) => {
      setAttempts((prev) => [record, ...prev]);
      saveAttempt(record).catch(() => {});

      if (record.isCorrect) {
        bumpCombo(settings.soundEnabled, settings.vibrateEnabled);
      } else {
        setCombo(0);
        triggerWrongFeedback({
          sound: settings.soundEnabled,
          vibrate: settings.vibrateEnabled
        });
      }
    },
    [bumpCombo, settings.soundEnabled, settings.vibrateEnabled]
  );

  const handleOverrideCorrect = useCallback(
    (attemptId: string) => {
      setAttempts((prev) =>
        prev.map((item) =>
          item.id === attemptId ? { ...item, isCorrect: true, overridden: true } : item
        )
      );
      overrideAttemptCorrect(attemptId).catch(() => {});
      bumpCombo(settings.soundEnabled, settings.vibrateEnabled);
    },
    [bumpCombo, settings.soundEnabled, settings.vibrateEnabled]
  );

  if (!ready) {
    return (
      <div className="app-shell loading-screen">
        <span>正在加载...</span>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <ConfettiBurst trigger={confettiTrigger} />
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
            maxCombo={maxCombo}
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
