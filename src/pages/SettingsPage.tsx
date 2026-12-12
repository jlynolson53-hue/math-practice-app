import React, { useRef, useState } from 'react';
import type { AIProvider, AppSettings, AttemptRecord, Question } from '../types/question';
import { HandwritingCanvas, type HandwritingCanvasHandle } from '../components/HandwritingCanvas';
import { MathFormula } from '../components/MathText';
import { recognizeHandwriting } from '../services/aiService';
import { getBuiltInQuestions, validateQuestionBankJson } from '../data/questionBank';
import { clearAttempts, saveCustomQuestionBank } from '../services/db';

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  questions: Question[];
  isCustomBank: boolean;
  onBankChanged: () => Promise<void>;
  attempts: AttemptRecord[];
  onAttemptsCleared: () => void;
}

const PROVIDER_PRESETS: Record<AIProvider, { baseUrl: string; model: string; tip: string }> = {
  mock: {
    baseUrl: '',
    model: 'mock',
    tip: '离线演示模式：不消耗额度，直接模拟返回识别结果，适合先测试 UI 交互。'
  },
  openai_compatible: {
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-max',
    tip: '兼容通义千问 VL、SiliconFlow、OpenRouter、OpenAI 等 OpenAI 协议接口。'
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-2.5-flash',
    tip: '直连 Google Gemini API，速度快，适合手写数学公式 OCR。'
  },
  claude: {
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-sonnet-4-20250514',
    tip: '直连 Anthropic Messages API（已开启浏览器直连头，自用密钥仅存本机）。'
  }
};

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  questions,
  isCustomBank,
  onBankChanged,
  attempts,
  onAttemptsCleared
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [bankNotice, setBankNotice] = useState<string | null>(null);

  // Handwriting Benchmark Lab state
  const labCanvasRef = useRef<HandwritingCanvasHandle | null>(null);
  const [labTesting, setLabTesting] = useState(false);
  const [labResult, setLabResult] = useState<{ latex: string; latencyMs: number } | null>(null);
  const [labError, setLabError] = useState<string | null>(null);

  const handleProviderChange = (provider: AIProvider) => {
    const preset = PROVIDER_PRESETS[provider];
    setDraft((prev) => ({
      ...prev,
      provider,
      baseUrl: preset.baseUrl || prev.baseUrl,
      model: preset.model
    }));
  };

  const handleSave = () => {
    onUpdateSettings(draft);
    setSavedNotice('设置已保存到本机 IndexedDB');
    window.setTimeout(() => setSavedNotice(null), 2200);
  };

  const handleRunLabTest = async () => {
    setLabError(null);
    const dataUrl = labCanvasRef.current?.exportPngDataUrl();
    if (!dataUrl) {
      setLabError('请先在下方测试板上写一个公式（如分数、根号、三角函数）');
      return;
    }
    setLabTesting(true);
    try {
      const res = await recognizeHandwriting(dataUrl, draft, '\\frac{\\sqrt{2}}{2}');
      setLabResult({ latex: res.latex, latencyMs: res.latencyMs });
    } catch (err) {
      setLabError(err instanceof Error ? err.message : '测试失败');
    } finally {
      setLabTesting(false);
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBankNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateQuestionBankJson(parsed);
      if (!check.ok || !check.questions) {
        setBankNotice(`导入失败：${check.error}`);
        return;
      }
      await saveCustomQuestionBank(check.questions);
      await onBankChanged();
      setBankNotice(`导入成功！共加载 ${check.questions.length} 道题目。`);
    } catch (err) {
      setBankNotice(`JSON 解析失败：${err instanceof Error ? err.message : '格式错误'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleExportTemplate = () => {
    const sample = getBuiltInQuestions();
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'math-question-bank-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetBank = async () => {
    await saveCustomQuestionBank(null);
    await onBankChanged();
    setBankNotice('已恢复为内置 8 道示例题。');
  };

  const handleClearStats = async () => {
    await clearAttempts();
    onAttemptsCleared();
  };

  const totalAttempts = attempts.length;
  const correctCount = attempts.filter((a) => a.isCorrect || a.overridden).length;
  const accuracy = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 0;

  return (
    <div className="settings-stack">
      <section className="settings-card">
        <h2>AI 视觉识别与判分配置</h2>
        <p className="helper-text">
          API Key 仅保存在你的设备本地（IndexedDB），不会写入代码或上传到第三方服务器。
        </p>

        <label className="field">
          <span>AI 服务提供方</span>
          <select
            value={draft.provider}
            onChange={(e) => handleProviderChange(e.target.value as AIProvider)}
          >
            <option value="mock">Mock 离线演示模式（无需 Key）</option>
            <option value="openai_compatible">OpenAI 兼容接口（通义千问 VL / OpenRouter 等）</option>
            <option value="gemini">Google Gemini</option>
            <option value="claude">Anthropic Claude</option>
          </select>
        </label>
        <p className="helper-text">{PROVIDER_PRESETS[draft.provider].tip}</p>

        {draft.provider === 'openai_compatible' && (
          <label className="field">
            <span>Base URL</span>
            <input
              type="text"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
            />
          </label>
        )}

        {draft.provider !== 'mock' && (
          <>
            <label className="field">
              <span>模型名称</span>
              <input
                type="text"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              />
            </label>

            <label className="field">
              <span>API Key</span>
              <input
                type="password"
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="仅存本机，不上传"
              />
            </label>
          </>
        )}

        <label className="field">
          <span>判分规则说明（传给 AI 判分）</span>
          <textarea
            rows={2}
            value={draft.gradingRules}
            onChange={(e) => setDraft({ ...draft, gradingRules: e.target.value })}
          />
        </label>

        <label className="field">
          <span>速刷填空题节奏策略</span>
          <select
            value={draft.fastFillStrategy}
            onChange={(e) =>
              setDraft({
                ...draft,
                fastFillStrategy: e.target.value as AppSettings['fastFillStrategy']
              })
            }
          >
            <option value="wait_ai">等待 AI 识别 → 确认 → 判分</option>
            <option value="self_check_async">先显示标准答案自评，AI 后台异步识别</option>
          </select>
        </label>

        <div className="toggle-row">
          <label className="toggle-item">
            <input
              type="checkbox"
              checked={draft.soundEnabled}
              onChange={(e) => setDraft({ ...draft, soundEnabled: e.target.checked })}
            />
            <span>开启音效反馈</span>
          </label>
          <label className="toggle-item">
            <input
              type="checkbox"
              checked={draft.vibrateEnabled}
              onChange={(e) => setDraft({ ...draft, vibrateEnabled: e.target.checked })}
            />
            <span>开启震动反馈</span>
          </label>
        </div>

        <button type="button" className="btn primary full-width" onClick={handleSave}>
          保存配置
        </button>
        {savedNotice && <div className="success-banner">{savedNotice}</div>}
      </section>

      <section className="settings-card">
        <h2>手写转 LaTeX 实测台</h2>
        <p className="helper-text">
          用于直接对比不同视觉模型的识别准确率和耗时（建议测试分数、根号、三角函数、上下标、角度）。
        </p>
        <HandwritingCanvas
          ref={labCanvasRef}
          height={180}
          placeholder="写一个测试公式，如 \frac{\sqrt{2}}{2} 或 \sin 30^\circ"
          disabled={labTesting}
        />
        <button
          type="button"
          className="btn primary full-width"
          onClick={handleRunLabTest}
          disabled={labTesting}
        >
          {labTesting ? '正在调用当前模型识别...' : '测试手写识别'}
        </button>
        {labError && <div className="error-banner">{labError}</div>}
        {labResult && (
          <div className="lab-result-box">
            <div className="confirm-header">
              <span>KaTeX 渲染结果</span>
              <span className="latency-badge">耗时 {labResult.latencyMs} ms</span>
            </div>
            <div className="katex-preview-box">
              <MathFormula latex={labResult.latex} displayMode />
            </div>
            <code className="raw-latex-code">{labResult.latex}</code>
          </div>
        )}
      </section>

      <section className="settings-card">
        <h2>本地题库管理（JSON）</h2>
        <p className="helper-text">
          当前题库：{isCustomBank ? '自定义导入题库' : '内置示例题库'} · 共 {questions.length} 题
          （基础 {questions.filter((q) => q.difficulty === 'basic').length} 题 / 中档{' '}
          {questions.filter((q) => q.difficulty === 'medium').length} 题）
        </p>
        <div className="confirm-actions">
          <label className="btn primary file-btn">
            导入 JSON 题库
            <input type="file" accept=".json,application/json" onChange={handleImportJsonFile} hidden />
          </label>
          <button type="button" className="btn secondary" onClick={handleExportTemplate}>
            下载模板 JSON
          </button>
        </div>
        {isCustomBank && (
          <button
            type="button"
            className="btn secondary full-width"
            style={{ marginTop: 8 }}
            onClick={handleResetBank}
          >
            恢复内置示例题库
          </button>
        )}
        {bankNotice && <div className="success-banner">{bankNotice}</div>}
      </section>

      <section className="settings-card">
        <h2>本机刷题记录</h2>
        <div className="stats-grid">
          <div className="stat-box">
            <span className="stat-num">{totalAttempts}</span>
            <span className="stat-label">累计作答</span>
          </div>
          <div className="stat-box">
            <span className="stat-num">{accuracy}%</span>
            <span className="stat-label">正确率</span>
          </div>
        </div>
        {totalAttempts > 0 && (
          <button
            type="button"
            className="btn secondary full-width"
            style={{ marginTop: 10 }}
            onClick={handleClearStats}
          >
            清空本机作答记录
          </button>
        )}
      </section>
    </div>
  );
};
