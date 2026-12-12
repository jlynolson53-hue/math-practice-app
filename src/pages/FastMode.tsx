import React, { useEffect, useRef, useState } from 'react';
import { ChevronUp, Lightbulb, Sparkles } from 'lucide-react';
import type { AppSettings, AttemptRecord, GradeResult, Question } from '../types/question';
import { MathFormula, MathText } from '../components/MathText';
import { HandwritingCanvas, type HandwritingCanvasHandle } from '../components/HandwritingCanvas';
import { RecognitionSheet } from '../components/RecognitionConfirm';
import { HintSheet } from '../components/HintDrawer';
import { FeedbackSheet } from '../components/FeedbackSheet';
import { gradeMathAnswer, recognizeHandwriting } from '../services/aiService';
import { TABLET_QUERY, WIDE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';

interface FastModeProps {
  questions: Question[];
  settings: AppSettings;
  onAttemptComplete: (record: AttemptRecord) => void;
  onOverrideCorrect: (attemptId: string) => void;
  onElapsedChange: (sec: number) => void;
}

export const FastMode: React.FC<FastModeProps> = ({
  questions,
  settings,
  onAttemptComplete,
  onOverrideCorrect,
  onElapsedChange
}) => {
  const [index, setIndex] = useState(0);
  const [cardKey, setCardKey] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);

  // Real finger-following vertical swipe drag
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [shakeWrong, setShakeWrong] = useState(false);

  // Handwriting OCR + Grading
  const [recognizing, setRecognizing] = useState(false);
  const [recognizedLatex, setRecognizedLatex] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [ocrLatencyMs, setOcrLatencyMs] = useState<number | undefined>(undefined);
  const [grading, setGrading] = useState(false);
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const [overridden, setOverridden] = useState(false);
  const [lastAttemptId, setLastAttemptId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Async self-check mode
  const [selfCheckRevealed, setSelfCheckRevealed] = useState(false);
  const [bgAiStatus, setBgAiStatus] = useState<string | null>(null);

  const canvasRef = useRef<HandwritingCanvasHandle | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const touchStartYRef = useRef<number | null>(null);
  const isWide = useMediaQuery(WIDE_QUERY);
  const isTablet = useMediaQuery(TABLET_QUERY);

  const current = questions[index % Math.max(1, questions.length)];

  useEffect(() => {
    startTimeRef.current = Date.now();
    onElapsedChange(0);
    const timer = window.setInterval(() => {
      onElapsedChange(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [index, current?.id, onElapsedChange]);

  const resetQuestionState = () => {
    setSelectedOption(null);
    setHintsUsed(0);
    setHintOpen(false);
    setHasStrokes(false);
    setRecognizing(false);
    setRecognizedLatex(null);
    setConfirmOpen(false);
    setOcrLatencyMs(undefined);
    setGrading(false);
    setGradeResult(null);
    setOverridden(false);
    setLastAttemptId(null);
    setErrorMsg(null);
    setSelfCheckRevealed(false);
    setBgAiStatus(null);
    setShakeWrong(false);
    setDragY(0);
    setIsDragging(false);
    canvasRef.current?.clear();
  };

  const goNext = () => {
    resetQuestionState();
    setIndex((prev) => (prev + 1) % Math.max(1, questions.length));
    setCardKey((k) => k + 1);
  };

  const goPrev = () => {
    resetQuestionState();
    setIndex((prev) => (prev - 1 + questions.length) % Math.max(1, questions.length));
    setCardKey((k) => k + 1);
  };

  if (!current) {
    return (
      <div className="empty-state">
        <p>当前题库没有基础题（difficulty: basic）。</p>
      </div>
    );
  }

  const triggerWrongShake = () => {
    setShakeWrong(true);
    window.setTimeout(() => setShakeWrong(false), 380);
  };

  const handleSelectOption = (label: string) => {
    if (selectedOption !== null) return;
    setSelectedOption(label);
    const isCorrect = label.toUpperCase() === current.answer.trim().toUpperCase();
    if (!isCorrect) triggerWrongShake();
    const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setLastAttemptId(id);
    setGradeResult({
      isCorrect,
      method: 'rule',
      reason: isCorrect ? '选对啦，保持手感！' : '可点开「提示」查看关键思路。',
      latencyMs: 0
    });
    onAttemptComplete({
      id,
      questionId: current.id,
      mode: 'fast',
      userAnswer: label,
      isCorrect,
      overridden: false,
      hintsUsed,
      durationMs: Date.now() - startTimeRef.current,
      timestamp: Date.now()
    });
  };

  const handleRecognize = async () => {
    setErrorMsg(null);
    const dataUrl = canvasRef.current?.exportPngDataUrl();
    if (!dataUrl) {
      setErrorMsg('请先在纸面上写下答案');
      return;
    }

    if (settings.fastFillStrategy === 'self_check_async') {
      setSelfCheckRevealed(true);
      setBgAiStatus('AI 后台识别中...');
      recognizeHandwriting(dataUrl, settings, current.answer)
        .then((res) => setBgAiStatus(`后台识别：${res.latex}（${res.latencyMs}ms）`))
        .catch((err) =>
          setBgAiStatus(`后台识别未完成：${err instanceof Error ? err.message : '网络错误'}`)
        );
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

  const handleSelfJudge = (isCorrect: boolean) => {
    if (!isCorrect) triggerWrongShake();
    const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setLastAttemptId(id);
    setGradeResult({
      isCorrect,
      method: 'self',
      reason: isCorrect ? '自评正确，继续保持节奏！' : '自评有误，可看提示复盘。',
      latencyMs: 0
    });
    onAttemptComplete({
      id,
      questionId: current.id,
      mode: 'fast',
      userAnswer: '[自评]',
      isCorrect,
      overridden: false,
      hintsUsed,
      durationMs: Date.now() - startTimeRef.current,
      timestamp: Date.now()
    });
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
      if (!res.isCorrect) triggerWrongShake();
      const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setLastAttemptId(id);
      onAttemptComplete({
        id,
        questionId: current.id,
        mode: 'fast',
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

  // Finger-following vertical drag
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('.paper-wrap') || target.closest('input') || target.closest('button')) {
      touchStartYRef.current = null;
      return;
    }
    touchStartYRef.current = e.touches[0].clientY;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    // damped follow
    setDragY(Math.max(-140, Math.min(140, delta * 0.55)));
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    const finalDrag = dragY;
    touchStartYRef.current = null;
    setIsDragging(false);
    setDragY(0);
    if (finalDrag < -58) {
      goNext();
    } else if (finalDrag > 58) {
      goPrev();
    }
  };

  const progressPct = (((index % questions.length) + 1) / questions.length) * 100;

  return (
    <div className="fast-viewport">
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <article
        key={cardKey}
        className={`swipe-card anim-enter ${shakeWrong ? 'shake' : ''}`}
        style={{
          transform: dragY !== 0 ? `translateY(${dragY}px) scale(${1 - Math.abs(dragY) / 1400})` : undefined,
          transition: isDragging ? 'none' : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div className="card-pane question-pane">
        <div className="meta-row">
          <span className="badge module">{current.module}</span>
          <span className="badge">{current.knowledge_point}</span>
          <span className="badge counter">
            {(index % questions.length) + 1} / {questions.length}
          </span>
        </div>

        <div className="stem-content">
          <MathText text={current.stem_latex} />
        </div>

        {current.image && (
          <div style={{ textAlign: 'center' }}>
            <img
              src={current.image}
              alt="题目配图"
              style={{ maxWidth: '100%', borderRadius: 12 }}
            />
          </div>
        )}

        </div>

        <div className="card-pane answer-pane">
        {current.type === 'choice' && current.options ? (
          <div className="options-stack">
            {current.options.map((opt) => {
              const isPicked = selectedOption === opt.label;
              const isRight = opt.label === current.answer;
              let cls = '';
              if (selectedOption !== null) {
                if (isRight) cls = 'correct';
                else if (isPicked) cls = 'wrong';
                else cls = 'dimmed';
              }
              return (
                <button
                  key={opt.label}
                  type="button"
                  className={`choice-card ${cls}`}
                  onClick={() => handleSelectOption(opt.label)}
                  disabled={selectedOption !== null}
                >
                  <span className="choice-key">{opt.label}</span>
                  <span>
                    <MathText text={opt.latex} />
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="fill-answer">
            <div className="canvas-flex">
            <HandwritingCanvas
              ref={canvasRef}
              height={isWide ? '100%' : isTablet ? 300 : 210}
              placeholder="在此纸面手写填空答案"
              onStrokeChange={setHasStrokes}
              disabled={recognizing || grading}
            />
            </div>

            {errorMsg && <div className="toast-banner err">{errorMsg}</div>}

            {!selfCheckRevealed && !gradeResult && (
              <button
                type="button"
                className="btn-3d primary full"
                onClick={handleRecognize}
                disabled={recognizing || !hasStrokes}
              >
                <Sparkles size={17} />
                {recognizing
                  ? 'AI 识别手写中...'
                  : settings.fastFillStrategy === 'self_check_async'
                    ? '提交并亮出答案自评'
                    : '提交手写识别'}
              </button>
            )}

            {selfCheckRevealed && !gradeResult && (
              <div
                style={{
                  background: 'var(--bg)',
                  borderRadius: 16,
                  padding: 14,
                  border: '1.5px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}
              >
                <div className="std-answer-pill">
                  <span>标准答案：</span>
                  <MathFormula latex={current.answer} displayMode={false} />
                </div>
                {bgAiStatus && <span className="helper-note">{bgAiStatus}</span>}
                <div className="btn-row-2">
                  <button
                    type="button"
                    className="btn-3d danger"
                    onClick={() => handleSelfJudge(false)}
                  >
                    写错了
                  </button>
                  <button
                    type="button"
                    className="btn-3d success"
                    onClick={() => handleSelfJudge(true)}
                  >
                    我写对了
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        </div>

        <div className="swipe-cue">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ChevronUp size={15} />
            上滑切题 · {current.source}
          </span>
          <div className="cue-actions">
            <button
              type="button"
              className={`icon-pill-btn ${hintsUsed > 0 ? 'active' : ''}`}
              onClick={() => setHintOpen(true)}
            >
              <Lightbulb size={14} />
              提示 {hintsUsed}/3
            </button>
          </div>
        </div>
      </article>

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
        onReRecognize={handleRecognize}
        onClose={() => setConfirmOpen(false)}
      />

      <FeedbackSheet
        open={gradeResult !== null}
        gradeResult={gradeResult}
        overridden={overridden}
        standardAnswer={current.answer}
        isChoice={current.type === 'choice'}
        onOverrideCorrect={handleOverride}
        onNext={goNext}
      />
    </div>
  );
};
