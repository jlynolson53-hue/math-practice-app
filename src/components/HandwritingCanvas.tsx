import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState
} from 'react';
import { getStroke } from 'perfect-freehand';
import { Eraser, PenTool, Trash2, Undo2 } from 'lucide-react';

type RawPoint = [number, number, number]; // [x, y, pressure]

interface Stroke {
  points: RawPoint[];
  mode: 'pen' | 'eraser';
  isStylus: boolean;
}

export interface HandwritingCanvasHandle {
  clear: () => void;
  undo: () => void;
  isEmpty: () => boolean;
  exportPngDataUrl: () => string | null;
}

interface HandwritingCanvasProps {
  height?: number | '100%';
  placeholder?: string;
  onStrokeChange?: (hasStrokes: boolean) => void;
  disabled?: boolean;
}

function getPathFromOutline(outline: number[][]): Path2D {
  const path = new Path2D();
  if (!outline.length) return path;
  const d: (string | number)[] = ['M', outline[0][0], outline[0][1], 'Q'];
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % outline.length];
    d.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  d.push('Z');
  return new Path2D(d.join(' '));
}

function strokeOutline(stroke: Stroke): number[][] {
  if (stroke.mode === 'eraser') {
    return getStroke(stroke.points, {
      size: 26,
      thinning: 0,
      smoothing: 0.5,
      streamline: 0.5,
      simulatePressure: false
    });
  }
  return getStroke(stroke.points, {
    size: 4.8,
    thinning: stroke.isStylus ? 0.6 : 0.45,
    smoothing: 0.55,
    streamline: stroke.isStylus ? 0.35 : 0.55,
    // 触控笔用真实压感，手指用速度模拟压感
    simulatePressure: !stroke.isStylus,
    easing: (t) => t
  });
}

function renderStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  whiteBackground = false
) {
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    if (stroke.mode === 'eraser') {
      if (whiteBackground) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#ffffff';
      } else {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000000';
      }
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#0f172a';
    }
    ctx.fill(getPathFromOutline(strokeOutline(stroke)));
    ctx.restore();
  }
}

