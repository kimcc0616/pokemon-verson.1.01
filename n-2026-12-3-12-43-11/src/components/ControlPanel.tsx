import React, { useEffect, useRef } from 'react';
import { TC, TERA_THEME } from '../data/pokemonData';
import type {
  BattleBag,
  MenuView,
  Pokemon,
  ProtagonistMeta,
  StageId,
} from '../types/battle';
import { MultiProtagonistSprite } from './MultiProtagonistSprite';

interface MultiVictoryControls {
  winnerSlot: 1 | 2;
  winnerName: string;
  onRerollDraft: () => void;
  onRematchSameTeam: () => void;
  onBackToSingle: () => void;
}

interface ControlPanelProps {
  dialogue: string;
  logs: string[];
  menuView: MenuView;
  busy: boolean;
  over: boolean;
  forcedSwitch: boolean;
  stage: StageId;
  playerMon: Pokemon;
  playerTeam: Pokemon[];
  playerIdx: number;
  bag: BattleBag;
  gimmickUsed: boolean;
  gimmickLabel: string;
  gimmickArmed: boolean;
  onSelectMenu: (view: MenuView) => void;
  onToggleGimmick: () => void;
  onUseMove: (idx: number) => void;
  onSwitchPokemon: (idx: number, forced: boolean) => void;
  onUseBag: (item: 'hp' | 'fh') => void;
  onTryRun: () => void;
  onRetryStage: (stage: StageId) => void;
  onRestartAll: () => void;
  onPlayNewGamePlus: () => void;
  hasSavedGame?: boolean;
  onLoadSavedGame?: () => void;
  multiVictory?: MultiVictoryControls;
  activeTurnBadge?: { slot: 1 | 2; name: string; character?: ProtagonistMeta };
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  dialogue,
  logs,
  menuView,
  busy,
  over,
  forcedSwitch,
  stage,
  playerMon,
  playerTeam,
  playerIdx,
  bag,
  gimmickUsed,
  gimmickLabel,
  gimmickArmed,
  onSelectMenu,
  onToggleGimmick,
  onUseMove,
  onSwitchPokemon,
  onUseBag,
  onTryRun,
  onRetryStage,
  onRestartAll,
  onPlayNewGamePlus,
  hasSavedGame,
  onLoadSavedGame,
  multiVictory,
  activeTurnBadge,
}) => {
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  const renderGimmickButton = () => {
    if (playerMon.heroForm) {
      if (playerMon.heroTransformed) {
        return (
          <div className="w-full mb-2 px-3 py-2 rounded-[9px] border-2 border-amber-400/70 bg-[linear-gradient(90deg,#3b0764,#1e3a8a)] text-amber-200 text-xs font-black flex justify-between items-center">
            <span className="truncate">
              {playerMon.heroForm === 'ZACIAN'
                ? '⚔️ 검왕 자시안 각성 완료!'
                : '🛡️ 방패왕 자마젠타 각성 완료!'}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/35 border border-amber-300/40 shrink-0 ml-2">
              각성 상태
            </span>
          </div>
        );
      }
      return (
        <div className="w-full mb-2 px-3 py-2 rounded-[9px] border-2 border-sky-400/60 bg-[linear-gradient(90deg,#0f172a,#1e3a8a)] text-sky-100 text-xs font-black flex justify-between items-center">
          <span className="truncate">
            {playerMon.heroForm === 'ZACIAN'
              ? '⚔️ 특성 불요의검 (1킬 달성 시 검왕 변신)'
              : '🛡️ 특성 불굴의방패 (1킬 달성 시 방패왕 변신)'}
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/35 border border-sky-300/40 shrink-0 ml-2">
            자동 발동
          </span>
        </div>
      );
    }

    if (playerMon.swarmChange) {
      if (playerMon.zygarde100) {
        return (
          <div className="w-full mb-2 px-3 py-2 rounded-[9px] border-2 border-emerald-400/80 bg-[linear-gradient(90deg,#022c22,#065f46)] text-emerald-200 text-xs font-black flex justify-between items-center">
            <span className="truncate">🧬 퍼펙트 지가르데(100%폼) 각성 완료!</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/35 border border-emerald-300/40 shrink-0 ml-2">
              각성 상태
            </span>
          </div>
        );
      }
      return (
        <div className="w-full mb-2 px-3 py-2 rounded-[9px] border-2 border-emerald-400/60 bg-[linear-gradient(90deg,#06221c,#064e3b)] text-emerald-100 text-xs font-black flex justify-between items-center">
          <span className="truncate">🧬 특성 스웜체인지 (HP 50% 이하 시 100%폼 변신)</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/35 border border-emerald-300/40 shrink-0 ml-2">
            자동 발동
          </span>
        </div>
      );
    }

    if (playerMon.battleBond) {
      if (playerMon.ash) {
        return (
          <div className="w-full mb-2 px-3 py-2 rounded-[9px] border-2 border-cyan-400/80 bg-[linear-gradient(90deg,#082f49,#7f1d1d)] text-cyan-100 text-xs font-black flex justify-between items-center">
            <span className="truncate">🐸 지우개굴닌자 유대변화 각성 완료!</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/35 border border-cyan-300/40 shrink-0 ml-2">
              각성 상태
            </span>
          </div>
        );
      }
      return (
        <div className="w-full mb-2 px-3 py-2 rounded-[9px] border-2 border-sky-400/60 bg-[linear-gradient(90deg,#0c1e3a,#1e3a8a)] text-sky-100 text-xs font-black flex justify-between items-center">
          <span className="truncate">💧 특성 유대변화 (1킬 달성 시 지우개굴닌자 변신)</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/35 border border-sky-300/40 shrink-0 ml-2">
            자동 발동
          </span>
        </div>
      );
    }

    if (gimmickUsed) {
      return (
        <button
          type="button"
          disabled
          className="w-full mb-2 px-3 py-2 rounded-[9px] border-2 border-slate-600 bg-slate-800 text-slate-400 text-xs font-black cursor-not-allowed flex justify-between items-center"
        >
          <span className="truncate">🔒 기믹 사용 완료 ({gimmickLabel})</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/35 border border-white/20 shrink-0 ml-2">
            사용 불가
          </span>
        </button>
      );
    }

    const hasReshiram = playerTeam.some((m) => m.id === 643);
    const hasZekrom = playerTeam.some((m) => m.id === 644);
    const isKyuremCanFuse =
      playerMon.id === 646 && !playerMon.kyuremForm && (hasReshiram || hasZekrom);

    if (!playerMon.gk && !isKyuremCanFuse) return null;

    let styleClass =
      'border-sky-400 bg-[linear-gradient(90deg,#0f294a,#173a6b)] text-sky-100';
    let label = '';
    let actionWord = '누르면 변신';

    let buttonStyle: React.CSSProperties | undefined;

    if (isKyuremCanFuse) {
      styleClass =
        'border-cyan-300 bg-[linear-gradient(90deg,#1e1b4b,#0e7490,#7c2d12)] text-white shadow-[0_0_12px_rgba(34,211,238,0.35)]';
      label = '🧬 합체 (유전자쐐기 · 화이트/블랙 큐레무)';
      actionWord = '대상 선택';
    } else if (playerMon.gk === 'TERA') {
      const teraType = playerMon.tt || playerMon.tp[0] || '노말';
      const theme = TERA_THEME[teraType];
      styleClass = 'text-white';
      buttonStyle = {
        borderColor: gimmickArmed ? '#ffffff' : theme.primary,
        background: `linear-gradient(90deg, ${theme.darkBg}, ${theme.secondary})`,
        boxShadow: gimmickArmed ? `0 0 16px ${theme.primary}` : undefined,
      };
      label = `💎 테라스탈 (${teraType} 타입)`;
    } else if (playerMon.gk === 'BOND') {
      label = '✨ 유대변화 (지우개굴닌자)';
    } else if (playerMon.gk === 'MY') {
      styleClass =
        'border-orange-500 bg-[linear-gradient(90deg,#431407,#7c2d12)] text-orange-100';
      label = '🔥 메가진화 (메가리자몽Y)';
      actionWord = '누르면 진화';
    } else if (playerMon.gk === 'MD') {
      styleClass =
        'border-indigo-400 bg-[linear-gradient(90deg,#1e1b4b,#312e81)] text-indigo-100';
      label = '🐉 메가진화 (메가망나뇽)';
      actionWord = '누르면 진화';
    } else if (playerMon.gk === 'MS') {
      styleClass =
        'border-green-400 bg-[linear-gradient(90deg,#052e16,#14532d)] text-green-100';
      label = '🌿 메가진화 (메가나무킹)';
      actionWord = '누르면 진화';
    } else if (playerMon.gk === 'PKYOGRE') {
      styleClass =
        'border-cyan-400 bg-[linear-gradient(90deg,#082f49,#0369a1)] text-cyan-100';
      label = '🌊 원시회귀 (원시가이오가)';
      actionWord = '누르면 회귀';
    } else if (playerMon.gk === 'PGROUDON') {
      styleClass =
        'border-red-500 bg-[linear-gradient(90deg,#450a0a,#b91c1c)] text-red-100';
      label = '🌋 원시회귀 (원시그란돈)';
      actionWord = '누르면 회귀';
    } else if (playerMon.gk === 'MRAY') {
      styleClass =
        'border-lime-400 bg-[linear-gradient(90deg,#052e16,#15803d)] text-lime-100';
      label = '🐉 메가진화 (메가레쿠쟈)';
      actionWord = '누르면 진화';
    } else if (playerMon.gk === 'MLATIAS') {
      styleClass =
        'border-pink-400 bg-[linear-gradient(90deg,#500724,#9d174d)] text-pink-100';
      label = '💖 메가진화 (메가라티아스)';
      actionWord = '누르면 진화';
    } else if (playerMon.gk === 'MLATIOS') {
      styleClass =
        'border-blue-400 bg-[linear-gradient(90deg,#172554,#1d4ed8)] text-blue-100';
      label = '💙 메가진화 (메가라티오스)';
      actionWord = '누르면 진화';
    }

    return (
      <button
        type="button"
        onClick={onToggleGimmick}
        style={buttonStyle}
        className={`w-full mb-2 px-3 py-2 rounded-[9px] border-2 text-[13px] font-black cursor-pointer flex justify-between items-center transition-all ${styleClass} ${
          gimmickArmed
            ? '!border-white !text-white shadow-[0_0_14px_rgba(56,189,248,0.85)]'
            : 'hover:brightness-110'
        }`}
      >
        <span className="truncate">{label}</span>
        <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/35 border border-white/30 shrink-0 ml-2">
          {gimmickArmed ? 'ON · 기술 선택' : actionWord}
        </span>
      </button>
    );
  };

  const renderMenuContent = () => {
    if (over) {
      if (multiVictory) {
        return (
          <div className="flex flex-col gap-2 flex-1">
            <div className="text-center py-1 px-2 rounded-lg bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs font-black">
              🏆 P{multiVictory.winnerSlot} {multiVictory.winnerName} 승리!
            </div>
            <button
              type="button"
              onClick={multiVictory.onRerollDraft}
              className="flex-1 min-h-[42px] rounded-[10px] border-2 border-amber-400 bg-amber-600 hover:brightness-110 text-white text-[14px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              🎲 포켓몬 다시 뽑기 (새 룰렛)
            </button>
            <button
              type="button"
              onClick={multiVictory.onRematchSameTeam}
              className="flex-1 min-h-[42px] rounded-[10px] border-2 border-sky-400 bg-sky-600 hover:brightness-110 text-white text-[14px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              ⚔️ 같은 파티로 다시 싸우기
            </button>
            <button
              type="button"
              onClick={multiVictory.onBackToSingle}
              className="flex-1 min-h-[38px] rounded-[10px] border-2 border-slate-500 bg-slate-700 hover:brightness-110 text-white text-[13px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              싱글 모드로 돌아가기
            </button>
          </div>
        );
      }
      if (stage === 'GREEN') {
        return (
          <div className="flex flex-col gap-2 flex-1">
            <button
              type="button"
              onClick={() => onRetryStage('GREEN')}
              className="flex-1 min-h-[48px] rounded-[10px] border-2 border-red-400 bg-red-600 hover:brightness-110 text-white text-[15px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              다시 도전하기
            </button>
            {hasSavedGame && onLoadSavedGame && (
              <button
                type="button"
                onClick={onLoadSavedGame}
                className="flex-1 min-h-[42px] rounded-[10px] border-2 border-emerald-400 bg-emerald-600 hover:brightness-110 text-white text-[14px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
              >
                ▶ 마지막 저장 지점 이어하기
              </button>
            )}
            <button
              type="button"
              onClick={onRestartAll}
              className="flex-1 min-h-[42px] rounded-[10px] border-2 border-blue-400 bg-blue-600 hover:brightness-110 text-white text-[14px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              처음부터 다시하기
            </button>
          </div>
        );
      }

      const wonChampion = stage === 'GIOVANNI' && playerTeam.some((m) => m.hp > 0);
      if (wonChampion) {
        return (
          <div className="flex flex-col gap-2 flex-1">
            <button
              type="button"
              onClick={onPlayNewGamePlus}
              className="flex-1 min-h-[40px] rounded-[10px] border-2 border-amber-400 bg-amber-600 hover:brightness-110 text-white text-[14px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              이 파티로 2회차 시작 (그린전부터)
            </button>
            <button
              type="button"
              onClick={() => onRetryStage('GIOVANNI')}
              className="flex-1 min-h-[40px] rounded-[10px] border-2 border-rose-400 bg-rose-600 hover:brightness-110 text-white text-[14px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              이 파티로 비주기와 다시 싸우기
            </button>
            <button
              type="button"
              onClick={onRestartAll}
              className="flex-1 min-h-[38px] rounded-[10px] border-2 border-blue-400 bg-blue-600 hover:brightness-110 text-white text-[13px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              처음부터 다시하기 (초기 파티)
            </button>
          </div>
        );
      }

      const retryLabel =
        stage === 'GIOVANNI'
          ? '비주기에게 다시 도전'
          : stage === 'N'
            ? 'N에게 다시 도전'
            : stage === 'CYNTHIA'
              ? '난천에게 다시 도전'
              : '레드에게 다시 도전';

      return (
        <div className="flex flex-col gap-2 flex-1">
          <button
            type="button"
            onClick={() => onRetryStage(stage)}
            className="flex-1 min-h-[44px] rounded-[10px] border-2 border-red-400 bg-red-600 hover:brightness-110 text-white text-[15px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
          >
            {retryLabel}
          </button>
          {hasSavedGame && onLoadSavedGame && (
            <button
              type="button"
              onClick={onLoadSavedGame}
              className="flex-1 min-h-[40px] rounded-[10px] border-2 border-emerald-400 bg-emerald-600 hover:brightness-110 text-white text-[14px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
            >
              ▶ 마지막 저장 지점 이어하기
            </button>
          )}
          <button
            type="button"
            onClick={onRestartAll}
            className="flex-1 min-h-[40px] rounded-[10px] border-2 border-blue-400 bg-blue-600 hover:brightness-110 text-white text-[14px] font-extrabold cursor-pointer transition-transform active:scale-[0.99]"
          >
            처음부터 다시하기 (그린전)
          </button>
        </div>
      );
    }

    if (busy && !forcedSwitch) {
      return (
        <div className="flex-1 flex items-center justify-center text-sm font-bold text-slate-400">
          배틀 진행 중...
        </div>
      );
    }

    if (forcedSwitch || menuView === 'SWITCH') {
      return (
        <>
          <div className="grid grid-cols-2 gap-1.5 flex-1">
            {playerTeam.map((m, i) => {
              const disabled = m.hp <= 0 || i === playerIdx;
              const suffix =
                i === playerIdx ? '(중)' : m.hp <= 0 ? '(기절)' : '';
              return (
                <button
                  key={`${m.id}-${i}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSwitchPokemon(i, forcedSwitch)}
                  className="flex justify-between items-center bg-[#1e263b] border-2 border-[#3f4b70] rounded-lg text-white px-2.5 py-2 cursor-pointer text-xs font-bold hover:not-disabled:border-green-400 hover:not-disabled:bg-[#25304a] disabled:opacity-45 disabled:cursor-not-allowed min-h-[44px]"
                >
                  <span className="truncate pr-1">
                    {m.nm}
                    {suffix}
                  </span>
                  <span className="font-num shrink-0 text-slate-300">
                    {m.hp}/{m.maxHp}
                  </span>
                </button>
              );
            })}
          </div>
          {!forcedSwitch && (
            <button
              type="button"
              onClick={() => onSelectMenu('MAIN')}
              className="mt-2 bg-slate-700 hover:bg-slate-600 border-none text-white rounded-md py-2 text-xs font-bold cursor-pointer"
            >
              뒤로
            </button>
          )}
        </>
      );
    }

    if (menuView === 'FIGHT') {
      const isTaunted = Boolean(playerMon.taunt && playerMon.taunt > 0);
      const lockedCharge = playerMon.chargingMove;
      return (
        <>
          {renderGimmickButton()}
          <div className="grid grid-cols-2 gap-2 flex-1">
            {playerMon.mv.map((m, i) => {
              const blockedByTaunt = isTaunted && m.cat === '변화';
              const blockedByCharge = Boolean(lockedCharge && lockedCharge !== m.name);
              const disabled = m.cp <= 0 || blockedByTaunt || blockedByCharge;
              return (
                <button
                  key={`${m.name}-${i}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => onUseMove(i)}
                  className="bg-[#1e263b] border-2 border-[#414e73] rounded-[10px] text-white px-2.5 py-2 cursor-pointer text-left flex flex-col justify-between hover:not-disabled:border-blue-300 hover:not-disabled:bg-[#26314d] disabled:opacity-40 disabled:cursor-not-allowed min-h-[54px]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-extrabold truncate">{m.name}</span>
                    {blockedByTaunt ? (
                      <span className="text-[10px] font-bold text-rose-300 shrink-0">도발됨</span>
                    ) : lockedCharge === m.name ? (
                      <span className="text-[10px] font-bold text-amber-300 shrink-0">충전완료</span>
                    ) : null}
                  </div>
                  <div className="flex justify-between items-center text-[11px] mt-1 text-slate-300">
                    <span
                      className="px-1.5 py-[2px] rounded font-extrabold text-white text-[10px]"
                      style={{ backgroundColor: TC[m.type] }}
                    >
                      {m.type}·{m.cat}
                      {m.power > 0 ? ` ${m.power}` : ''}
                    </span>
                    <span className="font-num">
                      PP {m.cp}/{m.pp}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onSelectMenu('MAIN')}
            className="mt-2 bg-slate-700 hover:bg-slate-600 border-none text-white rounded-md py-2 text-xs font-bold cursor-pointer"
          >
            뒤로
          </button>
        </>
      );
    }

    if (menuView === 'BAG') {
      return (
        <>
          <div className="flex flex-col gap-2 flex-1">
            <button
              type="button"
              disabled={bag.hp <= 0}
              onClick={() => onUseBag('hp')}
              className="flex justify-between items-center bg-[#1e263b] border-2 border-[#3f4b70] rounded-lg text-white px-3 py-2.5 cursor-pointer text-[13px] font-bold hover:not-disabled:border-green-400 hover:not-disabled:bg-[#25304a] disabled:opacity-45 disabled:cursor-not-allowed min-h-[44px]"
            >
              <span>고급상처약 (+120 HP)</span>
              <span className="font-num">x{bag.hp}</span>
            </button>
            <button
              type="button"
              disabled={bag.fh <= 0}
              onClick={() => onUseBag('fh')}
              className="flex justify-between items-center bg-[#1e263b] border-2 border-[#3f4b70] rounded-lg text-white px-3 py-2.5 cursor-pointer text-[13px] font-bold hover:not-disabled:border-green-400 hover:not-disabled:bg-[#25304a] disabled:opacity-45 disabled:cursor-not-allowed min-h-[44px]"
            >
              <span>만병통치제 (상태이상 회복)</span>
              <span className="font-num">x{bag.fh}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onSelectMenu('MAIN')}
            className="mt-2 bg-slate-700 hover:bg-slate-600 border-none text-white rounded-md py-2 text-xs font-bold cursor-pointer"
          >
            뒤로
          </button>
        </>
      );
    }

    return (
      <div className="grid grid-cols-2 gap-2 flex-1">
        <button
          type="button"
          onClick={() => onSelectMenu('FIGHT')}
          className="rounded-[10px] border-2 border-red-400 bg-red-600 text-[15px] font-extrabold text-white cursor-pointer flex items-center justify-center p-2 hover:brightness-110 hover:-translate-y-[1px] transition-all min-h-[48px]"
        >
          싸운다
        </button>
        <button
          type="button"
          onClick={() => onSelectMenu('BAG')}
          className="rounded-[10px] border-2 border-amber-400 bg-amber-600 text-[15px] font-extrabold text-white cursor-pointer flex items-center justify-center p-2 hover:brightness-110 hover:-translate-y-[1px] transition-all min-h-[48px]"
        >
          가방
        </button>
        <button
          type="button"
          onClick={() => onSelectMenu('SWITCH')}
          className="rounded-[10px] border-2 border-green-400 bg-green-600 text-[15px] font-extrabold text-white cursor-pointer flex items-center justify-center p-2 hover:brightness-110 hover:-translate-y-[1px] transition-all min-h-[48px]"
        >
          포켓몬
        </button>
        <button
          type="button"
          onClick={onTryRun}
          className="rounded-[10px] border-2 border-blue-400 bg-blue-600 text-[15px] font-extrabold text-white cursor-pointer flex items-center justify-center p-2 hover:brightness-110 hover:-translate-y-[1px] transition-all min-h-[48px]"
        >
          도망간다
        </button>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-[1.12fr_1fr] gap-3 p-3.5 bg-[#1a2030] border-t-[3px] border-[#2e3754] min-h-[245px]">
      <div className="bg-[#101522] border-[3px] border-[#495782] rounded-xl p-3 flex flex-col justify-between">
        <div>
          {activeTurnBadge && (
            <div
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg text-[11px] font-black mb-1.5 border ${
                activeTurnBadge.slot === 1
                  ? 'bg-sky-600/25 border-sky-400/60 text-sky-200'
                  : 'bg-rose-600/25 border-rose-400/60 text-rose-200'
              }`}
            >
              {activeTurnBadge.character && (
                <MultiProtagonistSprite
                  character={activeTurnBadge.character}
                  className="w-7 h-7 shrink-0"
                />
              )}
              <span>PLAYER {activeTurnBadge.slot}</span>
              <span>·</span>
              <span>{activeTurnBadge.name} 화면</span>
            </div>
          )}
          <div className="text-base font-bold leading-relaxed min-h-[50px] text-slate-100">
            {dialogue}
          </div>
        </div>
        <div
          ref={logRef}
          className="mt-2 pt-2 border-t border-[#26304a] max-h-[115px] overflow-y-auto text-xs text-slate-400 leading-relaxed space-y-0.5"
        >
          {logs.map((entry, idx) => (
            <div key={idx}>• {entry}</div>
          ))}
        </div>
      </div>

      <div className="bg-[#101522] border-[3px] border-[#495782] rounded-xl p-3 flex flex-col">
        {renderMenuContent()}
      </div>
    </div>
  );
};
