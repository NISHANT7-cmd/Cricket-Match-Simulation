import React, { useRef, useState } from 'react';
import { FIELD_PRESETS, type FielderCoord, type FieldSetting } from '../shared/cricketTypes.ts';

interface CricketGroundProps {
  fieldSetting: FieldSetting;
  customFielders?: FielderCoord[];
  onChangeCustomFielders: (coords: FielderCoord[]) => void;
  bowlingColor?: string;
  interactive?: boolean;
}

export function CricketGround({
  fieldSetting,
  customFielders,
  onChangeCustomFielders,
  bowlingColor = '#10B981',
  interactive = true,
}: CricketGroundProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);

  const fielders: FielderCoord[] =
    fieldSetting === 'Custom' && customFielders && customFielders.length > 0
      ? customFielders
      : FIELD_PRESETS[fieldSetting === 'Custom' ? 'Balanced' : fieldSetting];

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || draggingId === null || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    // Clamp inside circular field boundary
    const dx = xPct - 50;
    const dy = yPct - 50;
    const dist = Math.hypot(dx, dy);
    const maxDist = 42;
    const finalX = dist > maxDist ? 50 + (dx / dist) * maxDist : xPct;
    const finalY = dist > maxDist ? 50 + (dy / dist) * maxDist : yPct;

    const updated = fielders.map((f) =>
      f.id === draggingId ? { ...f, x: Math.round(finalX * 10) / 10, y: Math.round(finalY * 10) / 10 } : f,
    );
    onChangeCustomFielders(updated);
  };

  return (
    <div className="relative w-full max-w-[360px] mx-auto select-none">
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        className="w-full h-auto touch-none"
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDraggingId(null)}
        onPointerLeave={() => setDraggingId(null)}
      >
        <defs>
          <radialGradient id="outfieldGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#15803D" />
            <stop offset="68%" stopColor="#166534" />
            <stop offset="100%" stopColor="#14532D" />
          </radialGradient>
        </defs>

        {/* Outer ground */}
        <circle cx="50" cy="50" r="48" fill="url(#outfieldGrad)" stroke="#E2E8F0" strokeOpacity="0.28" strokeWidth="0.6" />
        {/* Outfield concentric mowed bands */}
        <circle cx="50" cy="50" r="36" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
        <circle cx="50" cy="50" r="24" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="6" />

        {/* Boundary rope */}
        <circle cx="50" cy="50" r="44.5" fill="none" stroke="#F8FAFC" strokeWidth="0.7" strokeOpacity="0.8" />

        {/* 30-yard inner circle */}
        <circle
          cx="50"
          cy="50"
          r="23"
          fill="none"
          stroke="#F8FAFC"
          strokeWidth="0.45"
          strokeDasharray="1.8 1.5"
          strokeOpacity="0.75"
        />

        {/* Pitch strip */}
        <rect x="46.8" y="38.5" width="6.4" height="23" rx="0.6" fill="#D6C79C" stroke="#B49F6B" strokeWidth="0.3" />
        <line x1="46.8" y1="41.2" x2="53.2" y2="41.2" stroke="#FFFFFF" strokeWidth="0.3" />
        <line x1="46.8" y1="58.8" x2="53.2" y2="58.8" stroke="#FFFFFF" strokeWidth="0.3" />
        {/* Stumps */}
        <circle cx="50" cy="40" r="0.7" fill="#78350F" />
        <circle cx="50" cy="60" r="0.7" fill="#78350F" />

        {/* Bowler & Umpire reference */}
        <circle cx="50" cy="63.5" r="1.4" fill="#FDE047" stroke="#0F172A" strokeWidth="0.35" />
        <text x="50" y="67" textAnchor="middle" fill="#FEF9C3" fontSize="2.2" fontWeight="600">
          BWL
        </text>

        {/* Draggable fielders */}
        {fielders.map((f) => (
          <g
            key={f.id}
            transform={`translate(${f.x}, ${f.y})`}
            className={interactive ? 'cursor-grab active:cursor-grabbing' : ''}
            onPointerDown={(e) => {
              if (!interactive) return;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setDraggingId(f.id);
            }}
          >
            <circle
              r="2.4"
              fill={f.label === 'WK' ? '#F59E0B' : bowlingColor}
              stroke="#FFFFFF"
              strokeWidth="0.55"
            />
            <text
              y="5.1"
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="2.4"
              fontWeight="600"
              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
            >
              {f.label}
            </text>
          </g>
        ))}
      </svg>
      <div className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
        {interactive ? 'Drag any fielder marker to switch to a custom field layout.' : `Field Preset: ${fieldSetting}`}
      </div>
    </div>
  );
}
