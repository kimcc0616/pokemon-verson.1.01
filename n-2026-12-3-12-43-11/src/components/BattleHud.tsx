import React from 'react';
import { TC } from '../data/pokemonData';
import type { EnemyScreens, Pokemon, StatKey, StatusCondition } from '../types/battle';

interface BattleHudProps {
  mon: Pokemon;
  team: Pokemon[];
  isPlayer: boolean;
  hidden?: boolean;
  screens?: EnemyScreens;
  stealthRock?: boolean;
}

const STATUS_MAP: Record<Exclude<StatusCondition, 0>, { label: string; bg: string }> = {
  PAR: { label: '마비', bg: 'bg-yellow-500' },
  BRN: { label: '화상', bg: 'bg-red-500' },
  FRZ: { label: '얼음', bg: 'bg-sky-400' },
  SLP: { label: '잠듦', bg: 'bg-slate-500' },
  PSN: { label: '독', bg: 'bg-purple-600' },
  TOX: { label: '맹독', bg: 'bg-purple-700' },
};

const STAT_LABELS: Record<StatKey, string> = {
  atk: '공',
  def: '방',
  spa: '특공',
  spd: '특방',
  spe: '스핏',
};

export const BattleHud: React.FC<BattleHudProps> = ({
  mon,
  team,
  isPlayer,
  hidden = false,
  screens,
  stealthRock = false,
}) => {
  const pct = Math.max(0, (mon.hp / mon.maxHp) * 100);
  const barColor = pct > 50 ? 'var(--hp-g)' : pct > 20 ? 'var(--hp-y)' : 'var(--hp-r)';
  const hideClass = hidden ? (isPlayer ? 'hide-r' : 'hide-l') : '';

  return (
    <div
      className={`hud-box absolute z-[5] w-[225px] sm:w-[308px] rounded-[14px_4px] border-[3px] border-[#2b3248] bg-[#f8fbff]/95 px-3.5 py-2.5 text-[#1d2333] shadow-[0_6px_0_rgba(20,25,40,0.35)] ${
        isPlayer ? 'right-3.5 sm:right-6 bottom-4' : 'left-3.5 sm:left-6 top-4'
      } ${hideClass}`}
    >
      <div className="flex items-center justify-between font-extrabold text-[15px] mb-1">
        <span className="truncate pr-2">{mon.nm}</span>
        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {mon.sts !== 0 && (
            <span
              className={`px-1.5 py-0.5 rounded text-white font-bold text-[11px] ${STATUS_MAP[mon.sts].bg}`}
            >
              {STATUS_MAP[mon.sts].label}
            </span>
          )}
          <span className="font-num text-slate-700">Lv.50</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 mb-1.5">
        {mon.tp.map((t) => (
          <span
            key={t}
            className="px-1.5 py-[1px] rounded text-[10px] font-extrabold text-white"
            style={{ backgroundColor: TC[t] }}
          >
            {t}
          </span>
        ))}
        {mon.shadow && (
          <span className="px-1.5 py-[1px] rounded text-[10px] font-extrabold text-purple-100 bg-purple-900 border border-purple-400/60">
            🌑 그림자
          </span>
        )}
        {mon.tera !== 0 && mon.tt !== 0 && (
          <span
            className="px-1.5 py-[1px] rounded text-[10px] font-extrabold text-white"
            style={{ backgroundColor: TC[mon.tt] }}
          >
            💎 테라:{mon.tt}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 bg-[#2b3248] px-1.5 py-[3px] rounded-full">
        <span className="text-[#ffd166] font-black text-[11px] tracking-tight">HP</span>
        <div className="flex-1 h-[10px] bg-[#141824] rounded-full overflow-hidden">
          <div
            className="h-full transition-[width,background-color] duration-400"
            style={{ width: `${pct}%`, backgroundColor: barColor }}
          />
        </div>
      </div>

      {isPlayer && (
        <div className="font-num text-right text-xs font-extrabold mt-1 text-slate-700">
          {mon.hp} / {mon.maxHp}
        </div>
      )}

      <div className="flex items-center gap-1.5 mt-1.5">
        {team.map((m, idx) => (
          <div
            key={`${m.id}-${idx}`}
            title={`${m.nm} (${m.hp > 0 ? `${m.hp}/${m.maxHp}` : '기절'})`}
            className={`w-[13px] h-[13px] rounded-full border-[1.5px] border-slate-800 ${
              m.hp <= 0
                ? 'bg-slate-500 opacity-45'
                : 'bg-[linear-gradient(180deg,#ef4444_50%,#fff_50%)]'
            }`}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-1 mt-1 min-h-[16px]">
        {(Object.entries(mon.stg) as Array<[StatKey, number]>)
          .filter(([, v]) => v !== 0)
          .map(([k, v]) => (
            <span
              key={k}
              className={`text-[10px] font-bold px-1.5 py-[1px] rounded ${
                v > 0 ? 'bg-blue-100 text-blue-700' : 'bg-red-100 text-red-700'
              }`}
            >
              {STAT_LABELS[k]}
              {v > 0 ? `+${v}` : v}
            </span>
          ))}
        {screens && screens.ls > 0 && (
          <span className="text-[10px] font-bold px-1.5 py-[1px] rounded bg-sky-100 text-sky-800">
            장막({screens.ls})
          </span>
        )}
        {screens && screens.rf > 0 && (
          <span className="text-[10px] font-bold px-1.5 py-[1px] rounded bg-amber-100 text-amber-800">
            리플({screens.rf})
          </span>
        )}
        {stealthRock && (
          <span className="text-[10px] font-bold px-1.5 py-[1px] rounded bg-stone-200 text-stone-800">
            스텔스록
          </span>
        )}
        {mon.taunt !== undefined && mon.taunt > 0 && (
          <span className="text-[10px] font-bold px-1.5 py-[1px] rounded bg-rose-100 text-rose-700">
            도발({mon.taunt})
          </span>
        )}
        {mon.cursed ? (
          <span className="text-[10px] font-bold px-1.5 py-[1px] rounded bg-purple-100 text-purple-800">
            저주
          </span>
        ) : null}
        {mon.seed ? (
          <span className="text-[10px] font-bold px-1.5 py-[1px] rounded bg-emerald-100 text-emerald-800">
            씨뿌리기
          </span>
        ) : null}
      </div>
    </div>
  );
};