export const HandwritingCanvas = forwardRef<HandwritingCanvasHandle, HandwritingCanvasProps>(
  ({ height = 220, placeholder = '在此纸面手写作答', onStrokeChange, disabled = false }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const committedRef = useRef<HTMLCanvasElement | null>(null); // 离屏缓存已完成笔画
    const strokesRef = useRef<Stroke[]>([]);
    const currentStrokeRef = useRef<Stroke | null>(null);
    const activePointerIdRef = useRef<number | null>(null);
    const stylusSeenRef = useRef(false); // 检测到触控笔后启用防误触
    const rafRef = useRef<number | null>(null);
    const dprRef = useRef(1);
    const cssSizeRef = useRef<{ w: number; h: number }>({ w: 300, h: 220 });

    const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
    const [strokeCount, setStrokeCount] = useState(0);

    const redraw = useCallback(() => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (committedRef.current) ctx.drawImage(committedRef.current, 0, 0);
      if (currentStrokeRef.current) {
        const dpr = dprRef.current;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderStrokes(ctx, [currentStrokeRef.current]);
      }
    }, []);

    const scheduleRedraw = useCallback(() => {
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        redraw();
      });
    }, [redraw]);

    const rebuildCommitted = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      let off = committedRef.current;
      if (!off) {
        off = document.createElement('canvas');
        committedRef.current = off;
      }
      off.width = canvas.width;
      off.height = canvas.height;
      const ctx = off.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, off.width, off.height);
      const dpr = dprRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderStrokes(ctx, strokesRef.current);
    }, []);

    useEffect(() => {
      const resize = () => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, typeof height === 'number' ? height : container.clientHeight);
        if (
          w === cssSizeRef.current.w &&
          h === cssSizeRef.current.h &&
          dpr === dprRef.current &&
          committedRef.current
        ) {
          return;
        }
        dprRef.current = dpr;
        cssSizeRef.current = { w, h };
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        rebuildCommitted();
        redraw();
      };

      resize();
      const observer = new ResizeObserver(resize);
      if (containerRef.current) observer.observe(containerRef.current);
      return () => observer.disconnect();
    }, [height, rebuildCommitted, redraw]);

    useEffect(
      () => () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      },
      []
    );

    const toPoint = (ev: PointerEvent, rect: DOMRect): RawPoint => [
      ev.clientX - rect.left,
      ev.clientY - rect.top,
      ev.pointerType === 'pen' && ev.pressure > 0 ? ev.pressure : 0.5
    ];

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      const isStylus = e.pointerType === 'pen';
      if (isStylus) stylusSeenRef.current = true;

      // 防误触：用过触控笔后，忽略手掌 / 手指的触摸落笔
      if (e.pointerType === 'touch' && stylusSeenRef.current) return;

      if (activePointerIdRef.current !== null) {
        // 触控笔落下时，丢弃正在进行的非触控笔笔画（通常是手掌）
        if (isStylus && currentStrokeRef.current && !currentStrokeRef.current.isStylus) {
          currentStrokeRef.current = null;
          activePointerIdRef.current = null;
        } else {
          return;
        }
      }

      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;

      // 部分触控笔的笔尾 / 侧键橡皮（buttons 位 32）
      const stylusEraser = isStylus && (e.buttons & 32) === 32;
      const rect = e.currentTarget.getBoundingClientRect();
      currentStrokeRef.current = {
        points: [toPoint(e.nativeEvent, rect)],
        mode: stylusEraser ? 'eraser' : tool,
        isStylus
      };
      scheduleRedraw();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId || !currentStrokeRef.current) return;
      e.preventDefault();
      const native = e.nativeEvent;
      const coalesced =
        typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
      const events = coalesced.length > 0 ? coalesced : [native];
      const rect = e.currentTarget.getBoundingClientRect();
      const pts = currentStrokeRef.current.points;
      for (const ev of events) {
        const pt = toPoint(ev, rect);
        const prev = pts[pts.length - 1];
        if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 0.8) pts.push(pt);
      }
      scheduleRedraw();
    };

    const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;
      const stroke = currentStrokeRef.current;
      currentStrokeRef.current = null;
      if (!stroke) return;

      strokesRef.current.push(stroke);
      const offCtx = committedRef.current?.getContext('2d');
      if (offCtx) {
        const dpr = dprRef.current;
        offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderStrokes(offCtx, [stroke]);
      } else {
        rebuildCommitted();
      }
      setStrokeCount(strokesRef.current.length);
      onStrokeChange?.(true);
      redraw();
    };

    const clear = useCallback(() => {
      strokesRef.current = [];
      currentStrokeRef.current = null;
      setStrokeCount(0);
      onStrokeChange?.(false);
      rebuildCommitted();
      redraw();
    }, [onStrokeChange, rebuildCommitted, redraw]);

    const undo = useCallback(() => {
      if (strokesRef.current.length === 0) return;
      strokesRef.current.pop();
      setStrokeCount(strokesRef.current.length);
      onStrokeChange?.(strokesRef.current.length > 0);
      rebuildCommitted();
      redraw();
    }, [onStrokeChange, rebuildCommitted, redraw]);

    const exportPngDataUrl = useCallback((): string | null => {
      if (strokesRef.current.length === 0) return null;
      const { w, h } = cssSizeRef.current;
      const scale = 2;
      const out = document.createElement('canvas');
      out.width = Math.round(w * scale);
      out.height = Math.round(h * scale);
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.scale(scale, scale);
      renderStrokes(ctx, strokesRef.current, true);
      return out.toDataURL('image/png');
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        clear,
        undo,
        isEmpty: () => strokesRef.current.length === 0,
        exportPngDataUrl
      }),
      [clear, undo, exportPngDataUrl]
    );

    return (
      <div
        className="paper-wrap"
        ref={containerRef}
        style={typeof height === 'number' ? { height } : { height: '100%' }}
      >
        <div className="paper-floating-bar">
          <button
            type="button"
            className={`pen-tool-btn ${tool === 'pen' ? 'active' : ''}`}
            onClick={() => setTool('pen')}
            disabled={disabled}
            aria-label="画笔"
          >
            <PenTool size={16} />
          </button>
          <button
            type="button"
            className={`pen-tool-btn ${tool === 'eraser' ? 'active' : ''}`}
            onClick={() => setTool('eraser')}
            disabled={disabled}
            aria-label="橡皮"
          >
            <Eraser size={16} />
          </button>
          <button
            type="button"
            className="pen-tool-btn"
            onClick={undo}
            disabled={disabled || strokeCount === 0}
            aria-label="撤销"
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            className="pen-tool-btn danger"
            onClick={clear}
            disabled={disabled || strokeCount === 0}
            aria-label="清空"
          >
            <Trash2 size={16} />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          className="paper-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />

        {strokeCount === 0 && (
          <div className="paper-placeholder">
            <PenTool size={20} strokeWidth={1.8} />
            <span>{placeholder}</span>
          </div>
        )}
      </div>
    );
  }
);

HandwritingCanvas.displayName = 'HandwritingCanvas';
