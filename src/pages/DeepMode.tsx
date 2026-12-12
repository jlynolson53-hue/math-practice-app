import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Lightbulb, Sparkles } from 'lucide-react';
import type { AppSettings, AttemptRecord, GradeResult, Question } from '../types/question';
import { MathText } from '../components/MathText';
import { HandwritingCanvas, type HandwritingCanvasHandle } from '../components/HandwritingCanvas';
import { RecognitionSheet } from '../components/RecognitionConfirm';
import { HintSheet } from '../components/HintDrawer';
import { FeedbackSheet } from '../components/FeedbackSheet';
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
  const [stemCollapsed, setStemCollapsed] = useState(false);
  const [padTab, setPadTab] = useState<'scratch' | 'answer'>('scratch');
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [hasAnswerStrokes, setHasAnswerStrokes] = useState(false);

  const [recognizing, setRecognizing] = useState(false);
  const [recognizedLatex, setRecognizedLatex] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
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
    setStemCollapsed(false);
    setPadTab('scratch');
    setHintsUsed(0);
    setHintOpen(false);
    setHasAnswerStrokes(false);
    setRecognizing(false);
    setRecognizedLatex(null);
    setConfirmOpen(false);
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

  if (!current) {
    return (
      <div className="empty-state">
        <p>当前题库没有中档题（difficulty: medium）。</p>
      </div>
    );
  }

  const handleRecognizeFinal = async () => {
    setErrorMsg(null);
    if (padTab === 'scratch') {
      setPadTab('answer');
      return;
    }
    const dataUrl = answerRef.current?.exportPngDataUrl();
    if (!dataUrl) {
      setErrorMsg('请先在「最终答案」纸面上写下最终结果');
      return;
    }
    setRecognizing(true);
    try {
      const res = await recognizeHandwriting(dataUrl, settings, current.answer);
      setRecognizedLatex(res.latex);
      setOcrLatencyMs(res.latencyMs);
      setConfirmOpen(true);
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
      setConfirmOpen(false);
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
    <div className="deep-workspace">
      <section className="deep-stem-card">
        <div
          className="deep-stem-header"
          onClick={() => setStemCollapsed((v) => !v)}
          role="button"
          tabIndex={0}
        >
          <span className="badge module">{current.module}</span>
          <span className="badge">{current.knowledge_point}</span>
          <span className="badge counter">
            {(index % questions.length) + 1}/{questions.length}
          </span>
          {stemCollapsed ? <ChevronDown size={18} color="#64748b" /> : <ChevronUp size={18} color="#64748b" />}
        </div>

        <div className={`deep-stem-body ${stemCollapsed ? 'collapsed' : ''}`}>
          <MathText text={current.stem_latex} />
        </div>
      </section>

      {errorMsg && <div className="toast-banner err">{errorMsg}</div>}

      <div className="deep-canvas-area">
        <div style={{ display: padTab === 'scratch' ? 'flex' : 'none', flex: 1 }}>
          <HandwritingCanvas
            ref={scratchRef}
            height="100%"
            placeholder="草稿演算纸：自由推导，不参与识别"
          />
        </div>
        <div style={{ display: padTab === 'answer' ? 'flex' : 'none', flex: 1 }}>
          <HandwritingCanvas
            ref={answerRef}
            height="100%"
            placeholder="最终答案区：只写最终结果，供 AI 识别判分"
            onStrokeChange={setHasAnswerStrokes}
            disabled={recognizing || grading}
          />
        </div>
      </div>

      <div className="deep-dock">
        <button
          type="button"
          className="btn-3d neutral compact"
          onClick={() => setHintOpen(true)}
        >
          <Lightbulb size={16} color="#f59e0b" />
          提示 {hintsUsed}/3
        </button>

        <div className="pad-mode-pill">
          <button
            type="button"
            className={`pad-mode-btn ${padTab === 'scratch' ? 'active' : ''}`}
            onClick={() => setPadTab('scratch')}
          >
            草稿
          </button>
          <button
            type="button"
            className={`pad-mode-btn ${padTab === 'answer' ? 'active' : ''}`}
            onClick={() => setPadTab('answer')}
          >
            答案
          </button>
        </div>

        <button
          type="button"
          className="btn-3d primary compact"
          style={{ flex: 1 }}
          onClick={handleRecognizeFinal}
          disabled={recognizing || (padTab === 'answer' && !hasAnswerStrokes)}
        >
          <Sparkles size={15} />
          {recognizing
            ? '识别中...'
            : padTab === 'scratch'
              ? '写最终答案'
              : '提交识别'}
        </button>
      </div>

      <HintSheet
        open={hintOpen}
        hints={current.hints}
        unlockedCount={hintsUsed}
        onUnlockNext={() => setHintsUsed((c) => Math.min(3, c + 1))}
        onClose={() => setHintOpen(false)}
      />

      <RecognitionSheet
        open={confirmOpen}
        latex={recognizedLatex ?? ''}
        ocrLatencyMs={ocrLatencyMs}
        grading={grading}
        onChangeLatex={(v) => setRecognizedLatex(v)}
        onConfirmGrade={handleConfirmGrade}
        onReRecognize={handleRecognizeFinal}
        onClose={() => setConfirmOpen(false)}
      />

      <FeedbackSheet
        open={gradeResult !== null}
        gradeResult={gradeResult}
        overridden={overridden}
        standardAnswer={current.answer}
        onOverrideCorrect={handleOverride}
        onNext={goNext}
      />
    </div>
  );
};
