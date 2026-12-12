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

function getSvgPathFromStroke(stroke: number[][]): Path2D {
  const path = new Path2D();
  if (!stroke.length) return path;

  const d: (string | number)[] = [];
  const [firstX, firstY] = stroke[0];
  d.push('M', firstX, firstY, 'Q');

  for (let i = 0; i < stroke.length; i++) {
    const [x0, y0] = stroke[i];
    const [x1, y1] = stroke[(i + 1) % stroke.length];
    d.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  d.push('Z');
  return new Path2D(d.join(' '));
}

function renderStrokesToContext(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  backgroundFill?: string
) {
  if (backgroundFill) {
    ctx.fillStyle = backgroundFill;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    if (stroke.mode === 'eraser') {
      if (backgroundFill) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = backgroundFill;
      } else {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000000';
      }
      const outline = getStroke(stroke.points, {
        size: 26,
        thinning: 0,
        smoothing: 0.5,
        streamline: 0.5,
        simulatePressure: false
      });
      ctx.fill(getSvgPathFromStroke(outline));
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#0f172a';
      const outline = getStroke(stroke.points, {
        size: 4.8,
        thinning: 0.45,
        smoothing: 0.55,
        streamline: 0.55,
        simulatePressure: true,
        easing: (t) => t
      });
      ctx.fill(getSvgPathFromStroke(outline));
    }
    ctx.restore();
  }
}

export const HandwritingCanvas = forwardRef<HandwritingCanvasHandle, HandwritingCanvasProps>(
  (
    {
      height = 220,
      placeholder = '在此纸面手写作答',
      onStrokeChange,
      disabled = false
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const strokesRef = useRef<Stroke[]>([]);
    const currentStrokeRef = useRef<Stroke | null>(null);
    const activePointerIdRef = useRef<number | null>(null);
    const cssSizeRef = useRef<{ w: number; h: number }>({ w: 300, h: 220 });

    const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
    const [strokeCount, setStrokeCount] = useState(0);

    const redraw = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const { w, h } = cssSizeRef.current;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const all = currentStrokeRef.current
        ? [...strokesRef.current, currentStrokeRef.current]
        : strokesRef.current;
      renderStrokesToContext(ctx, all);
      ctx.restore();
    }, []);

    useEffect(() => {
      const resize = () => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(
          1,
          typeof height === 'number' ? height : container.clientHeight
        );
        cssSizeRef.current = { w, h };
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        redraw();
      };

      resize();
      const observer = new ResizeObserver(resize);
      if (containerRef.current) observer.observe(containerRef.current);
      return () => observer.disconnect();
    }, [height, redraw]);

    const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): RawPoint => {
      const rect = e.currentTarget.getBoundingClientRect();
      return [
        e.clientX - rect.left,
        e.clientY - rect.top,
        e.pressure && e.pressure > 0 ? e.pressure : 0.5
      ];
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      if (activePointerIdRef.current !== null) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;

      currentStrokeRef.current = {
        points: [getPoint(e)],
        mode: tool
      };
      redraw();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId || !currentStrokeRef.current) return;
      e.preventDefault();
      const pt = getPoint(e);
      const pts = currentStrokeRef.current.points;
      const prev = pts[pts.length - 1];
      if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 1.2) {
        pts.push(pt);
        redraw();
      }
    };

    const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;
      if (currentStrokeRef.current) {
        strokesRef.current.push(currentStrokeRef.current);
        currentStrokeRef.current = null;
        setStrokeCount(strokesRef.current.length);
        onStrokeChange?.(strokesRef.current.length > 0);
        redraw();
      }
    };

    const clear = useCallback(() => {
      strokesRef.current = [];
      currentStrokeRef.current = null;
      setStrokeCount(0);
      onStrokeChange?.(false);
      redraw();
    }, [onStrokeChange, redraw]);

    const undo = useCallback(() => {
      if (strokesRef.current.length === 0) return;
      strokesRef.current.pop();
      setStrokeCount(strokesRef.current.length);
      onStrokeChange?.(strokesRef.current.length > 0);
      redraw();
    }, [onStrokeChange, redraw]);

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
      renderStrokesToContext(ctx, strokesRef.current, '#ffffff');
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
