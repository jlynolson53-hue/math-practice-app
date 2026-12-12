import React, { useRef, useState } from 'react';
import { BarChart3, Cpu, Database, Download, FlaskConical, RotateCcw, Save, Upload } from 'lucide-react';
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
  maxCombo: number;
  onAttemptsCleared: () => void;
}

const PROVIDER_PRESETS: Record<AIProvider, { baseUrl: string; model: string; tip: string }> = {
  mock: {
    baseUrl: '',
    model: 'mock',
    tip: '离线演示模式：无需 Key，直接返回模拟 LaTeX，用于体验全部刷题交互。'
  },
  openai_compatible: {
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-max',
    tip: '兼容通义千问 VL、SiliconFlow、OpenRouter、OpenAI 等标准接口。'
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-2.5-flash',
    tip: 'Google Gemini API，识别速度快，适合数学手写公式。'
  },
  claude: {
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-sonnet-4-20250514',
    tip: 'Anthropic Messages API，密钥仅存本机。'
  }
};

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  questions,
  isCustomBank,
  onBankChanged,
  attempts,
  maxCombo,
  onAttemptsCleared
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [bankNotice, setBankNotice] = useState<{ ok: boolean; msg: string } | null>(null);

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
    setSavedNotice('配置已保存到本机');
    window.setTimeout(() => setSavedNotice(null), 2200);
  };

  const handleRunLabTest = async () => {
    setLabError(null);
    const dataUrl = labCanvasRef.current?.exportPngDataUrl();
    if (!dataUrl) {
      setLabError('请先在纸面上写一个测试公式');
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
        setBankNotice({ ok: false, msg: `导入失败：${check.error}` });
        return;
      }
      await saveCustomQuestionBank(check.questions);
      await onBankChanged();
      setBankNotice({ ok: true, msg: `导入成功，共加载 ${check.questions.length} 道题目。` });
    } catch (err) {
      setBankNotice({
        ok: false,
        msg: `JSON 解析失败：${err instanceof Error ? err.message : '格式错误'}`
      });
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
    setBankNotice({ ok: true, msg: '已恢复内置 8 道示例题。' });
  };

  const handleClearStats = async () => {
    await clearAttempts();
    onAttemptsCleared();
  };

  const totalAttempts = attempts.length;
  const correctCount = attempts.filter((a) => a.isCorrect || a.overridden).length;
  const accuracy = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 0;

  return (
    <div className="scroll-stage">
      <section className="settings-group">
        <h2>
          <BarChart3 size={18} color="#2563eb" />
          本机刷题统计
        </h2>
        <div className="stats-row">
          <div className="stat-tile">
            <span className="stat-val">{totalAttempts}</span>
            <span className="stat-lbl">累计作答</span>
          </div>
          <div className="stat-tile">
            <span className="stat-val">{accuracy}%</span>
            <span className="stat-lbl">正确率</span>
          </div>
          <div className="stat-tile">
            <span className="stat-val">{maxCombo}</span>
            <span className="stat-lbl">最高连对</span>
          </div>
        </div>
        {totalAttempts > 0 && (
          <button type="button" className="btn-3d neutral compact full" onClick={handleClearStats}>
            清空本机记录
          </button>
        )}
      </section>

      <section className="settings-group ai-group">
        <h2>
          <Cpu size={18} color="#2563eb" />
          AI 视觉识别与判分
        </h2>
        <p className="helper-note">API Key 仅保存在本机 IndexedDB，不写入代码。</p>

        <label className="form-field">
          <span>AI 服务提供方</span>
          <select
            value={draft.provider}
            onChange={(e) => handleProviderChange(e.target.value as AIProvider)}
          >
            <option value="mock">Mock 离线演示模式（无需 Key）</option>
            <option value="openai_compatible">OpenAI 兼容（通义千问 VL / OpenRouter 等）</option>
            <option value="gemini">Google Gemini</option>
            <option value="claude">Anthropic Claude</option>
          </select>
        </label>
        <p className="helper-note">{PROVIDER_PRESETS[draft.provider].tip}</p>

        {draft.provider === 'openai_compatible' && (
          <label className="form-field">
            <span>Base URL</span>
            <input
              type="text"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
            />
          </label>
        )}

        {draft.provider !== 'mock' && (
          <>
            <label className="form-field">
              <span>模型名称</span>
              <input
                type="text"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span>API Key</span>
              <input
                type="password"
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="仅存本机"
              />
            </label>
          </>
        )}

        <label className="form-field">
          <span>判分规则说明</span>
          <textarea
            rows={2}
            value={draft.gradingRules}
            onChange={(e) => setDraft({ ...draft, gradingRules: e.target.value })}
          />
        </label>

        <label className="form-field">
          <span>速刷填空题节奏</span>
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
            <option value="self_check_async">先亮答案自评，AI 后台异步识别</option>
          </select>
        </label>

        <div className="switch-row">
          <label className="switch-item">
            <input
              type="checkbox"
              checked={draft.soundEnabled}
              onChange={(e) => setDraft({ ...draft, soundEnabled: e.target.checked })}
            />
            <span>音效反馈</span>
          </label>
          <label className="switch-item">
            <input
              type="checkbox"
              checked={draft.vibrateEnabled}
              onChange={(e) => setDraft({ ...draft, vibrateEnabled: e.target.checked })}
            />
            <span>震动反馈</span>
          </label>
        </div>

        <button type="button" className="btn-3d primary full" onClick={handleSave}>
          <Save size={16} />
          保存配置
        </button>
        {savedNotice && <div className="toast-banner ok">{savedNotice}</div>}
      </section>

      <section className="settings-group">
        <h2>
          <FlaskConical size={18} color="#2563eb" />
          手写转 LaTeX 实测台
        </h2>
        <p className="helper-note">
          直接手写分数、根号、三角函数、上下标，实测当前模型的识别准确率与耗时。
        </p>
        <HandwritingCanvas
          ref={labCanvasRef}
          height={180}
          placeholder="写一个测试公式，如 \frac{\sqrt{2}}{2}"
          disabled={labTesting}
        />
        <button
          type="button"
          className="btn-3d primary full"
          onClick={handleRunLabTest}
          disabled={labTesting}
        >
          {labTesting ? '识别测试中...' : '测试手写识别'}
        </button>
        {labError && <div className="toast-banner err">{labError}</div>}
        {labResult && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="meta-row">
              <span className="badge">KaTeX 渲染</span>
              <span className="badge counter">耗时 {labResult.latencyMs} ms</span>
            </div>
            <div className="katex-preview-stage">
              <MathFormula latex={labResult.latex} displayMode />
            </div>
            <code className="raw-code">{labResult.latex}</code>
          </div>
        )}
      </section>

      <section className="settings-group">
        <h2>
          <Database size={18} color="#2563eb" />
          本地题库管理（JSON）
        </h2>
        <p className="helper-note">
          当前：{isCustomBank ? '自定义导入题库' : '内置示例题库'} · 共 {questions.length} 题（基础{' '}
          {questions.filter((q) => q.difficulty === 'basic').length} / 中档{' '}
          {questions.filter((q) => q.difficulty === 'medium').length}）
        </p>
        <div className="btn-row-2">
          <label className="btn-3d primary compact" style={{ cursor: 'pointer' }}>
            <Upload size={15} />
            导入 JSON
            <input type="file" accept=".json,application/json" onChange={handleImportJsonFile} hidden />
          </label>
          <button type="button" className="btn-3d neutral compact" onClick={handleExportTemplate}>
            <Download size={15} />
            下载模板
          </button>
        </div>
        {isCustomBank && (
          <button type="button" className="btn-3d neutral compact full" onClick={handleResetBank}>
            <RotateCcw size={15} />
            恢复内置示例题库
          </button>
        )}
        {bankNotice && (
          <div className={`toast-banner ${bankNotice.ok ? 'ok' : 'err'}`}>{bankNotice.msg}</div>
        )}
      </section>
    </div>
  );
};
