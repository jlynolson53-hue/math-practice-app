import builtInQuestions from './questions.json';
import type { Question } from '../types/question';
import { getCustomQuestionBank } from '../services/db';

export function getBuiltInQuestions(): Question[] {
  return builtInQuestions as Question[];
}

export async function loadActiveQuestions(): Promise<{
  questions: Question[];
  isCustom: boolean;
}> {
  const custom = await getCustomQuestionBank();
  if (custom && custom.length > 0) {
    return { questions: custom, isCustom: true };
  }
  return { questions: getBuiltInQuestions(), isCustom: false };
}

export function validateQuestionBankJson(raw: unknown): {
  ok: boolean;
  questions?: Question[];
  error?: string;
} {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ok: false, error: 'JSON 根节点必须是非空数组。' };
  }

  const seenIds = new Set<string>();
  const validTypes = new Set(['choice', 'fill', 'solution']);
  const validDiffs = new Set(['basic', 'medium']);

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') {
      return { ok: false, error: `第 ${i + 1} 题不是合法对象。` };
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      return { ok: false, error: `第 ${i + 1} 题缺少有效 id。` };
    }
    if (seenIds.has(item.id)) {
      return { ok: false, error: `存在重复的题目 id：${item.id}` };
    }
    seenIds.add(item.id);

    if (!validTypes.has(String(item.type))) {
      return { ok: false, error: `题目 ${item.id} 的 type 必须是 choice / fill / solution。` };
    }
    if (!validDiffs.has(String(item.difficulty))) {
      return { ok: false, error: `题目 ${item.id} 的 difficulty 必须是 basic / medium。` };
    }
    if (typeof item.stem_latex !== 'string' || !item.stem_latex.trim()) {
      return { ok: false, error: `题目 ${item.id} 缺少 stem_latex。` };
    }
    if (typeof item.answer !== 'string' || !item.answer.trim()) {
      return { ok: false, error: `题目 ${item.id} 缺少 answer。` };
    }
    if (!Array.isArray(item.hints) || item.hints.length !== 3) {
      return { ok: false, error: `题目 ${item.id} 的 hints 必须是包含 3 层提示的数组。` };
    }
    if (item.type === 'choice' && (!Array.isArray(item.options) || item.options.length < 2)) {
      return { ok: false, error: `选择题 ${item.id} 缺少 options 数组。` };
    }
  }

  return { ok: true, questions: raw as Question[] };
}
