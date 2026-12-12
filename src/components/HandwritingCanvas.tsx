import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState
} from 'react';

interface Point {
  x: number;
  y: number;
  pressure: number;
}

interface Stroke {
  points: Point[];
  mode: 'pen' | 'eraser';
  width: number;
}

export interface HandwritingCanvasHandle {
  clear: () => void;
  undo: () => void;
  isEmpty: () => boolean;
  exportPngDataUrl: () => string | null;
}

interface HandwritingCanvasProps {
  height?: number;
  placeholder?: string;
  onStrokeChange?: (hasStrokes: boolean) => void;
  disabled?: boolean;
}

export const HandwritingCanvas = forwardRef<HandwritingCanvasHandle, HandwritingCanvasProps>(
  ({ height = 220, placeholder = '在此手写作答（支持手指 / 触控笔）', onStrokeChange, disabled = false }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const strokesRef = useRef<Stroke[]>([]);
    const currentStrokeRef = useRef<Stroke | null>(null);
    const activePointerIdRef = useRef<number | null>(null);

    const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
    const [strokeCount, setStrokeCount] = useState(0);

    const redraw = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.width / dpr;
      const cssH = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      // Subtle guide grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      const step = 28;
      for (let y = step; y < cssH; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
        ctx.stroke();
      }

      const drawStroke = (stroke: Stroke) => {
        if (stroke.points.length === 0) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (stroke.mode === 'eraser') {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.lineWidth = 22;
        } else {
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = '#f8fafc';
          ctx.fillStyle = '#f8fafc';
          ctx.lineWidth = stroke.width;
        }

        const pts = stroke.points;
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length - 1; i++) {
            const midX = (pts[i].x + pts[i + 1].x) / 2;
            const midY = (pts[i].y + pts[i + 1].y) / 2;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last.x, last.y);
          ctx.stroke();
        }
        ctx.restore();
      };

      for (const s of strokesRef.current) {
        drawStroke(s);
      }
      if (currentStrokeRef.current) {
        drawStroke(currentStrokeRef.current);
      }
      ctx.restore();
    }, []);

    useEffect(() => {
      const resize = () => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;
        const dpr = window.devicePixelRatio || 1;
        const w = container.clientWidth;
        const h = height;
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        redraw();
      };

      resize();
      const observer = new ResizeObserver(resize);
      if (containerRef.current) observer.observe(containerRef.current);
      return () => observer.disconnect();
    }, [height, redraw]);

    const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
      const rect = e.currentTarget.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        pressure: e.pressure && e.pressure > 0 ? e.pressure : 0.5
      };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      if (activePointerIdRef.current !== null) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      activePointerIdRef.current = e.pointerId;

      const pt = getPoint(e);
      currentStrokeRef.current = {
        points: [pt],
        mode: tool,
        width: tool === 'pen' ? 3.0 + pt.pressure * 1.4 : 22
      };
      redraw();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointerIdRef.current !== e.pointerId || !currentStrokeRef.current) return;
      e.preventDefault();
      const pt = getPoint(e);
      const pts = currentStrokeRef.current.points;
      const prev = pts[pts.length - 1];
      if (Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.5) {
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
      const canvas = canvasRef.current;
      if (!canvas || strokesRef.current.length === 0) return null;

      // Render black ink on pure white background for optimal OCR accuracy
      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.width / dpr;
      const cssH = canvas.height / dpr;

      const out = document.createElement('canvas');
      out.width = Math.round(cssW * 2);
      out.height = Math.round(cssH * 2);
      const ctx = out.getContext('2d');
      if (!ctx) return null;

      ctx.scale(2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cssW, cssH);

      for (const stroke of strokesRef.current) {
        if (stroke.points.length === 0) continue;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = stroke.mode === 'eraser' ? '#ffffff' : '#000000';
        ctx.fillStyle = stroke.mode === 'eraser' ? '#ffffff' : '#000000';
        ctx.lineWidth = stroke.mode === 'eraser' ? 24 : stroke.width;

        const pts = stroke.points;
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length - 1; i++) {
            const midX = (pts[i].x + pts[i + 1].x) / 2;
            const midY = (pts[i].y + pts[i + 1].y) / 2;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last.x, last.y);
          ctx.stroke();
        }
        ctx.restore();
      }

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
      <div className="canvas-shell">
        <div className="canvas-toolbar">
          <div className="tool-group">
            <button
              type="button"
              className={`chip-btn ${tool === 'pen' ? 'active' : ''}`}
              onClick={() => setTool('pen')}
              disabled={disabled}
            >
              画笔
            </button>
            <button
              type="button"
              className={`chip-btn ${tool === 'eraser' ? 'active' : ''}`}
              onClick={() => setTool('eraser')}
              disabled={disabled}
            >
              橡皮
            </button>
          </div>
          <div className="tool-group">
            <button
              type="button"
              className="chip-btn"
              onClick={undo}
              disabled={disabled || strokeCount === 0}
            >
              撤销
            </button>
            <button
              type="button"
              className="chip-btn danger-ghost"
              onClick={clear}
              disabled={disabled || strokeCount === 0}
            >
              清空
            </button>
          </div>
        </div>

        <div className="canvas-stage" ref={containerRef} style={{ height }}>
          <canvas
            ref={canvasRef}
            className="handwriting-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
          />
          {strokeCount === 0 && (
            <div className="canvas-placeholder">{placeholder}</div>
          )}
        </div>
      </div>
    );
  }
);

HandwritingCanvas.displayName = 'HandwritingCanvas';
