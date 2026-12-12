/**
 * 规则 + 数值快速比对：
 * 1. 先做 LaTeX 归一化字符串比对（覆盖标准答案和等价写法）
 * 2. 再尝试安全数值求值（支持分数、小数、\sqrt、\pi、常见三角函数）
 * 3. 仍无法判定时返回 null，交给 AI 语义等价判分
 */

export function normalizeLatex(raw: string): string {
  return raw
    .trim()
    .replace(/^\$+|\$+$/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\dfrac/g, '\\frac')
    .replace(/\\tfrac/g, '\\frac')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\,/g, '')
    .replace(/\\;/g, '')
    .replace(/\\!/g, '')
    .replace(/\s+/g, '')
    .replace(/^([a-zA-Z](?:_[0-9a-zA-Z]+)?)=(.+)$/, '$2')
    .toLowerCase();
}

function latexToExpr(latex: string): string | null {
  let s = normalizeLatex(latex);
  if (!s) return null;

  // Replace nested \sqrt{a} and \frac{a}{b} together from innermost outward
  for (let i = 0; i < 12; i++) {
    const next = s
      .replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)')
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))');
    if (next === s) break;
    s = next;
  }

  // Replace \sqrt followed by single digit
  s = s.replace(/\\sqrt([0-9])/g, 'sqrt($1)');

  // Constants and trig functions
  s = s
    .replace(/\\pi/g, 'pi')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\tan/g, 'tan')
    .replace(/\^\{([^{}]+)\}/g, '^($1)')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')');

  // Reject if unknown backslash commands or variables remain
  if (/\\/.test(s)) return null;
  const cleaned = s.replace(/sqrt|sin|cos|tan|pi/g, '');
  if (/[a-zA-Z]/.test(cleaned)) return null;

  // Insert implicit multiplication: 2pi -> 2*pi, 2(3) -> 2*(3), )( -> )*(, 2sqrt -> 2*sqrt
  s = s
    .replace(/(\d)(pi|sqrt|sin|cos|tan|\()/g, '$1*$2')
    .replace(/(\))(pi|sqrt|sin|cos|tan|\d|\()/g, '$1*$2')
    .replace(/(pi)(\d|sqrt|sin|cos|tan|\()/g, '$1*$2');

  return s;
}

// Tiny safe recursive-descent parser for arithmetic expressions
function safeEvalExpr(expr: string): number | null {
  let pos = 0;

  function peek(): string {
    return expr[pos] || '';
  }

  function parseExpression(): number {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = expr[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = expr[pos++];
      const rhs = parsePower();
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek() === '^') {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      pos++;
      const val = parseExpression();
      if (peek() !== ')') throw new Error('Expected )');
      pos++;
      return val;
    }

    if (expr.startsWith('pi', pos)) {
      pos += 2;
      return Math.PI;
    }

    for (const fn of ['sqrt', 'sin', 'cos', 'tan'] as const) {
      if (expr.startsWith(fn, pos)) {
        pos += fn.length;
        if (peek() !== '(') throw new Error('Expected (');
        pos++;
        const arg = parseExpression();
        if (peek() !== ')') throw new Error('Expected )');
        pos++;
        if (fn === 'sqrt') return Math.sqrt(arg);
        if (fn === 'sin') return Math.sin(arg);
        if (fn === 'cos') return Math.cos(arg);
        return Math.tan(arg);
      }
    }

    const numMatch = expr.slice(pos).match(/^\d+(?:\.\d+)?/);
    if (numMatch) {
      pos += numMatch[0].length;
      return parseFloat(numMatch[0]);
    }

    throw new Error(`Unexpected token at ${pos}`);
  }

  try {
    const result = parseExpression();
    if (pos !== expr.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

export function tryLocalCompare(
  userLatex: string,
  standardAnswer: string,
  alternatives: string[] = []
): { isCorrect: boolean; method: 'rule' | 'numeric'; reason: string } | null {
  const candidates = [standardAnswer, ...alternatives];
  const normUser = normalizeLatex(userLatex);
  if (!normUser) {
    return { isCorrect: false, method: 'rule', reason: '未检测到有效答案' };
  }

  for (const cand of candidates) {
    if (normUser === normalizeLatex(cand)) {
      return { isCorrect: true, method: 'rule', reason: '与标准答案完全一致' };
    }
  }

  const userExpr = latexToExpr(userLatex);
  const stdExpr = latexToExpr(standardAnswer);
  if (userExpr !== null && stdExpr !== null) {
    const uVal = safeEvalExpr(userExpr);
    const sVal = safeEvalExpr(stdExpr);
    if (uVal !== null && sVal !== null) {
      const tol = Math.max(1e-6, Math.abs(sVal) * 1e-6);
      if (Math.abs(uVal - sVal) <= tol) {
        return {
          isCorrect: true,
          method: 'numeric',
          reason: '数值等价（本地快速判定）'
        };
      }
      return {
        isCorrect: false,
        method: 'numeric',
        reason: `数值不相等（你的结果约 ${Number(uVal.toFixed(4))}，标准答案约 ${Number(sVal.toFixed(4))}）`
      };
    }
  }

  return null;
}
