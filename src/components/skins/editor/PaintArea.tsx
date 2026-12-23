import { useEffect, useMemo, useRef, type PointerEvent } from "react";
import {
  SKIN_FACES,
  SKIN_SIZE,
  faceAt,
  fillArea,
  hexToRgba,
  paintLine,
  partFaces,
  partRegion,
  readPixel,
  rgbaToHex,
  type Point,
  type SkinFace,
  type SkinLayer,
  type SkinPart,
  type SkinPixels,
} from "../../../lib/skin-canvas";
import type { SkinVariant } from "../../../types/localSkin";
import type { PaintTool } from "./PaintTools";

const MAX_WIDTH = 480;
const MAX_HEIGHT = 240;
const CHECKERBOARD = "repeating-conic-gradient(#3a3a3a 0% 25%, #2b2b2b 0% 50%)";
const GRID_LINE = "rgba(255,255,255,0.08) 0 1px, transparent 1px";

interface PaintAreaProps {
  pixels: SkinPixels;
  part: SkinPart;
  layer: SkinLayer;
  variant: SkinVariant;
  tool: PaintTool;
  size: number;
  color: string;
  faceLabels: Record<SkinFace, string>;
  onChange: (pixels: SkinPixels) => void;
  onPick: (color: string) => void;
}

interface Stroke {
  pixels: SkinPixels;
  last: Point;
}

export function PaintArea({ pixels, part, layer, variant, tool, size, color, faceLabels, onChange, onPick }: PaintAreaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokeRef = useRef<Stroke | null>(null);
  const region = useMemo(() => partRegion(part, layer, variant), [part, layer, variant]);
  const faces = useMemo(() => partFaces(part, layer, variant), [part, layer, variant]);
  const cell = Math.floor(Math.min(MAX_WIDTH / region.width, MAX_HEIGHT / region.height));

  const draw = (source: SkinPixels) => {
    canvasRef.current
      ?.getContext("2d")
      ?.putImageData(
        new ImageData(source, SKIN_SIZE, SKIN_SIZE),
        -region.x,
        -region.y,
        region.x,
        region.y,
        region.width,
        region.height,
      );
  };

  useEffect(() => {
    strokeRef.current = null;
    draw(pixels);
  }, [pixels, region]);

  const pointAt = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: region.x + Math.floor(((event.clientX - bounds.left) / bounds.width) * region.width),
      y: region.y + Math.floor(((event.clientY - bounds.top) / bounds.height) * region.height),
    };
  };

  const strokeTo = (stroke: Stroke, point: Point) => {
    paintLine(stroke.pixels, faces, stroke.last, point, size, tool === "eraser" ? null : hexToRgba(color));
    stroke.last = point;
    draw(stroke.pixels);
  };

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = pointAt(event);
    if (event.button !== 0 || !faceAt(faces, point)) return;

    if (tool === "picker") {
      const picked = readPixel(pixels, point);
      if (picked[3] > 0) onPick(rgbaToHex(picked));
      return;
    }
    const changed = pixels.slice();
    if (tool === "fill") {
      if (fillArea(changed, faces, point, hexToRgba(color))) onChange(changed);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    strokeRef.current = { pixels: changed, last: point };
    strokeTo(strokeRef.current, point);
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (strokeRef.current) strokeTo(strokeRef.current, pointAt(event));
  };

  const finishStroke = () => {
    const stroke = strokeRef.current;
    if (!stroke) return;
    strokeRef.current = null;
    onChange(stroke.pixels);
  };

  const placeFace = (face: SkinFace) => ({
    left: (faces[face].x - region.x) * cell,
    top: (faces[face].y - region.y) * cell,
    width: faces[face].width * cell,
    height: faces[face].height * cell,
    backgroundSize: `${cell}px ${cell}px`,
  });

  return (
    <div className="flex items-center justify-center" style={{ height: MAX_HEIGHT }}>
      <div className="relative" style={{ width: region.width * cell, height: region.height * cell }}>
        {SKIN_FACES.map((face) => (
          <div
            key={face}
            className="absolute"
            style={{
              ...placeFace(face),
              backgroundImage: CHECKERBOARD,
            }}
          />
        ))}
        <canvas
          ref={canvasRef}
          width={region.width}
          height={region.height}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
          style={{ imageRendering: "pixelated" }}
        />
        {SKIN_FACES.map((face) => (
          <div
            key={face}
            className="absolute pointer-events-none overflow-hidden outline outline-1 outline-white/50"
            style={{
              ...placeFace(face),
              backgroundImage: `linear-gradient(to right, ${GRID_LINE}), linear-gradient(to bottom, ${GRID_LINE})`,
            }}
          >
            <span className="absolute left-1 top-0.5 rounded bg-black/50 px-1 font-minecraft text-[10px] leading-tight text-white/70">
              {faceLabels[face]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
