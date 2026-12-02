import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Dices, Sparkles, Swords } from 'lucide-react';
import {
  PROTAGONISTS,
  generateMultiDraft,
  getRouletteCandidates,
} from '../data/multiData';
import { TC } from '../data/pokemonData';
import type {
  DraftCategory,
  MultiDraftMon,
  MultiPhase,
  MultiPlayerSetup,
  Pokemon,
  ProtagonistMeta,
} from '../types/battle';
import { battleSound } from '../utils/sound';
import { MultiProtagonistSprite } from './MultiProtagonistSprite';

interface MultiSetupFlowProps {
  initialPhase?: MultiPhase;
  initialP1?: MultiPlayerSetup;
  initialP2?: MultiPlayerSetup;
  onStartBattle: (p1: MultiPlayerSetup, p2: MultiPlayerSetup) => void;
  onExitToSingle: () => void;
}

const MiniMonSprite: React.FC<{ mon: Pokemon; size?: number }> = ({
  mon,
  size = 48,
}) => {
  const urls = useMemo(
    () => [
      `https://play.pokemonshowdown.com/sprites/gen5ani/${mon.sd}.gif`,
      `https://play.pokemonshowdown.com/sprites/gen5/${mon.sd}.png`,
      `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.id}.png`,
    ],
    [mon.id, mon.sd]
  );

  const [step, setStep] = useState(0);
  useEffect(() => {
    setStep(0);
  }, [mon.id, mon.sd]);

  if (step >= urls.length) {
    return (
      <div
        className="flex items-center justify-center text-2xl shrink-0"
        style={{ width: size, height: size }}
      >
        {mon.em}
      </div>
    );
  }

  return (
    <img
      src={urls[step]}
      alt={mon.nm}
      referrerPolicy="no-referrer"
      onError={() => setStep((s) => s + 1)}
      style={{ width: size, height: size }}
      className={`object-contain [image-rendering:pixelated] drop-shadow-[0_3px_5px_rgba(0,0,0,0.6)] shrink-0 ${
        step > 0 ? mon.dm : ''
      }`}
    />
  );
};

const CATEGORY_META: Record<
  DraftCategory,
  { label: string; badgeCls: string; borderCls: string }
> = {
  NORMAL: {
    label: '일반 포켓몬',
    badgeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    borderCls: 'border-slate-700/90',
  },
  LEGENDARY: {
    label: '전설의 포켓몬',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/60',
    borderCls: 'border-amber-500/45',
  },
  MYTHICAL: {
    label: '환상의 포켓몬',
    badgeCls: 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/70',
    borderCls: 'border-fuchsia-500/55',
  },
};

const SLOT_CATEGORIES: DraftCategory[] = [
  'NORMAL',
  'NORMAL',
  'NORMAL',
  'LEGENDARY',
  'LEGENDARY',
  'MYTHICAL',
];

