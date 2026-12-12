import type { AppSettings, GradeResult, Question, RecognitionResult } from '../types/question';
import { tryLocalCompare } from '../utils/mathCompare';

const OCR_SYSTEM_PROMPT = `你是高中数学手写公式识别助手。
任务：将图片中手写的最终数学答案转换为干净的 LaTeX 字符串。
要求：
1. 只输出纯 LaTeX 内容，不要包含 $ 或 $$，不要 Markdown 代码块，不要解释文字。
2. 保持数学语义准确：分数用 \frac{a}{b}，根号用 \sqrt{x}，上下标用 ^{} 和 _{}，角度用 ^\circ，弧度用 \pi。
3. 若图片为空白或完全无法辨认，返回空字符串。`;

function stripCodeFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:latex|tex|json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/^\$+|\$+$/g, '')
    .trim();
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('无效的图片数据格式');
  }
  return { mimeType: match[1], base64: match[2] };
}

export async function recognizeHandwriting(
  imageDataUrl: string,
  settings: AppSettings,
  hintAnswerForMock?: string
): Promise<RecognitionResult> {
  const t0 = performance.now();

  if (settings.provider === 'mock') {
    await new Promise((r) => setTimeout(r, 350));
    return {
      latex: hintAnswerForMock || '\\frac{1}{2}',
      latencyMs: Math.round(performance.now() - t0),
      raw: '[mock]'
    };
  }

  if (!settings.apiKey.trim()) {
    throw new Error('请先在「设置」中填写 API Key，或切换到 Mock 模式体验流程。');
  }

  let raw = '';

  if (settings.provider === 'openai_compatible') {
    const base = settings.baseUrl.replace(/\/+$/, '');
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: settings.model.trim() || 'qwen-vl-max',
        temperature: 0,
        messages: [
          { role: 'system', content: OCR_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: '请识别图中手写的数学答案，只返回纯 LaTeX。' },
              { type: 'image_url', image_url: { url: imageDataUrl } }
            ]
          }
        ]
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`AI 识别请求失败 (${res.status}): ${errText.slice(0, 160)}`);
    }
    const data = await res.json();
    raw = data?.choices?.[0]?.message?.content ?? '';
  } else if (settings.provider === 'gemini') {
    const { mimeType, base64 } = parseDataUrl(imageDataUrl);
    const model = settings.model.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: `${OCR_SYSTEM_PROMPT}\n请识别图中手写的数学答案，只返回纯 LaTeX。` },
              { inline_data: { mime_type: mimeType, data: base64 } }
            ]
          }
        ],
        generationConfig: { temperature: 0 }
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini 识别失败 (${res.status}): ${errText.slice(0, 160)}`);
    }
    const data = await res.json();
    raw = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else if (settings.provider === 'claude') {
    const { mimeType, base64 } = parseDataUrl(imageDataUrl);
    const model = settings.model.trim() || 'claude-sonnet-4-20250514';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': settings.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model,
        max_tokens: 256,
        temperature: 0,
        system: OCR_SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: mimeType, data: base64 }
              },
              { type: 'text', text: '请识别图中手写的数学答案，只返回纯 LaTeX。' }
            ]
          }
        ]
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Claude 识别失败 (${res.status}): ${errText.slice(0, 160)}`);
    }
    const data = await res.json();
    raw = data?.content?.[0]?.text ?? '';
  }

  return {
    latex: stripCodeFences(raw),
    latencyMs: Math.round(performance.now() - t0),
    raw
  };
}

export async function gradeMathAnswer(params: {
  question: Question;
  userLatex: string;
  settings: AppSettings;
}): Promise<GradeResult> {
  const { question, userLatex, settings } = params;
  const t0 = performance.now();

  // 1. 先走本地规则 & 数值比对（零延迟、零成本）
  const local = tryLocalCompare(userLatex, question.answer, question.answer_alternatives);
  if (local) {
    return {
      ...local,
      latencyMs: Math.round(performance.now() - t0)
    };
  }

  // 2. 本地无法确定时（如含参数的代数表达式），走 AI 数学等价判定
  if (settings.provider === 'mock' || !settings.apiKey.trim()) {
    return {
      isCorrect: false,
      method: 'rule',
      reason: '本地未能确认等价（当前未配置 AI API Key，请核对后按需一键覆盖）',
      latencyMs: Math.round(performance.now() - t0)
    };
  }

  const prompt = `你是高考数学阅卷助手，只判断学生答案与标准答案是否数学等价。
题目：${question.stem_latex}
标准答案：${question.answer}
等价写法参考：${(question.answer_alternatives || []).join(' , ') || '无'}
学生答案：${userLatex}
判分规则：${settings.gradingRules}

请只返回 JSON（不要 Markdown 代码块）：
{"is_correct": true或false, "reason": "一句话简短理由"}`;

  let raw = '';

  if (settings.provider === 'openai_compatible') {
    const base = settings.baseUrl.replace(/\/+$/, '');
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: settings.model.trim() || 'qwen-vl-max',
        temperature: 0,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!res.ok) throw new Error(`AI 判分失败 (${res.status})`);
    const data = await res.json();
    raw = data?.choices?.[0]?.message?.content ?? '';
  } else if (settings.provider === 'gemini') {
    const model = settings.model.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0 }
      })
    });
    if (!res.ok) throw new Error(`Gemini 判分失败 (${res.status})`);
    const data = await res.json();
    raw = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else if (settings.provider === 'claude') {
    const model = settings.model.trim() || 'claude-sonnet-4-20250514';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': settings.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model,
        max_tokens: 200,
        temperature: 0,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!res.ok) throw new Error(`Claude 判分失败 (${res.status})`);
    const data = await res.json();
    raw = data?.content?.[0]?.text ?? '';
  }

  try {
    const cleaned = stripCodeFences(raw);
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);
    return {
      isCorrect: Boolean(parsed.is_correct),
      method: 'ai',
      reason: String(parsed.reason || 'AI 数学等价判定'),
      latencyMs: Math.round(performance.now() - t0)
    };
  } catch {
    return {
      isCorrect: false,
      method: 'ai',
      reason: `AI 返回解析异常：${raw.slice(0, 80)}`,
      latencyMs: Math.round(performance.now() - t0)
    };
  }
}
