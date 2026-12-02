import React, { useEffect, useState } from 'react';
import type { LegendaryGroup } from '../types/battle';

interface LegendaryEncounterOverlayProps {
  group: LegendaryGroup;
  isHighTier: boolean;
  onComplete: () => void;
}

export const LegendaryEncounterOverlay: React.FC<LegendaryEncounterOverlayProps> = ({
  group,
  isHighTier,
  onComplete,
}) => {
  const [phase, setPhase] = useState<'portal' | 'flash' | 'reveal'>('portal');

  useEffect(() => {
    setPhase('portal');
    const t1 = setTimeout(() => setPhase('flash'), 800);
    const t2 = setTimeout(() => setPhase('reveal'), 1150);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [group]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-slate-950/92 backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      {/* Rotating cosmic light rays */}
      <div
        className="leg-rays absolute w-[920px] h-[920px] opacity-45 pointer-events-none"
        style={{
          background: isHighTier
            ? 'conic-gradient(from 0deg, transparent 0deg 20deg, rgba(250,204,21,0.45) 25deg 40deg, transparent 45deg 75deg, rgba(168,85,247,0.45) 80deg 95deg, transparent 100deg 140deg, rgba(56,189,248,0.45) 145deg 160deg, transparent 165deg 220deg, rgba(250,204,21,0.4) 225deg 245deg, transparent 250deg 300deg, rgba(236,72,153,0.4) 305deg 325deg, transparent 330deg 360deg)'
            : 'conic-gradient(from 0deg, transparent 0deg 25deg, rgba(56,189,248,0.42) 30deg 50deg, transparent 55deg 110deg, rgba(250,204,21,0.4) 115deg 135deg, transparent 140deg 210deg, rgba(56,189,248,0.42) 215deg 235deg, transparent 240deg 305deg, rgba(129,140,248,0.4) 310deg 330deg, transparent 335deg 360deg)',
        }}
      />

      {/* Expanding shockwave rings */}
      <div
        className={`leg-burst absolute w-48 h-48 rounded-full border-4 ${
          isHighTier ? 'border-amber-300' : 'border-sky-300'
        } pointer-events-none`}
      />
      <div
        className={`leg-burst absolute w-48 h-48 rounded-full border-4 ${
          isHighTier ? 'border-fuchsia-400' : 'border-yellow-300'
        } pointer-events-none`}
        style={{ animationDelay: '0.45s' }}
      />

      {/* White flash burst */}
      <div
        className={`absolute inset-0 bg-white pointer-events-none transition-opacity duration-300 ${
          phase === 'flash' ? 'opacity-80' : 'opacity-0'
        }`}
      />

      {/* Center portal emblem & text */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-xl">
        <div
          className={`leg-pulse w-28 h-28 rounded-full flex items-center justify-center border-4 shadow-[0_0_55px_rgba(250,204,21,0.65)] mb-6 ${
            isHighTier
              ? 'border-amber-300 bg-[radial-gradient(circle,#fef08a,#a855f7_55%,#1e1b4b)]'
              : 'border-sky-300 bg-[radial-gradient(circle,#e0f2fe,#38bdf8_55%,#0f172a)]'
          }`}
        >
          <span className="text-5xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.7)]">
            {isHighTier ? '👑' : '✨'}
          </span>
        </div>

        <div className="text-xs sm:text-sm font-black tracking-[0.2em] text-amber-300 mb-2">
          {isHighTier ? 'ULTRA LEGENDARY ENCOUNTER' : 'LEGENDARY ENCOUNTER'}
        </div>

        <h2 className="text-2xl sm:text-3xl font-black text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] transition-all duration-300">
          {phase === 'portal'
            ? '하늘과 시공이 일렁이며 빛이 쏟아진다!'
            : '전설의 포켓몬이 눈앞에 나타났다!'}
        </h2>

        <p
          className={`mt-2.5 text-sm text-slate-200 font-semibold transition-opacity duration-300 ${
            phase === 'reveal' ? 'opacity-100' : 'opacity-75'
          }`}
        >
          {phase === 'reveal'
            ? '아래 버튼을 눌러 어떤 전설의 포켓몬이 나타났는지 확인하세요!'
            : '전설의 포켓몬이 모습을 드러내려 하고 있습니다...'}
        </p>

        <button
          type="button"
          onClick={onComplete}
          disabled={phase !== 'reveal'}
          className={`mt-7 px-7 py-3.5 rounded-xl border-2 text-base font-black tracking-wide transition-all duration-300 cursor-pointer ${
            phase === 'reveal'
              ? isHighTier
                ? 'opacity-100 translate-y-0 border-amber-300 bg-[linear-gradient(90deg,#d97706,#9333ea)] text-white shadow-[0_0_28px_rgba(250,204,21,0.65)] hover:scale-105 hover:brightness-110 active:scale-95'
                : 'opacity-100 translate-y-0 border-sky-300 bg-[linear-gradient(90deg,#0284c7,#4f46e5)] text-white shadow-[0_0_26px_rgba(56,189,248,0.6)] hover:scale-105 hover:brightness-110 active:scale-95'
              : 'opacity-0 translate-y-3 pointer-events-none border-transparent'
          }`}
        >
          ✨ 전설의 포켓몬 만나기
        </button>
      </div>
    </div>
  );
};