export const MultiSetupFlow: React.FC<MultiSetupFlowProps> = ({
  initialPhase = 'CHAR_P1',
  initialP1,
  initialP2,
  onStartBattle,
  onExitToSingle,
}) => {
  const [phase, setPhase] = useState<MultiPhase>(initialPhase);
  const [genFilter, setGenFilter] = useState<number | 'ALL'>('ALL');

  const [p1, setP1] = useState<MultiPlayerSetup>(
    () =>
      initialP1 ?? {
        slot: 1,
        character: null,
        name: '',
        nameConfirmed: false,
        draft: [],
        ready: false,
      }
  );
  const [p2, setP2] = useState<MultiPlayerSetup>(
    () =>
      initialP2 ?? {
        slot: 2,
        character: null,
        name: '',
        nameConfirmed: false,
        draft: [],
        ready: false,
      }
  );

  const [nameErr1, setNameErr1] = useState('');
  const [nameErr2, setNameErr2] = useState('');

  // Roulette animation state
  const [rouletteActive, setRouletteActive] = useState(false);
  const [lockedCount, setLockedCount] = useState(0); // 0..6
  const [spinTick, setSpinTick] = useState(0);

  const roulettePoolMap = useMemo(
    () => ({
      NORMAL: getRouletteCandidates('NORMAL'),
      LEGENDARY: getRouletteCandidates('LEGENDARY'),
      MYTHICAL: getRouletteCandidates('MYTHICAL'),
    }),
    []
  );

  const rouletteStartedRef = useRef(false);

  const startRoulette = () => {
    const nextDraft1 = generateMultiDraft();
    const nextDraft2 = generateMultiDraft();
    setP1((prev) => ({ ...prev, draft: nextDraft1, ready: false }));
    setP2((prev) => ({ ...prev, draft: nextDraft2, ready: false }));
    setLockedCount(0);
    setSpinTick(0);
    setRouletteActive(true);
    rouletteStartedRef.current = true;
  };

  // Auto-start roulette if initialized in NAME_AND_ROULETTE with both names confirmed (e.g. reroll)
  useEffect(() => {
    if (
      phase === 'NAME_AND_ROULETTE' &&
      p1.nameConfirmed &&
      p2.nameConfirmed &&
      p1.draft.length === 0 &&
      !rouletteStartedRef.current
    ) {
      startRoulette();
    }
  }, [phase, p1.nameConfirmed, p2.nameConfirmed, p1.draft.length]);

  // Spinning tick & staggered slot lock-in
  useEffect(() => {
    if (!rouletteActive) return;

    const spinTimer = window.setInterval(() => {
      setSpinTick((t) => t + 1);
    }, 65);

    const soundTickTimer = window.setInterval(() => {
      battleSound.click();
    }, 155);

    const lockTimers: number[] = [];
    for (let slot = 1; slot <= 6; slot++) {
      const t = window.setTimeout(() => {
        setLockedCount(slot);
        if (slot === 6) {
          battleSound.powerUp();
          setRouletteActive(false);
        } else {
          battleSound.uiMenu('CONFIRM');
        }
      }, slot * 520);
      lockTimers.push(t);
    }

    return () => {
      window.clearInterval(spinTimer);
      window.clearInterval(soundTickTimer);
      lockTimers.forEach((id) => window.clearTimeout(id));
    };
  }, [rouletteActive]);

  const filteredProtagonists = useMemo(() => {
    if (genFilter === 'ALL') return PROTAGONISTS;
    return PROTAGONISTS.filter((c) => c.gen === genFilter);
  }, [genFilter]);

  const handleSelectCharacter = (char: ProtagonistMeta) => {
    battleSound.uiMenu('CONFIRM');
    if (phase === 'CHAR_P1') {
      setP1((prev) => ({ ...prev, character: char }));
      setPhase('CHAR_P2');
    } else if (phase === 'CHAR_P2') {
      setP2((prev) => ({ ...prev, character: char }));
      setPhase('NAME_AND_ROULETTE');
    }
  };

  const handleConfirmName = (slot: 1 | 2) => {
    if (slot === 1) {
      const trimmed = p1.name.trim();
      if (!trimmed) {
        setNameErr1('이름을 입력해 주세요!');
        return;
      }
      setNameErr1('');
      battleSound.uiMenu('CONFIRM');
      const nextP1 = { ...p1, name: trimmed, nameConfirmed: true };
      setP1(nextP1);
      if (p2.nameConfirmed && !rouletteStartedRef.current) {
        startRoulette();
      }
    } else {
      const trimmed = p2.name.trim();
      if (!trimmed) {
        setNameErr2('이름을 입력해 주세요!');
        return;
      }
      setNameErr2('');
      battleSound.uiMenu('CONFIRM');
      const nextP2 = { ...p2, name: trimmed, nameConfirmed: true };
      setP2(nextP2);
      if (p1.nameConfirmed && !rouletteStartedRef.current) {
        startRoulette();
      }
    }
  };

  const handleToggleReady = (slot: 1 | 2) => {
    if (rouletteActive || lockedCount < 6) return;
    battleSound.uiMenu(slot === 1 ? 'FIGHT' : 'CONFIRM');
    if (slot === 1) {
      const nextReady = !p1.ready;
      const nextP1 = { ...p1, ready: nextReady };
      setP1(nextP1);
      if (nextReady && p2.ready) {
        window.setTimeout(() => onStartBattle(nextP1, p2), 260);
      }
    } else {
      const nextReady = !p2.ready;
      const nextP2 = { ...p2, ready: nextReady };
      setP2(nextP2);
      if (p1.ready && nextReady) {
        window.setTimeout(() => onStartBattle(p1, nextP2), 260);
      }
    }
  };

  const renderCharacterGrid = (activeSlot: 1 | 2) => {
    const isP1 = activeSlot === 1;
    const genTabs: Array<{ val: number | 'ALL'; label: string }> = [
      { val: 'ALL', label: '전체 (1~8세대)' },
      { val: 1, label: '1세대 (레드·리프)' },
      { val: 8, label: '8세대 (승재·우리)' },
      { val: 2, label: '2세대' },
      { val: 3, label: '3세대' },
      { val: 4, label: '4세대' },
      { val: 5, label: '5세대' },
      { val: 6, label: '6세대' },
      { val: 7, label: '7세대' },
    ];

    return (
      <div className="p-4 sm:p-5 space-y-4">
        {/* Step Banner */}
        <div
          className={`rounded-xl border-2 p-3.5 flex flex-wrap items-center justify-between gap-3 ${
            isP1
              ? 'border-sky-400/60 bg-[linear-gradient(90deg,rgba(14,116,144,0.22),rgba(15,23,42,0.85))]'
              : 'border-rose-400/60 bg-[linear-gradient(90deg,rgba(190,18,60,0.22),rgba(15,23,42,0.85))]'
          }`}
        >
          <div>
            <div
              className={`text-xs font-black tracking-wider ${
                isP1 ? 'text-sky-300' : 'text-rose-300'
              }`}
            >
              {isP1 ? 'STEP 1 / 3 · PLAYER 1' : 'STEP 2 / 3 · PLAYER 2'}
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white mt-0.5">
              {isP1
                ? '첫 번째 플레이어의 캐릭터를 선택하세요'
                : '두 번째 플레이어의 캐릭터를 선택하세요'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              1세대~8세대 포켓몬스터 본가 주인공 중 원하는 트레이너를 골라주세요.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isP1 && p1.character && (
              <div className="flex items-center gap-2 bg-slate-900/90 border border-sky-400/50 rounded-lg px-2.5 py-1.5">
                <MultiProtagonistSprite
                  character={p1.character}
                  className="w-8 h-8 shrink-0"
                />
                <div className="text-left">
                  <div className="text-[10px] font-bold text-sky-300">P1 선택 완료</div>
                  <div className="text-xs font-black text-white">
                    {p1.character.genLabel} {p1.character.name}
                  </div>
                </div>
              </div>
            )}
            {!isP1 && (
              <button
                type="button"
                onClick={() => {
                  battleSound.click();
                  setPhase('CHAR_P1');
                }}
                className="flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                P1 다시 고르기
              </button>
            )}
          </div>
        </div>

        {/* Generation Filter */}
        <div className="flex flex-wrap gap-1.5">
          {genTabs.map((tab) => (
            <button
              key={String(tab.val)}
              type="button"
              onClick={() => {
                battleSound.click();
                setGenFilter(tab.val);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors border ${
                genFilter === tab.val
                  ? isP1
                    ? 'bg-sky-600 border-sky-300 text-white'
                    : 'bg-rose-600 border-rose-300 text-white'
                  : 'bg-[#101522] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Protagonists Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-[470px] overflow-y-auto pr-1">
          {filteredProtagonists.map((char) => {
            const isHighlightedGen = char.gen === 1 || char.gen === 8;
            return (
              <button
                key={char.id}
                type="button"
                onClick={() => handleSelectCharacter(char)}
                className={`group rounded-xl border-2 p-3 text-left transition-all cursor-pointer flex flex-col justify-between bg-[#111726] hover:bg-[#19233a] ${
                  isP1
                    ? 'border-slate-700 hover:border-sky-400 hover:shadow-[0_0_18px_rgba(56,189,248,0.28)]'
                    : 'border-slate-700 hover:border-rose-400 hover:shadow-[0_0_18px_rgba(244,63,94,0.28)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                        isHighlightedGen
                          ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}
                    >
                      {char.genLabel}
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        char.gender === 'M' ? 'text-sky-300' : 'text-pink-300'
                      }`}
                    >
                      {char.gender === 'M' ? '남주인공' : '여주인공'}
                    </span>
                  </div>

                  <div className="h-[88px] flex items-center justify-center rounded-lg bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.08),rgba(9,13,22,0.85))] border border-slate-800/90 mb-2 overflow-hidden">
                    <MultiProtagonistSprite
                      character={char}
                      className="w-[78px] h-[78px] group-hover:scale-110 transition-transform"
                    />
                  </div>

                  <div className="text-sm font-black text-white group-hover:text-yellow-300">
                    {char.name}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                    {char.title}
                  </div>
                </div>

                <div
                  className={`mt-2 pt-1.5 border-t border-slate-800 text-[11px] font-extrabold text-center ${
                    isP1 ? 'text-sky-300' : 'text-rose-300'
                  }`}
                >
                  {isP1 ? 'P1으로 선택' : 'P2로 선택'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderPlayerSplitPane = (player: MultiPlayerSetup) => {
    const isP1 = player.slot === 1;
    const char = player.character!;
    const bothNamesDone = p1.nameConfirmed && p2.nameConfirmed;
    const showDraftSlots = bothNamesDone && player.draft.length === 6;
    const allLocked = showDraftSlots && !rouletteActive && lockedCount >= 6;
    const err = isP1 ? nameErr1 : nameErr2;

    return (
      <div
        className={`rounded-2xl border-2 bg-[#111726] p-3.5 sm:p-4 flex flex-col justify-between ${
          isP1 ? 'border-sky-500/70' : 'border-rose-500/70'
        }`}
      >
        <div>
          {/* Player Header & Character Card */}
          <div
            className={`flex items-center gap-3 p-2.5 rounded-xl border mb-3 ${
              isP1
                ? 'bg-sky-950/35 border-sky-500/40'
                : 'bg-rose-950/35 border-rose-500/40'
            }`}
          >
            <div className="w-16 h-16 rounded-lg bg-slate-900/90 border border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
              <MultiProtagonistSprite character={char} className="w-14 h-14" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black text-white ${
                    isP1 ? 'bg-sky-600' : 'bg-rose-600'
                  }`}
                >
                  PLAYER {player.slot}
                </span>
                <span className="text-[11px] font-bold text-slate-300">
                  {char.genLabel} {char.name}
                </span>
              </div>
              <div className="text-sm font-black text-white truncate mt-1">
                {player.nameConfirmed
                  ? player.name
                  : `${char.name} · 이름을 지어주세요`}
              </div>
              <div className="text-[11px] text-slate-400 truncate">{char.quote}</div>
            </div>
          </div>

          {/* Name Input Section */}
          {!bothNamesDone && (
            <div className="mb-3 rounded-xl border border-slate-700/80 bg-[#0b101b] p-3">
              <label
                htmlFor={`multi-name-p${player.slot}`}
                className="block text-xs font-extrabold text-slate-200 mb-1.5"
              >
                플레이어 {player.slot} 이름
              </label>
              {!player.nameConfirmed ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      id={`multi-name-p${player.slot}`}
                      type="text"
                      maxLength={12}
                      value={player.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (isP1) {
                          setNameErr1('');
                          setP1((prev) => ({ ...prev, name: val }));
                        } else {
                          setNameErr2('');
                          setP2((prev) => ({ ...prev, name: val }));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleConfirmName(player.slot);
                      }}
                      placeholder={`예: ${char.name}`}
                      className="flex-1 min-w-0 rounded-lg bg-slate-900 border-2 border-slate-700 focus:border-sky-400 outline-none px-3 py-2 text-sm font-bold text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleConfirmName(player.slot)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-black text-white cursor-pointer shrink-0 transition-colors ${
                        isP1
                          ? 'bg-sky-600 hover:bg-sky-500'
                          : 'bg-rose-600 hover:bg-rose-500'
                      }`}
                    >
                      이름 확정
                    </button>
                  </div>
                  {err && <div className="text-xs font-bold text-rose-400">{err}</div>}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 bg-emerald-950/40 border border-emerald-500/50 rounded-lg px-3 py-2">
                  <span className="text-xs font-black text-emerald-200 flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-400" />
                    이름 확정: {player.name} (상대방 입력 대기 중...)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      battleSound.click();
                      if (isP1) setP1((prev) => ({ ...prev, nameConfirmed: false }));
                      else setP2((prev) => ({ ...prev, nameConfirmed: false }));
                    }}
                    className="text-[11px] font-bold text-slate-300 hover:text-white underline cursor-pointer shrink-0"
                  >
                    수정
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Vertical 6-Slot Roulette List */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-400 px-1 mb-1">
              <span>세로 파티 슬롯 (일반3 · 전설2 · 환상1)</span>
              {showDraftSlots && (
                <span className="text-amber-300 flex items-center gap-1">
                  {rouletteActive ? (
                    <>
                      <Dices className="w-3.5 h-3.5 animate-spin" />
                      룰렛 추첨 중 ({lockedCount}/6)
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      6마리 배정 완료!
                    </>
                  )}
                </span>
              )}
            </div>

            {SLOT_CATEGORIES.map((category, idx) => {
              const catMeta = CATEGORY_META[category];
              const isLocked = showDraftSlots && idx < lockedCount;
              const isSpinning = showDraftSlots && rouletteActive && !isLocked;

              let displayMon: Pokemon | null = null;
              if (isLocked) {
                displayMon = player.draft[idx].mon;
              } else if (isSpinning) {
                const pool = roulettePoolMap[category];
                const offset = idx * 7 + (isP1 ? 0 : 13);
                displayMon = pool[(spinTick + offset) % pool.length];
              }

              return (
                <div
                  key={idx}
                  className={`rounded-xl border-2 px-2.5 py-2 transition-all flex items-center gap-2.5 min-h-[66px] ${
                    isLocked
                      ? `${catMeta.borderCls} bg-[#161f33] shadow-[0_0_12px_rgba(56,189,248,0.12)]`
                      : isSpinning
                        ? 'border-amber-400/75 bg-[#1b243b] animate-pulse'
                        : 'border-slate-800 bg-[#0b101b]/75 opacity-75'
                  }`}
                >
                  {/* Slot Index */}
                  <div className="w-6 h-6 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-[11px] font-num font-black text-slate-300 shrink-0">
                    {idx + 1}
                  </div>

                  {/* Mon Sprite */}
                  {displayMon ? (
                    <div
                      className={`w-12 h-12 rounded-lg bg-slate-900/90 border border-slate-700/80 flex items-center justify-center overflow-hidden shrink-0 ${
                        isSpinning ? 'scale-95 blur-[0.4px]' : ''
                      }`}
                    >
                      <MiniMonSprite mon={displayMon} size={46} />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-lg text-slate-600 shrink-0">
                      ?
                    </div>
                  )}

                  {/* Mon Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-1.5 py-[1px] rounded text-[9px] font-black border shrink-0 ${catMeta.badgeCls}`}
                      >
                        {catMeta.label}
                      </span>
                      {displayMon ? (
                        <span className="text-sm font-black text-white truncate">
                          {displayMon.nm}
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-slate-500">
                          이름 확정 시 룰렛 추첨
                        </span>
                      )}
                      {isLocked && (
                        <span className="ml-auto text-[10px] font-black text-emerald-300 shrink-0">
                          🔒 확정
                        </span>
                      )}
                    </div>

                    {displayMon && (
                      <div className="flex items-center flex-wrap gap-1 mt-1">
                        {displayMon.tp.map((t) => (
                          <span
                            key={t}
                            className="px-1.5 py-[1px] rounded text-[9px] font-extrabold text-white"
                            style={{ backgroundColor: TC[t] }}
                          >
                            {t}
                          </span>
                        ))}
                        {isLocked && (
                          <span className="text-[10px] font-num text-slate-300 ml-1">
                            HP {displayMon.maxHp} · 공 {displayMon.st.atk} · 특공{' '}
                            {displayMon.st.spa} · 스핏 {displayMon.st.spe}
                          </span>
                        )}
                      </div>
                    )}

                    {isLocked && displayMon && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {displayMon.mv.map((mv) => (
                          <span
                            key={mv.name}
                            className="px-1.5 py-[1px] rounded bg-slate-900/90 border border-slate-700/80 text-[9px] font-bold text-slate-200"
                          >
                            {mv.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ready Button */}
        <div className="mt-4 pt-3 border-t border-slate-800">
          <button
            type="button"
            disabled={!allLocked}
            onClick={() => handleToggleReady(player.slot)}
            className={`w-full py-3 rounded-xl border-2 text-sm font-black cursor-pointer transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed ${
              player.ready
                ? 'border-emerald-300 bg-emerald-600 text-white shadow-[0_0_20px_rgba(16,185,129,0.5)]'
                : isP1
                  ? 'border-sky-400 bg-sky-600 hover:bg-sky-500 text-white'
                  : 'border-rose-400 bg-rose-600 hover:bg-rose-500 text-white'
            }`}
          >
            {player.ready ? (
              <>
                <Check className="w-4 h-4" />
                준비 완료! (상대 준비 대기 중)
              </>
            ) : allLocked ? (
              <>
                <Swords className="w-4 h-4" />
                {player.name} 준비 버튼 누르기
              </>
            ) : rouletteActive ? (
              '룰렛 진행 중...'
            ) : (
              '이름 확정 후 포켓몬 배정 대기'
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full">
      {/* Top Sub-bar inside Multi Setup */}
      <div className="px-4 py-2.5 bg-[#0d121f] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-gradient-to-r from-sky-600 to-rose-600 text-white text-[11px] font-black">
            2P MULTI BATTLE
          </span>
          <span className="text-xs sm:text-sm font-extrabold text-slate-200">
            멀티 실전배틀 설정
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            battleSound.click();
            onExitToSingle();
          }}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200 cursor-pointer"
        >
          싱글 모드로 돌아가기
        </button>
      </div>

      {phase === 'CHAR_P1' && renderCharacterGrid(1)}
      {phase === 'CHAR_P2' && renderCharacterGrid(2)}
      {phase === 'NAME_AND_ROULETTE' && p1.character && p2.character && (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <div className="text-xs font-black text-amber-300">
                STEP 3 / 3 · 이름 입력 & 랜덤 포켓몬 룰렛
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                두 플레이어 모두 이름을 확정하면 일반 3 · 전설 2 · 환상 1마리가 세로 룰렛으로 배정됩니다.
              </div>
            </div>
            {!rouletteActive && lockedCount === 6 && (
              <button
                type="button"
                onClick={() => {
                  battleSound.click();
                  startRoulette();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-500 border border-amber-300/60 text-xs font-black text-white cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5" />
                포켓몬 다시 뽑기
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderPlayerSplitPane(p1)}
            {renderPlayerSplitPane(p2)}
          </div>
        </div>
      )}
    </div>
  );
};
