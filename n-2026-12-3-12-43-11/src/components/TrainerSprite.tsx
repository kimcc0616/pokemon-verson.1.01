import React, { useEffect, useState } from 'react';
import { STAGES } from '../data/pokemonData';
import type { StageId } from '../types/battle';

interface TrainerSpriteProps {
  stage: StageId;
  className?: string;
}

export const TrainerSprite: React.FC<TrainerSpriteProps> = ({ stage, className = '' }) => {
  const meta = STAGES[stage];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [stage]);

  const showFallback = idx >= meta.trainerSprites.length;

  return (
    <div
      className={`pointer-events-none flex items-end justify-center ${className}`}
    >
      {!showFallback ? (
        <img
          src={meta.trainerSprites[idx]}
          alt={meta.trainerName}
          referrerPolicy="no-referrer"
          onError={() => setIdx((i) => i + 1)}
          className="w-full h-full object-contain [image-rendering:pixelated] drop-shadow-[0_4px_4px_rgba(15,23,42,0.55)]"
        />
      ) : stage === 'GREEN' ? (
        <svg className="w-[82px] h-[102px]" viewBox="0 0 16 22" shapeRendering="crispEdges" aria-label={meta.trainerName}>
          <rect x="4" y="1" width="8" height="4" fill="#92400e" />
          <rect x="3" y="2" width="10" height="2" fill="#78350f" />
          <rect x="4" y="5" width="8" height="4" fill="#fde68a" />
          <rect x="3" y="9" width="10" height="6" fill="#15803d" />
          <rect x="6" y="9" width="4" height="6" fill="#1e293b" />
          <rect x="4" y="15" width="8" height="5" fill="#1e293b" />
        </svg>
      ) : stage === 'RED' ? (
        <svg className="w-[82px] h-[102px]" viewBox="0 0 16 22" shapeRendering="crispEdges" aria-label={meta.trainerName}>
          <rect x="4" y="1" width="8" height="2" fill="#dc2626" />
          <rect x="3" y="3" width="10" height="2" fill="#dc2626" />
          <rect x="5" y="2" width="5" height="2" fill="#fff" />
          <rect x="4" y="5" width="8" height="4" fill="#fde68a" />
          <rect x="3" y="9" width="10" height="6" fill="#dc2626" />
          <rect x="7" y="9" width="2" height="6" fill="#fff" />
          <rect x="4" y="15" width="8" height="5" fill="#1e3a8a" />
        </svg>
      ) : stage === 'CYNTHIA' ? (
        <svg className="w-[82px] h-[102px]" viewBox="0 0 16 22" shapeRendering="crispEdges" aria-label={meta.trainerName}>
          <rect x="4" y="1" width="8" height="3" fill="#fef08a" />
          <rect x="3" y="3" width="2" height="10" fill="#fde047" />
          <rect x="11" y="3" width="2" height="10" fill="#fde047" />
          <rect x="5" y="4" width="6" height="4" fill="#fde68a" />
          <rect x="4" y="9" width="8" height="8" fill="#111827" />
          <rect x="5" y="17" width="6" height="4" fill="#0f172a" />
        </svg>
      ) : stage === 'N' ? (
        <svg className="w-[82px] h-[102px]" viewBox="0 0 16 22" shapeRendering="crispEdges" aria-label={meta.trainerName}>
          <rect x="4" y="1" width="8" height="2" fill="#111827" />
          <rect x="3" y="2" width="10" height="2" fill="#f8fafc" />
          <rect x="3" y="4" width="2" height="8" fill="#4ade80" />
          <rect x="11" y="4" width="2" height="8" fill="#4ade80" />
          <rect x="5" y="4" width="6" height="4" fill="#fde68a" />
          <rect x="4" y="8" width="8" height="7" fill="#f8fafc" />
          <rect x="5" y="9" width="6" height="5" fill="#1e293b" />
          <rect x="4" y="15" width="8" height="5" fill="#334155" />
        </svg>
      ) : (
        <svg className="w-[82px] h-[102px]" viewBox="0 0 16 22" shapeRendering="crispEdges" aria-label={meta.trainerName}>
          <rect x="4" y="1" width="8" height="3" fill="#27272a" />
          <rect x="4" y="4" width="8" height="4" fill="#fde68a" />
          <rect x="3" y="8" width="10" height="7" fill="#18181b" />
          <rect x="7" y="8" width="2" height="5" fill="#ef4444" />
          <rect x="4" y="15" width="8" height="5" fill="#09090b" />
        </svg>
      )}
    </div>
  );
};
