import React, { useEffect, useMemo, useState } from 'react';
import { TC } from '../data/pokemonData';
import type { LegendaryGroup, Pokemon, StageId } from '../types/battle';

interface LegendaryDraftModalProps {
  group: LegendaryGroup;
  playerTeam: Pokemon[];
  defeatedTrainer: StageId;
  onConfirmSwap: (legendaryIndex: number, replaceSlotIndex: number) => void;
  onSkip: () => void;
}

const AnimatedMonSprite: React.FC<{
  mon: Pokemon;
  size?: number;
  bob?: boolean;
}> = ({ mon, size = 84, bob = true }) => {
  const urls = useMemo(() => {
    const gen5Ani = `https://play.pokemonshowdown.com/sprites/gen5ani/${mon.sd}.gif`;
    const gen5Static = `https://play.pokemonshowdown.com/sprites/gen5/${mon.sd}.png`;
    const pokeApi = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.id}.png`;
    return [gen5Ani, gen5Static, pokeApi];
  }, [mon.id, mon.sd]);

  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
  }, [mon.id, mon.sd]);

  if (step >= urls.length) {
    return (
      <div
        className={`flex items-center justify-center text-4xl ${mon.dm}`}
        style={{ width: size, height: size }}
      >
        {mon.em}
      </div>
    );
  }

  const isStaticPng = !urls[step].endsWith('.gif');

  return (
    <img
      src={urls[step]}
      alt={mon.nm}
      referrerPolicy="no-referrer"
      onError={() => setStep((s) => s + 1)}
      style={{ width: size, height: size }}
      className={`object-contain [image-rendering:pixelated] drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)] transition-transform duration-200 group-hover:scale-110 ${
        isStaticPng ? mon.dm : ''
      }`}
    />
  );
};

export const LegendaryDraftModal: React.FC<LegendaryDraftModalProps> = ({
  group,
  playerTeam,
  defeatedTrainer,
  onConfirmSwap,
  onSkip,
}) => {
  const [selectedLegIdx, setSelectedLegIdx] = useState<number | null>(null);

  const selectedLegendary =
    selectedLegIdx !== null ? group.mons[selectedLegIdx] : null;

  const rewardBanner =
    defeatedTrainer === 'GREEN'
      ? '그린 승리 보상 · 레드전 대비'
      : defeatedTrainer === 'RED'
        ? '레드 승리 보상 · 난천전 대비'
        : defeatedTrainer === 'CYNTHIA'
          ? '난천 승리 보상 · N전 대비'
          : 'N 승리 보상 · 비주기전 대비';

  const gridColsClass =
    group.mons.length === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : group.mons.length === 2
        ? 'grid-cols-1 sm:grid-cols-2 max-w-[560px] mx-auto'
        : 'grid-cols-1 sm:grid-cols-3';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legendary-draft-title"
    >
      <div className="w-full max-w-[920px] my-auto rounded-2xl border-2 border-amber-400/50 bg-[#121827] text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0d121f] border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-amber-300">{rewardBanner}</div>
            <h2
              id="legendary-draft-title"
              className="text-lg sm:text-xl font-black text-white mt-0.5"
            >
              {group.title}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {selectedLegendary
                ? `${selectedLegendary.nm}${selectedLegendary.formLabel ? ` (${selectedLegendary.formLabel})` : ''}와(과) 교체할 내 파티 포켓몬을 선택하세요.`
                : group.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            바꾸지 않고 계속하기
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5">
          {selectedLegIdx === null ? (
            <div className={`grid gap-3.5 ${gridColsClass}`}>
              {group.mons.map((mon, idx) => (
                <button
                  key={mon.id}
                  type="button"
                  onClick={() => setSelectedLegIdx(idx)}
                  className="group text-left rounded-xl border-2 border-slate-700 hover:border-amber-400 bg-[#192136] hover:bg-[#1f2942] p-3.5 cursor-pointer transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <div className="text-base font-black text-white group-hover:text-amber-300">
                          {mon.nm}
                        </div>
                        {mon.formLabel && (
                          <div className="text-[11px] font-bold text-sky-300">
                            {mon.formLabel}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap justify-end gap-1 shrink-0">
                        {mon.tp.map((t) => (
                          <span
                            key={t}
                            className="px-1.5 py-0.5 rounded text-[10px] font-extrabold text-white"
                            style={{ backgroundColor: TC[t] }}
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex justify-center items-center h-[106px] py-2 bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.14),rgba(15,23,42,0.8))] rounded-lg border border-slate-800 mb-3 overflow-hidden">
                      <AnimatedMonSprite mon={mon} size={88} bob={true} />
                    </div>

                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-300 font-num mb-2.5 bg-slate-900/55 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
                      <span>
                        HP <strong className="text-emerald-300">{mon.maxHp}</strong>
                      </span>
                      <span>
                        스피드 <strong className="text-sky-300">{mon.st.spe}</strong>
                      </span>
                      <span>
                        공격 <strong className="text-rose-300">{mon.st.atk}</strong>
                      </span>
                      <span>
                        방어 <strong className="text-amber-300">{mon.st.def}</strong>
                      </span>
                      <span>
                        특공 <strong className="text-fuchsia-300">{mon.st.spa}</strong>
                      </span>
                      <span>
                        특방 <strong className="text-teal-300">{mon.st.spd}</strong>
                      </span>
                    </div>

                    <div className="space-y-1">
                      {mon.mv.map((mv) => (
                        <div
                          key={mv.name}
                          className="flex items-center justify-between text-[11px] bg-slate-900/70 px-2 py-1 rounded"
                        >
                          <span className="font-bold text-slate-100 truncate">
                            {mv.name}
                          </span>
                          <span
                            className="px-1.5 py-[1px] rounded text-[9px] font-extrabold text-white shrink-0 ml-1"
                            style={{ backgroundColor: TC[mv.type] }}
                          >
                            {mv.type}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-700/70 text-center text-xs font-extrabold text-amber-300">
                    이 포켓몬 영입하기
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="p-1.5 rounded-lg bg-slate-900 border border-amber-400/50">
                    <AnimatedMonSprite mon={selectedLegendary!} size={54} bob={false} />
                  </div>
                  <div>
                    <div className="text-sm font-black text-amber-300">
                      영입 선택: {selectedLegendary!.nm}
                      {selectedLegendary!.formLabel ? ` (${selectedLegendary!.formLabel})` : ''}
                    </div>
                    <div className="text-xs text-slate-400">
                      아래 내 파티 중 교체해서 내보낼 1마리를 선택하세요.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLegIdx(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  다른 전설 고르기
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {playerTeam.map((pm, idx) => (
                  <button
                    key={`${pm.id}-${idx}`}
                    type="button"
                    onClick={() => onConfirmSwap(selectedLegIdx, idx)}
                    className="group flex items-center gap-3 p-2.5 rounded-xl border-2 border-slate-700 hover:border-emerald-400 bg-[#192136] hover:bg-[#1f2942] cursor-pointer text-left transition-all"
                  >
                    <div className="w-14 h-14 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-center shrink-0 overflow-hidden">
                      <AnimatedMonSprite mon={pm} size={50} bob={false} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-white truncate">
                        {pm.nm}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {pm.ot.map((t) => (
                          <span
                            key={t}
                            className="px-1.5 py-[1px] rounded text-[9px] font-extrabold text-white"
                            style={{ backgroundColor: TC[t] }}
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      <div className="text-[11px] text-emerald-300 font-bold mt-1">
                        이 포켓몬과 교체
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
