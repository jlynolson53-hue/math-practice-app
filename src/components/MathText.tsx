import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * 渲染混合中文与 LaTeX（支持 $...$ 行内公式与 $$...$$ 块级公式）
 */
export const MathText: React.FC<MathTextProps> = ({ text, className }) => {
  const parts = useMemo(() => {
    const regex = /(\$\$[\s\S]+?\$\$|\$[^\$\n]+?\$)/g;
    const tokens: { type: 'text' | 'inline' | 'display'; content: string }[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ type: 'text', content: text.slice(lastIndex, match.index) });
      }
      const raw = match[0];
      if (raw.startsWith('$$')) {
        tokens.push({ type: 'display', content: raw.slice(2, -2).trim() });
      } else {
        tokens.push({ type: 'inline', content: raw.slice(1, -1).trim() });
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      tokens.push({ type: 'text', content: text.slice(lastIndex) });
    }
    return tokens;
  }, [text]);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.type === 'text') {
          return <React.Fragment key={idx}>{part.content}</React.Fragment>;
        }
        const html = katex.renderToString(part.content, {
          displayMode: part.type === 'display',
          throwOnError: false,
          strict: false
        });
        return (
          <span
            key={idx}
            className={part.type === 'display' ? 'math-display' : 'math-inline'}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
};

interface MathFormulaProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

/**
 * 纯 LaTeX 公式渲染（用于手写识别结果预览、标准答案展示）
 */
export const MathFormula: React.FC<MathFormulaProps> = ({
  latex,
  displayMode = true,
  className
}) => {
  const html = useMemo(() => {
    const cleaned = latex.trim().replace(/^\$+|\$+$/g, '');
    if (!cleaned) return '';
    return katex.renderToString(cleaned, {
      displayMode,
      throwOnError: false,
      strict: false
    });
  }, [latex, displayMode]);

  if (!html) {
    return <span className="muted-text">（空）</span>;
  }

  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
