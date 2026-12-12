import React, { useEffect, useRef, useState } from 'react';
import type { AppSettings, AttemptRecord, GradeResult, Question } from '../types/question';
import { MathFormula, MathText } from '../components/MathText';
import { HandwritingCanvas, type HandwritingCanvasHandle } from '../components/HandwritingCanvas';
import { RecognitionConfirm } from '../components/RecognitionConfirm';
import { HintDrawer } from '../components/HintDrawer';
import { gradeMathAnswer, recognizeHandwriting } from '../services/aiService';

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
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hasStrokes, setHasStrokes] = useState(false);

  // Handwriting OCR + Grading state
  const [recognizing, setRecognizing] = useState(false);
  const [recognizedLatex, setRecognizedLatex] = useState<string | null>(null);
  const [ocrLatencyMs, setOcrLatencyMs] = useState<number | undefined>(undefined);
  const [grading, setGrading] = useState(false);
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const [overridden, setOverridden] = useState(false);
  const [lastAttemptId, setLastAttemptId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fast-fill async self-check state
  const [selfCheckRevealed, setSelfCheckRevealed] = useState(false);
  const [bgAiStatus, setBgAiStatus] = useState<string | null>(null);

  const canvasRef = useRef<HandwritingCanvasHandle | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const touchStartYRef = useRef<number | null>(null);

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
    setHasStrokes(false);
    setRecognizing(false);
    setRecognizedLatex(null);
    setOcrLatencyMs(undefined);
    setGrading(false);
    setGradeResult(null);
    setOverridden(false);
    setLastAttemptId(null);
    setErrorMsg(null);
    setSelfCheckRevealed(false);
    setBgAiStatus(null);
    canvasRef.current?.clear();
  };

  const goNext = () => {
    resetQuestionState();
    setIndex((prev) => (prev + 1) % Math.max(1, questions.length));
  };

  const goPrev = () => {
    resetQuestionState();
    setIndex((prev) => (prev - 1 + questions.length) % Math.max(1, questions.length));
  };

  if (!current) {
    return (
      <div className="empty-state">
        <p>当前题库没有基础题（difficulty: basic）。</p>
      </div>
    );
  }

  const handleSelectOption = (label: string) => {
    if (selectedOption !== null) return;
    setSelectedOption(label);
    const isCorrect = label.toUpperCase() === current.answer.trim().toUpperCase();
    const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setLastAttemptId(id);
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
      setErrorMsg('请先在手写板上写下答案');
      return;
    }

    if (settings.fastFillStrategy === 'self_check_async') {
      // 方案 B：先亮答案自评，AI 后台识别校验，不卡刷题节奏
      setSelfCheckRevealed(true);
      setBgAiStatus('AI 正在后台识别手写...');
      recognizeHandwriting(dataUrl, settings, current.answer)
        .then((res) => {
          setBgAiStatus(`后台识别结果：${res.latex}（${res.latencyMs} ms）`);
        })
        .catch((err) => {
          setBgAiStatus(`后台识别未完成：${err instanceof Error ? err.message : '网络错误'}`);
        });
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

  const handleSelfJudge = (isCorrect: boolean) => {
    const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setLastAttemptId(id);
    setGradeResult({
      isCorrect,
      method: 'self',
      reason: isCorrect ? '自评正确' : '自评有误',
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
      setGradeResult(res);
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

  // Vertical swipe gesture on card header / non-canvas area
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('.canvas-stage') || target.closest('input')) {
      touchStartYRef.current = null;
      return;
    }
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const deltaY = touchStartYRef.current - e.changedTouches[0].clientY;
    touchStartYRef.current = null;
    if (deltaY > 70) {
      goNext();
    } else if (deltaY < -70) {
      goPrev();
    }
  };

  const isAnswered = selectedOption !== null || gradeResult !== null;

  return (
    <section
      className="feed-card"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="question-meta">
        <span className="tag module-tag">{current.module}</span>
        <span className="tag">{current.knowledge_point}</span>
        <span className="tag muted">
          {current.type === 'choice' ? '选择' : '填空'} · {(index % questions.length) + 1}/{questions.length}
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

      {current.type === 'choice' && current.options ? (
        <div className="options-grid">
          {current.options.map((opt) => {
            const isPicked = selectedOption === opt.label;
            const isRight = opt.label === current.answer;
            let stateClass = '';
            if (selectedOption !== null) {
              if (isRight) stateClass = 'correct';
              else if (isPicked) stateClass = 'wrong';
            }
            return (
              <button
                key={opt.label}
                type="button"
                className={`option-btn ${stateClass}`}
                onClick={() => handleSelectOption(opt.label)}
                disabled={selectedOption !== null}
              >
                <span className="opt-label">{opt.label}</span>
                <span className="opt-content">
                  <MathText text={opt.latex} />
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="handwriting-section">
          <HandwritingCanvas
            ref={canvasRef}
            height={190}
            placeholder="在此手写填空答案"
            onStrokeChange={setHasStrokes}
            disabled={recognizing || grading}
          />

          {errorMsg && <div className="error-banner">{errorMsg}</div>}

          {!selfCheckRevealed && recognizedLatex === null && (
            <button
              type="button"
              className="btn primary full-width"
              onClick={handleRecognize}
              disabled={recognizing || !hasStrokes}
            >
              {recognizing
                ? 'AI 识别手写中...'
                : settings.fastFillStrategy === 'self_check_async'
                  ? '提交并显示答案自评'
                  : '提交手写识别'}
            </button>
          )}

          {selfCheckRevealed && !gradeResult && (
            <div className="self-check-card">
              <div className="std-answer-row">
                <span>标准答案：</span>
                <MathFormula latex={current.answer} displayMode={false} />
              </div>
              {bgAiStatus && <div className="bg-ai-note">{bgAiStatus}</div>}
              <div className="confirm-actions">
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => handleSelfJudge(false)}
                >
                  写错了
                </button>
                <button
                  type="button"
                  className="btn success"
                  onClick={() => handleSelfJudge(true)}
                >
                  我写对了
                </button>
              </div>
            </div>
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
              onReRecognize={handleRecognize}
            />
          )}
        </div>
      )}

      <HintDrawer
        hints={current.hints}
        unlockedCount={hintsUsed}
        onUnlockNext={() => setHintsUsed((c) => Math.min(3, c + 1))}
      />

      <div className="feed-footer">
        <span className="swipe-tip">
          {isAnswered ? '上滑或点右侧进入下一题' : `${current.source} · 上滑切题`}
        </span>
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
