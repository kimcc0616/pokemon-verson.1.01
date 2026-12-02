import React, { useMemo, useState } from 'react';
import { TC } from '../data/pokemonData';
import type { Pokemon } from '../types/battle';

interface ReviveModalProps {
  playerTeam: Pokemon[];
  maxCount: number;
  onConfirm: (selectedIndices: number[]) => void;
}

const ReviveSprite: React.FC<{ mon: Pokemon }> = ({ mon }) => {
  const urls = useMemo(() => {
    return [
      `https://play.pokemonshowdown.com/sprites/gen5ani/${mon.sd}.gif`,
      `https://play.pokemonshowdown.com/sprites/gen5/${mon.sd}.png`,
      `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.id}.png`,
    ];
  }, [mon.id, mon.sd]);
  const [step, setStep] = useState(0);

  if (step >= urls.length) {
    return <span className="text-2xl">{mon.em}</span>;
  }

  const isStatic = !urls[step].endsWith('.gif');
  return (
    <img
      src={urls[step]}
      alt={mon.nm}
      referrerPolicy="no-referrer"
      onError={() => setStep((s) => s + 1)}
      className={`w-12 h-12 object-contain [image-rendering:pixelated] ${
        mon.hp <= 0 ? 'grayscale opacity-75' : ''
      } ${isStatic ? mon.dm : ''}`}
    />
  );
};

export const ReviveModal: React.FC<ReviveModalProps> = ({
  playerTeam,
  maxCount,
  onConfirm,
}) => {
  const [selected, setSelected] = useState<number[]>([]);

  const faintedIndices = playerTeam
    .map((m, idx) => (m.hp <= 0 ? idx : -1))
    .filter((idx) => idx !== -1);
  const requiredCount = Math.min(maxCount, faintedIndices.length);

  const toggleSelect = (idx: number) => {
    if (playerTeam[idx].hp > 0) return;
    setSelected((prev) => {
      if (prev.includes(idx)) {
        return prev.filter((i) => i !== idx);
      }
      if (prev.length >= requiredCount) {
        return [...prev.slice(1), idx];
      }
      return [...prev, idx];
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revive-modal-title"
    >
      <div className="w-full max-w-[720px] my-auto rounded-2xl border-2 border-purple-400/60 bg-[#121827] text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden">
        <div className="px-5 py-4 bg-[#0d121f] border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-black text-purple-300">
              메가뮤츠 Y 각성 공명 이벤트
            </div>
            <h2 id="revive-modal-title" className="text-lg sm:text-xl font-black text-white mt-0.5">
              파티 포켓몬 부활 선택 ({selected.length} / {requiredCount}마리)
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              쓰러진 내 포켓몬 중 최대 {requiredCount}마리를 선택해 체력 100%로 부활시킬 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onConfirm([])}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-300 cursor-pointer"
          >
            부활 없이 계속
          </button>
        </div>

        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
            {playerTeam.map((mon, idx) => {
              const isFainted = mon.hp <= 0;
              const isSelected = selected.includes(idx);
              return (
                <button
                  key={`${mon.id}-${idx}`}
                  type="button"
                  disabled={!isFainted}
                  onClick={() => toggleSelect(idx)}
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all ${
                    !isFainted
                      ? 'border-slate-800 bg-slate-900/50 opacity-50 cursor-not-allowed'
                      : isSelected
                        ? 'border-emerald-400 bg-emerald-950/50 shadow-[0_0_16px_rgba(52,211,153,0.4)] cursor-pointer'
                        : 'border-slate-700 bg-[#192136] hover:border-purple-400 cursor-pointer'
                  }`}
                >
                  <div className="w-14 h-14 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-center shrink-0">
                    <ReviveSprite mon={mon} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-white truncate">
                        {mon.nm}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                          !isFainted
                            ? 'bg-sky-900/80 text-sky-200'
                            : isSelected
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-rose-900/80 text-rose-200'
                        }`}
                      >
                        {!isFainted ? '전투 가능' : isSelected ? '✓ 부활 선택' : '기절 상태'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {mon.tp.map((t) => (
                        <span
                          key={t}
                          className="px-1.5 py-[1px] rounded text-[9px] font-extrabold text-white"
                          style={{ backgroundColor: TC[t] }}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <div className="text-[11px] text-slate-400 font-num mt-1">
                      HP {mon.hp} / {mon.maxHp}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={selected.length === 0}
            onClick={() => onConfirm(selected)}
            className="w-full py-3 rounded-xl border-2 border-emerald-400 bg-[linear-gradient(90deg,#059669,#0d9488)] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm sm:text-base font-black cursor-pointer transition-all"
          >
            ✨ 선택한 포켓몬 {selected.length}마리 부활시키기
          </button>
        </div>
      </div>
    </div>
  );
};
