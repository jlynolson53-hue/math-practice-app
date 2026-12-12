import React, { useEffect, useRef, useState } from 'react';
import type { AppSettings, AttemptRecord, GradeResult, Question } from '../types/question';
import { MathText } from '../components/MathText';
import { HandwritingCanvas, type HandwritingCanvasHandle } from '../components/HandwritingCanvas';
import { RecognitionConfirm } from '../components/RecognitionConfirm';
import { HintDrawer } from '../components/HintDrawer';
import { gradeMathAnswer, recognizeHandwriting } from '../services/aiService';

interface DeepModeProps {
  questions: Question[];
  settings: AppSettings;
  onAttemptComplete: (record: AttemptRecord) => void;
  onOverrideCorrect: (attemptId: string) => void;
  onElapsedChange: (sec: number) => void;
}

export const DeepMode: React.FC<DeepModeProps> = ({
  questions,
  settings,
  onAttemptComplete,
  onOverrideCorrect,
  onElapsedChange
}) => {
  const [index, setIndex] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hasAnswerStrokes, setHasAnswerStrokes] = useState(false);
  const [padTab, setPadTab] = useState<'scratch' | 'answer'>('scratch');

  const [recognizing, setRecognizing] = useState(false);
  const [recognizedLatex, setRecognizedLatex] = useState<string | null>(null);
  const [ocrLatencyMs, setOcrLatencyMs] = useState<number | undefined>(undefined);
  const [grading, setGrading] = useState(false);
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const [overridden, setOverridden] = useState(false);
  const [lastAttemptId, setLastAttemptId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const scratchRef = useRef<HandwritingCanvasHandle | null>(null);
  const answerRef = useRef<HandwritingCanvasHandle | null>(null);
  const startTimeRef = useRef<number>(Date.now());

  const current = questions[index % Math.max(1, questions.length)];

  useEffect(() => {
    startTimeRef.current = Date.now();
    onElapsedChange(0);
    const timer = window.setInterval(() => {
      onElapsedChange(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [index, current?.id, onElapsedChange]);

  const resetAll = () => {
    setHintsUsed(0);
    setHasAnswerStrokes(false);
    setPadTab('scratch');
    setRecognizing(false);
    setRecognizedLatex(null);
    setOcrLatencyMs(undefined);
    setGrading(false);
    setGradeResult(null);
    setOverridden(false);
    setLastAttemptId(null);
    setErrorMsg(null);
    scratchRef.current?.clear();
    answerRef.current?.clear();
  };

  const goNext = () => {
    resetAll();
    setIndex((prev) => (prev + 1) % Math.max(1, questions.length));
  };

  const goPrev = () => {
    resetAll();
    setIndex((prev) => (prev - 1 + questions.length) % Math.max(1, questions.length));
  };

  if (!current) {
    return (
      <div className="empty-state">
        <p>当前题库没有中档题（difficulty: medium）。</p>
      </div>
    );
  }

  const handleRecognizeFinal = async () => {
    setErrorMsg(null);
    const dataUrl = answerRef.current?.exportPngDataUrl();
    if (!dataUrl) {
      setErrorMsg('请先切换到「最终答案板」写下最终答案');
      return;
    }
    setRecognizing(true);
    try {
      const res = await recognizeHandwriting(dataUrl, settings, current.answer);
      setRecognizedLatex(res.latex);
      setOcrLatencyMs(res.latencyMs);
      setGradeResult(null);
      setOverridden(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '识别失败');
    } finally {
      setRecognizing(false);
    }
  };

  const handleConfirmGrade = async () => {
    if (!recognizedLatex) return;
    setErrorMsg(null);
    setGrading(true);
    try {
      const res = await gradeMathAnswer({
        question: current,
        userLatex: recognizedLatex,
        settings
      });
      setGradeResult(res);
      const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setLastAttemptId(id);
      onAttemptComplete({
        id,
        questionId: current.id,
        mode: 'deep',
        userAnswer: recognizedLatex,
        isCorrect: res.isCorrect,
        overridden: false,
        hintsUsed,
        durationMs: Date.now() - startTimeRef.current,
        aiReason: res.reason,
        timestamp: Date.now()
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '判分失败');
    } finally {
      setGrading(false);
    }
  };

  const handleOverride = () => {
    if (!lastAttemptId || overridden) return;
    setOverridden(true);
    onOverrideCorrect(lastAttemptId);
  };

  return (
    <section className="deep-card">
      <div className="question-meta">
        <span className="tag module-tag">{current.module}</span>
        <span className="tag">{current.knowledge_point}</span>
        <span className="tag muted">
          {current.type === 'solution' ? '中档解答' : '中档填空'} · {(index % questions.length) + 1}/{questions.length}
        </span>
      </div>

      <div className="stem-box">
        <MathText text={current.stem_latex} />
      </div>

      {current.image && (
        <div className="question-image-wrap">
          <img src={current.image} alt="题目配图" className="question-image" />
        </div>
      )}

      <HintDrawer
        hints={current.hints}
        unlockedCount={hintsUsed}
        onUnlockNext={() => setHintsUsed((c) => Math.min(3, c + 1))}
      />

      <div className="pad-switcher">
        <button
          type="button"
          className={`pad-tab ${padTab === 'scratch' ? 'active' : ''}`}
          onClick={() => setPadTab('scratch')}
        >
          草稿演算板
        </button>
        <button
          type="button"
          className={`pad-tab ${padTab === 'answer' ? 'active' : ''}`}
          onClick={() => setPadTab('answer')}
        >
          最终答案板（提交识别）
        </button>
      </div>

      <div style={{ display: padTab === 'scratch' ? 'block' : 'none' }}>
        <HandwritingCanvas
          ref={scratchRef}
          height={290}
          placeholder="在此自由演算推导（不参与识别）"
        />
      </div>

      <div style={{ display: padTab === 'answer' ? 'block' : 'none' }}>
        <HandwritingCanvas
          ref={answerRef}
          height={210}
          placeholder="只在此写下最终答案，供 AI 识别判分"
          onStrokeChange={setHasAnswerStrokes}
          disabled={recognizing || grading}
        />

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {recognizedLatex === null && (
          <button
            type="button"
            className="btn primary full-width"
            onClick={handleRecognizeFinal}
            disabled={recognizing || !hasAnswerStrokes}
          >
            {recognizing ? 'AI 识别最终答案中...' : '识别最终答案'}
          </button>
        )}

        {recognizedLatex !== null && (
          <RecognitionConfirm
            latex={recognizedLatex}
            ocrLatencyMs={ocrLatencyMs}
            standardAnswer={current.answer}
            gradeResult={gradeResult}
            overridden={overridden}
            grading={grading}
            onChangeLatex={setRecognizedLatex}
            onConfirmGrade={handleConfirmGrade}
            onOverrideCorrect={handleOverride}
            onReRecognize={handleRecognizeFinal}
          />
        )}
      </div>

      <div className="feed-footer">
        <span className="swipe-tip">{current.source}</span>
        <div className="footer-nav">
          <button type="button" className="btn secondary compact" onClick={goPrev}>
            上一题
          </button>
          <button type="button" className="btn primary compact" onClick={goNext}>
            下一题
          </button>
        </div>
      </div>
    </section>
  );
};
