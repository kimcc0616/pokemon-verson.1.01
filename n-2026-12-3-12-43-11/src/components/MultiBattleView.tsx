import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Dices, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import {
  CH,
  MOVES,
  TERA_THEME,
  calcHp,
  calcStat,
  josa,
  resetTeamForBattle,
} from '../data/pokemonData';
import type {
  BattleBag,
  EnemyScreens,
  MenuView,
  Move,
  MultiPendingAction,
  MultiPlayerSetup,
  Pokemon,
  ProtagonistMeta,
  StatKey,
  StatusCondition,
  WeatherState,
} from '../types/battle';
import {
  getElementCenter,
  runEvoFx,
  runMoveFx,
  startAmbientParticles,
} from '../utils/canvasFx';
import { battleSound, type GimmickSfxKind } from '../utils/sound';
import { BattleArena, type IntroVisualState, type MultiArenaInfo } from './BattleArena';
import { ControlPanel } from './ControlPanel';
import { FusionModal } from './FusionModal';

const SIGNATURE_MOVES = new Set([
  '볼트태클',
  '물수리검',
  '크로스썬더',
  '크로스플레임',
  '공간절단',
  '시간의포효',
  '지오컨트롤',
  '데스윙',
  '사우전드애로우',
  '코어퍼니셔',
  '거수참',
  '거수탄',
  '근원의파동',
  '단애의칼',
  '화룡점정',
  '미스트볼',
  '라스트퍼지',
  '카타스트로피',
  '사이코브레이크',
  '기어소서',
  '기어체인지',
  '드래곤에너지',
  '썬더프리즌',
  '마그마스톰',
  '초승달의기도',
  '묵사발',
  '얼다세계',
  '콜드플레어',
  '프리즈볼트',
  '암흑강타',
  '수류연타',
]);

const HEAVY_QUAKE_MOVES = new Set([
  '번개',
  '볼트태클',
  '와일드볼트',
  '플레어드라이브',
  '불대문자',
  '오버히트',
  '하이드로펌프',
  '파도타기',
  '지진',
  '대지의힘',
  '스톤에지',
  '용의파동',
  '용성군',
  '솔라빔',
  '리프스톰',
  '깨물어부수기',
  '누르기',
  '섀도볼',
  '인파이트',
  '바디프레스',
  '기합구슬',
  '역린',
  '메가혼',
  '리프블레이드',
  '아쿠아브레이크',
  '크로스썬더',
  '크로스플레임',
  '눈보라',
  '공간절단',
  '시간의포효',
  '거수참',
  '거수탄',
  '근원의파동',
  '단애의칼',
  '화룡점정',
  '사우전드애로우',
  '코어퍼니셔',
  '고드름떨구기',
  '성스러운검',
  '치근거리기',
  '카타스트로피',
  '문포스',
  '데스윙',
  '미스트볼',
  '라스트퍼지',
  '사이코브레이크',
  '드래곤에너지',
  '썬더프리즌',
  '마그마스톰',
  '묵사발',
  '얼다세계',
  '콜드플레어',
  '프리즈볼트',
  '암흑강타',
  '수류연타',
  'V제너레이트',
  '심판의뭉치',
  '플라즈마피스트',
  '섀도스틸',
  '코멧펀치',
  '화염볼',
  '드래곤애로',
  '다이아스톰',
  '파멸의소원',
  '브레이브버드',
]);

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const stageMod = (s: number) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
const getSpeed = (m: Pokemon) =>
  m.st.spe * stageMod(m.stg.spe) * (m.sts === 'PAR' ? 0.5 : 1);

interface MultiBattleSnapshot {
  t1: Pokemon[];
  t2: Pokemon[];
  i1: number;
  i2: number;
  bag1: BattleBag;
  bag2: BattleBag;
  gUsed1: boolean;
  gLbl1: string;
  gArm1: boolean;
  gUsed2: boolean;
  gLbl2: string;
  gArm2: boolean;
  scr1: EnemyScreens;
  scr2: EnemyScreens;
  sr1: boolean;
  sr2: boolean;
  w: WeatherState | null;
  perspective: 1 | 2;
  p1Pending: MultiPendingAction | null;
  forcedSwitchQueue: Array<1 | 2>;
  busy: boolean;
  over: boolean;
  winner: 1 | 2 | null;
}

interface MultiBattleViewProps {
  p1Setup: MultiPlayerSetup;
  p2Setup: MultiPlayerSetup;
  onRerollDraft: () => void;
  onBackToSingle: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

function createInitialMultiSnap(
  p1Setup: MultiPlayerSetup,
  p2Setup: MultiPlayerSetup
): MultiBattleSnapshot {
  return {
    t1: resetTeamForBattle(p1Setup.draft.map((d) => d.mon)),
    t2: resetTeamForBattle(p2Setup.draft.map((d) => d.mon)),
    i1: 0,
    i2: 0,
    bag1: { hp: 2, fh: 1 },
    bag2: { hp: 2, fh: 1 },
    gUsed1: false,
    gLbl1: '',
    gArm1: false,
    gUsed2: false,
    gLbl2: '',
    gArm2: false,
    scr1: { ls: 0, rf: 0 },
    scr2: { ls: 0, rf: 0 },
    sr1: false,
    sr2: false,
    w: null,
    perspective: 1,
    p1Pending: null,
    forcedSwitchQueue: [],
    busy: true,
    over: false,
    winner: null,
  };
}

export const MultiBattleView: React.FC<MultiBattleViewProps> = ({
  p1Setup,
  p2Setup,
  onRerollDraft,
  onBackToSingle,
  muted,
  onToggleMute,
}) => {
  const p1Name = p1Setup.name || '플레이어 1';
  const p2Name = p2Setup.name || '플레이어 2';
  const p1Char: ProtagonistMeta = p1Setup.character!;
  const p2Char: ProtagonistMeta = p2Setup.character!;

  const [snap, setSnap] = useState<MultiBattleSnapshot>(() =>
    createInitialMultiSnap(p1Setup, p2Setup)
  );
  const snapRef = useRef<MultiBattleSnapshot>(snap);

  const [, setRenderTick] = useState(0);
  const syncUi = useCallback(() => {
    setSnap({ ...snapRef.current });
    setRenderTick((t) => t + 1);
  }, []);

  const [dialogue, setDialogue] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [menuView, setMenuView] = useState<MenuView>('MAIN');
  const [fusionModal, setFusionModal] = useState(false);

  // Visual states
  const [arenaQuake, setArenaQuake] = useState(false);
  const [hideEnemyHud, setHideEnemyHud] = useState(true);
  const [hidePlayerHud, setHidePlayerHud] = useState(true);
  const [playerAnimClass, setPlayerAnimClass] = useState('fnt');
  const [enemyAnimClass, setEnemyAnimClass] = useState('fnt');
  const [intro, setIntro] = useState<IntroVisualState>({
    show: true,
    open: false,
    flashGo: false,
    barPhase: 'idle',
  });

  // DOM refs
  const arenaRef = useRef<HTMLDivElement>(null);
  const snowCanvasRef = useRef<HTMLCanvasElement>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);
  const fxOverlayRef = useRef<HTMLDivElement>(null);
  const playerWrapRef = useRef<HTMLDivElement>(null);
  const enemyWrapRef = useRef<HTMLDivElement>(null);

  const sessionRef = useRef(0);

  const getPlayerLabel = useCallback(
    (slot: 1 | 2) => (slot === 1 ? `P1 ${p1Name}` : `P2 ${p2Name}`),
    [p1Name, p2Name]
  );

  const getMon = (slot: 1 | 2): Pokemon =>
    slot === 1
      ? snapRef.current.t1[snapRef.current.i1]
      : snapRef.current.t2[snapRef.current.i2];

  const getTeam = (slot: 1 | 2): Pokemon[] =>
    slot === 1 ? snapRef.current.t1 : snapRef.current.t2;

  const isForegroundSlot = (slot: 1 | 2): boolean =>
    slot === snapRef.current.perspective;

  const updateDialogue = useCallback((msg: string) => {
    setDialogue(msg);
  }, []);

  const addLog = useCallback((msg: string) => {
    setLogs((prev) => [...prev, msg]);
  }, []);

  const say = useCallback(
    async (msg: string, delay = 780, sid?: number) => {
      if (sid !== undefined && sid !== sessionRef.current) return;
      updateDialogue(msg);
      addLog(msg);
      await wait(delay);
    },
    [addLog, updateDialogue]
  );

  const triggerQuake = useCallback(() => {
    setArenaQuake(false);
    requestAnimationFrame(() => {
      setArenaQuake(true);
      setTimeout(() => setArenaQuake(false), 460);
    });
  }, []);

  const ballBurst = useCallback((isForeground: boolean, col = '#fff') => {
    const ov = fxOverlayRef.current;
    const arenaEl = arenaRef.current;
    const wrap = isForeground ? playerWrapRef.current : enemyWrapRef.current;
    if (ov && arenaEl && wrap) {
      const { x, y } = getElementCenter(arenaEl, wrap);
      ov.innerHTML = `<div class="fx-rng" style="left:${x}px;top:${y}px;border-color:${col}"></div><div class="fx-fl" style="background:rgba(255,255,255,.35)"></div>`;
    }
    if (isForeground) {
      setPlayerAnimClass('b-pop');
      setTimeout(() => {
        setPlayerAnimClass((prev) => (prev === 'b-pop' ? '' : prev));
        if (ov) ov.innerHTML = '';
      }, 450);
    } else {
      setEnemyAnimClass('b-pop');
      setTimeout(() => {
        setEnemyAnimClass((prev) => (prev === 'b-pop' ? '' : prev));
        if (ov) ov.innerHTML = '';
      }, 450);
    }
  }, []);

  const playEvoFx = useCallback(
    async (
      slot: 1 | 2,
      col1: string,
      col2: string,
      onTransform: () => void,
      sid: number,
      sfxKind: GimmickSfxKind = 'MEGA'
    ) => {
      if (sid !== sessionRef.current) return;
      const isFg = slot === snapRef.current.perspective;
      const ov = fxOverlayRef.current;
      const arenaEl = arenaRef.current;
      const cv = fxCanvasRef.current;
      const wrap = isFg ? playerWrapRef.current : enemyWrapRef.current;
      const monId = getMon(slot).id;
      battleSound.playGimmickSfx(sfxKind, monId);

      if (isFg) setPlayerAnimClass('a-ev');
      else setEnemyAnimClass('a-ev');

      if (arenaEl && cv && wrap) {
        const center = getElementCenter(arenaEl, wrap);
        await runEvoFx(
          arenaEl,
          cv,
          center,
          col1,
          col2,
          sfxKind,
          monId,
          () => {
            if (sid !== sessionRef.current) return;
            onTransform();
            triggerQuake();
          },
          () => sid !== sessionRef.current
        );
      } else {
        await wait(560);
        if (sid !== sessionRef.current) return;
        onTransform();
        triggerQuake();
        await wait(700);
      }

      if (sid !== sessionRef.current) return;
      if (isFg) setPlayerAnimClass('');
      else setEnemyAnimClass('');
      if (ov) ov.innerHTML = '';
    },
    [triggerQuake]
  );

  // Ambient weather particles
  useEffect(() => {
    const cv = snowCanvasRef.current;
    if (!cv) return;
    return startAmbientParticles(cv, () => ({
      stage: 'CYNTHIA',
      weather: snapRef.current.w,
    }));
  }, []);

  const playIntro = useCallback(
    async (sid: number) => {
      battleSound.playBgm('CYNTHIA');
      setMenuView('MAIN');
      setHideEnemyHud(true);
      setHidePlayerHud(true);
      setEnemyAnimClass('fnt');
      setPlayerAnimClass('fnt');
      setIntro({ show: true, open: false, flashGo: false, barPhase: 'idle' });

      const chalMsg = `${p1Name} vs ${p2Name}! 2인 실전 배틀이 시작되었다!`;
      updateDialogue(chalMsg);
      addLog(chalMsg);

      await wait(120);
      if (sid !== sessionRef.current) return;
      setIntro((prev) => ({ ...prev, flashGo: true }));

      await wait(450);
      if (sid !== sessionRef.current) return;
      setIntro((prev) => ({ ...prev, barPhase: 'in' }));

      await wait(2400);
      if (sid !== sessionRef.current) return;
      setIntro((prev) => ({ ...prev, barPhase: 'out' }));

      await wait(240);
      if (sid !== sessionRef.current) return;
      setIntro((prev) => ({ ...prev, open: true }));

      await wait(450);
      if (sid !== sessionRef.current) return;

      setHideEnemyHud(false);
      ballBurst(false, '#ef4444');
      await say(
        `P2 ${josa(p2Name, '은', '는')} ${josa(snapRef.current.t2[0].nm, '을', '를')} 내보냈다!`,
        650,
        sid
      );
      if (sid !== sessionRef.current) return;

      setHidePlayerHud(false);
      ballBurst(true, '#38bdf8');
      await say(
        `P1 ${josa(p1Name, '은', '는')} ${josa(snapRef.current.t1[0].nm, '을', '를')} 내보냈다!`,
        650,
        sid
      );
      if (sid !== sessionRef.current) return;

      setIntro({ show: false, open: false, flashGo: false, barPhase: 'idle' });
      snapRef.current.perspective = 1;
      snapRef.current.busy = false;
      syncUi();
      updateDialogue(`P1 ${p1Name}의 차례! ${josa(snapRef.current.t1[0].nm, '은', '는')} 무엇을 할까?`);
      setMenuView('MAIN');
    },
    [addLog, ballBurst, p1Name, p2Name, say, syncUi, updateDialogue]
  );

  const startBattleSession = useCallback(() => {
    const sid = ++sessionRef.current;
    if (fxOverlayRef.current) fxOverlayRef.current.innerHTML = '';
    setLogs([]);
    setFusionModal(false);
    snapRef.current = createInitialMultiSnap(p1Setup, p2Setup);
    syncUi();
    void playIntro(sid);
  }, [p1Setup, p2Setup, playIntro, syncUi]);

  useEffect(() => {
    startBattleSession();
    return () => {
      sessionRef.current++;
      battleSound.stopBgm(true);
    };
  }, [startBattleSession]);

  const calcEff = (m: Move, d: Pokemon): number => {
    const types = d.roosted ? d.tp.filter((t) => t !== '비행') : d.tp;
    if (types.length === 0) return 1;
    return types.reduce((acc, t) => {
      let mult = m.freezeDry && t === '물' ? 2 : (CH[m.type]?.[t] ?? 1);
      if (m.hitFly && t === '비행' && mult === 0) mult = 1;
      if (snapRef.current.w?.type === 'DELTA' && t === '비행' && mult > 1) mult = 1;
      return acc * mult;
    }, 1);
  };

  const dmgCalc = (a: Pokemon, d: Pokemon, m: Move, defenderSlot: 1 | 2) => {
    const ef = calcEff(m, d);
    if (m.halveHp) {
      return {
        dmg: ef > 0 ? Math.max(1, Math.floor(d.hp / 2)) : 0,
        ef,
        cr: false,
        msHit: false,
      };
    }

    const wType = snapRef.current.w?.type;
    if ((wType === 'RAIN' && m.type === '불꽃') || (wType === 'SUN_EX' && m.type === '물')) {
      return { dmg: 0, ef, cr: false, msHit: false };
    }

    const ph = m.cat === '물리';
    const defSidePhysical = ph || Boolean(m.useDef);
    const cr = m.ac ? true : Math.random() < (m.hc ? 1 / 8 : 1 / 24);
    let as = m.bodyPress ? a.stg.def : ph ? a.stg.atk : a.stg.spa;
    let ds = defSidePhysical ? d.stg.def : d.stg.spd;
    if (cr) {
      if (as < 0) as = 0;
      if (ds > 0) ds = 0;
    }
    const baseAtkStat = m.bodyPress
      ? a.st.def
      : (ph ? a.st.atk : a.st.spa) * (a.lb && a.id === 25 ? 2 : 1);
    const A = baseAtkStat * stageMod(as);
    const D = (defSidePhysical ? d.st.def : d.st.spd) * stageMod(ds);
    const basePower =
      m.power *
      (m.hpScale ? Math.max(0.1, a.hp / a.maxHp) : 1) *
      (m.hex && d.sts !== 0 ? 2 : 1) *
      (m.knockOff && !d.knocked ? 1.5 : 1);
    const pw = basePower * (a.tc && m.ct ? 1.3 : 1) * (a.ml && m.pl ? 1.5 : 1);
    let b = Math.floor((22 * pw * (A / D)) / 50 + 2);
    if (cr) b = Math.floor(b * 1.5);
    b = Math.floor(b * (0.85 + Math.random() * 0.15));

    let st = 1;
    const io = a.ot.includes(m.type);
    const it = a.tera && a.tt === m.type;
    if (it && io) st = 2;
    else if (it || io) st = 1.5;

    let dmg = Math.floor(b * st * ef);

    if (wType === 'SUN' || wType === 'SUN_EX') {
      if (m.type === '불꽃') dmg = Math.floor(dmg * 1.5);
      else if (wType === 'SUN' && m.type === '물') dmg = Math.floor(dmg * 0.5);
    } else if (wType === 'RAIN' && m.type === '물') {
      dmg = Math.floor(dmg * 1.5);
    }

    if (ph && a.sts === 'BRN') dmg = Math.floor(dmg * 0.5);
    const defScreens = defenderSlot === 1 ? snapRef.current.scr1 : snapRef.current.scr2;
    if (!cr) {
      if (!ph && defScreens.ls > 0) dmg = Math.floor(dmg * 0.5);
      if (ph && defScreens.rf > 0) dmg = Math.floor(dmg * 0.5);
    }
    const msHit = d.ms && d.hp === d.maxHp && ef > 0;
    if (msHit) dmg = Math.floor(dmg * 0.5);
    if (ef > 0 && dmg < 1) dmg = 1;
    return { dmg, ef, cr, msHit };
  };

  const applyStealthRock = async (m: Pokemon, slot: 1 | 2, sid: number) => {
    if (m.hp <= 0 || sid !== sessionRef.current) return;
    const eff = m.tp.reduce((acc, t) => acc * (CH['바위']?.[t] ?? 1), 1);
    const dmg = Math.max(1, Math.floor((m.maxHp * eff) / 8));
    m.hp = Math.max(0, m.hp - dmg);
    battleSound.hit(eff >= 2 ? 2 : eff < 1 ? 0.5 : 1);
    syncUi();
    await say(`${getPlayerLabel(slot)}의 ${m.nm}에게 뾰족한 바위가 박혔다!`, 700, sid);
  };

  const infSt = async (t: Pokemon, s: Exclude<StatusCondition, 0>, sid: number) => {
    if (
      t.sts ||
      (s === 'BRN' && t.tp.includes('불꽃')) ||
      (s === 'PAR' && t.tp.includes('전기')) ||
      ((s === 'PSN' || s === 'TOX') && (t.tp.includes('독') || t.tp.includes('강철'))) ||
      (s === 'FRZ' && t.tp.includes('얼음'))
    ) {
      return false;
    }
    t.sts = s;
    if (s === 'SLP') t.slp = 1 + Math.floor(Math.random() * 3);
    if (s === 'TOX') t.tox = 1;
    battleSound.statusMove(s);
    syncUi();
    const mm: Record<Exclude<StatusCondition, 0>, string> = {
      PAR: '마비되었다!',
      BRN: '화상을 입었다!',
      FRZ: '얼어붙었다!',
      SLP: '잠들어 버렸다!',
      PSN: '독에 중독되었다!',
      TOX: '맹독에 걸렸다!',
    };
    await say(`${josa(t.nm, '은', '는')} ${mm[s]}`, 600, sid);
    return true;
  };

  const transformZygarde100 = async (p: Pokemon, slot: 1 | 2, sid: number) => {
    if (p.zygarde100) return;
    p.zygarde100 = true;
    await say(
      `${getPlayerLabel(slot)} 지가르데의 특성 스웜체인지 발동! 수많은 셀이 모여든다!`,
      700,
      sid
    );
    await playEvoFx(
      slot,
      '#34d399',
      '#0ea5e9',
      () => {
        const newMax = calcHp(216);
        const hpGain = Math.max(0, newMax - p.maxHp);
        p.id = 10120;
        p.sd = 'zygarde-complete';
        p.nm = '지가르데(100%폼)';
        p.sc = 1.61;
        p.maxHp = newMax;
        p.hp = Math.min(newMax, p.hp + hpGain);
        p.st.atk = calcStat(100);
        p.st.def = calcStat(121);
        p.st.spa = calcStat(91);
        p.st.spd = calcStat(95);
        p.st.spe = calcStat(85);
        syncUi();
      },
      sid,
      'ZYGARDE'
    );
    await say(`${getPlayerLabel(slot)}의 지가르데는 퍼펙트 지가르데(100%폼)로 변신했다!`, 900, sid);
  };

  const triggerKillTransform = async (
    attacker: Pokemon,
    attackerSlot: 1 | 2,
    sid: number
  ) => {
    if (attacker.hp <= 0 || sid !== sessionRef.current) return;
    if (attacker.heroForm && !attacker.heroTransformed) {
      attacker.heroTransformed = true;
      if (attacker.heroForm === 'ZACIAN') {
        await say(`${getPlayerLabel(attackerSlot)}의 자시안이 첫 쓰러뜨리기를 달성해 녹슨검이 빛난다!`, 700, sid);
        await playEvoFx(
          attackerSlot,
          '#38bdf8',
          '#fde047',
          () => {
            attacker.id = 10188;
            attacker.sd = 'zacian-crowned';
            attacker.nm = '자시안(검왕)';
            attacker.tp = ['페어리', '강철'];
            attacker.ot = ['페어리', '강철'];
            attacker.sc = 1.53;
            attacker.st.atk = calcStat(150);
            attacker.st.spe = calcStat(148);
            attacker.stg.atk = Math.min(6, attacker.stg.atk + 1);
            syncUi();
          },
          sid,
          'HERO'
        );
        await say('자시안은 검왕 자시안으로 각성했다! (공격 1단계 상승!)', 850, sid);
      } else {
        await say(`${getPlayerLabel(attackerSlot)}의 자마젠타가 첫 쓰러뜨리기를 달성해 녹슨방패가 빛난다!`, 700, sid);
        await playEvoFx(
          attackerSlot,
          '#ef4444',
          '#fde047',
          () => {
            attacker.id = 10189;
            attacker.sd = 'zamazenta-crowned';
            attacker.nm = '자마젠타(방패왕)';
            attacker.tp = ['격투', '강철'];
            attacker.ot = ['격투', '강철'];
            attacker.sc = 1.53;
            attacker.st.def = calcStat(140);
            attacker.st.spd = calcStat(140);
            attacker.st.spe = calcStat(128);
            attacker.stg.def = Math.min(6, attacker.stg.def + 1);
            syncUi();
          },
          sid,
          'HERO'
        );
        await say('자마젠타는 방패왕 자마젠타로 각성했다! (방어 1단계 상승!)', 850, sid);
      }
    }
    if (attacker.hp > 0 && attacker.battleBond && !attacker.ash && sid === sessionRef.current) {
      attacker.ash = 1;
      await say(`${getPlayerLabel(attackerSlot)}의 개굴닌자가 첫 쓰러뜨리기를 달성해 유대가 공명한다!`, 700, sid);
      await playEvoFx(
        attackerSlot,
        '#38bdf8',
        '#ef4444',
        () => {
          attacker.id = 10117;
          attacker.sd = 'greninja-ash';
          attacker.nm = '지우개굴닌자';
          attacker.sc = 1.02;
          attacker.st.atk = calcStat(145);
          attacker.st.spa = calcStat(153);
          attacker.st.spe = calcStat(132);
          const s = attacker.mv.find((x) => x.name === '물수리검');
          if (s) {
            s.power = 20;
            s.ash = 1;
          }
          syncUi();
        },
        sid,
        'BOND'
      );
      await say('특성 유대변화로 지우개굴닌자로 변신했다! (물수리검 강화!)', 850, sid);
    }
  };

  const evoForSlot = async (slot: 1 | 2, p: Pokemon, sid: number) => {
    const s = snapRef.current;
    const isUsed = slot === 1 ? s.gUsed1 : s.gUsed2;
    if (isUsed || p.hp <= 0) return;

    const markUsed = (lbl: string) => {
      if (slot === 1) {
        s.gUsed1 = true;
        s.gLbl1 = lbl;
      } else {
        s.gUsed2 = true;
        s.gLbl2 = lbl;
      }
    };

    const pLbl = getPlayerLabel(slot);

    if (p.gk === 'TERA' && p.tt) {
      const teraTheme = TERA_THEME[p.tt];
      markUsed(`${p.nm} ${p.tt} 테라스탈`);
      await say(
        `${pLbl}의 테라스탈오브가 눈부시게 빛난다! ${p.nm}에게 테라스탈의 힘이 모인다!`,
        700,
        sid
      );
      await playEvoFx(
        slot,
        teraTheme.primary,
        teraTheme.secondary,
        () => {
          p.tera = 1;
          if (p.tt) p.tp = [p.tt];
          syncUi();
        },
        sid,
        'TERA'
      );
      await say(`${josa(p.nm, '은', '는')} ${p.tt} 타입으로 테라스탈했다! (자속 2.0배!)`, 850, sid);
    } else if (p.gk === 'BOND') {
      markUsed('지우개굴닌자 유대변화');
      p.ash = 1;
      await say(`${pLbl}의 개굴닌자와 트레이너의 유대가 강하게 공명한다!`, 700, sid);
      await playEvoFx(
        slot,
        '#38bdf8',
        '#ef4444',
        () => {
          p.id = 10117;
          p.sd = 'greninja-ash';
          p.nm = '지우개굴닌자';
          p.sc = 1.02;
          p.st.atk = calcStat(145);
          p.st.spa = calcStat(153);
          p.st.spe = calcStat(132);
          const sh = p.mv.find((x) => x.name === '물수리검');
          if (sh) {
            sh.power = 20;
            sh.ash = 1;
          }
          syncUi();
        },
        sid,
        'BOND'
      );
      await say('개굴닌자는 지우개굴닌자로 변신했다!', 850, sid);
    } else if (p.gk === 'MY') {
      markUsed('메가리자몽Y 메가진화');
      p.mY = 1;
      await say(`${pLbl}의 리자몽나이트Y가 뜨겁게 빛난다!`, 700, sid);
      await playEvoFx(
        slot,
        '#fde047',
        '#ef4444',
        () => {
          p.id = 10035;
          p.sd = 'charizard-megay';
          p.nm = '메가리자몽Y';
          p.sc = 1.18;
          p.st.atk = calcStat(104);
          p.st.spa = calcStat(159);
          p.st.spd = calcStat(115);
          s.w = { type: 'SUN', t: 5 };
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('리자몽은 메가리자몽Y로 메가진화했다! (특성 가뭄: 쾌청!)', 850, sid);
    } else if (p.gk === 'MD') {
      markUsed('메가망나뇽 메가진화');
      p.mD = 1;
      await say(`${pLbl}의 망나뇽나이트가 눈부시게 빛난다!`, 700, sid);
      await playEvoFx(
        slot,
        '#818cf8',
        '#fde047',
        () => {
          p.id = 10281;
          p.sd = 'dragonite-mega';
          p.nm = '메가망나뇽';
          p.sc = 1.16;
          p.st.atk = calcStat(124);
          p.st.def = calcStat(115);
          p.st.spa = calcStat(145);
          p.st.spd = calcStat(125);
          p.st.spe = calcStat(100);
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('망나뇽은 메가망나뇽으로 메가진화했다!', 850, sid);
    } else if (p.gk === 'MS') {
      markUsed('메가나무킹 메가진화');
      p.mS = 1;
      await say(`${pLbl}의 나무킹나이트가 눈부시게 빛난다!`, 700, sid);
      await playEvoFx(
        slot,
        '#4ade80',
        '#0ea5e9',
        () => {
          p.id = 10065;
          p.sd = 'sceptile-mega';
          p.nm = '메가나무킹';
          p.tp = ['풀', '드래곤'];
          p.ot = ['풀', '드래곤'];
          p.lr = 1;
          p.sc = 1.12;
          p.st.atk = calcStat(110);
          p.st.def = calcStat(75);
          p.st.spa = calcStat(145);
          p.st.spe = calcStat(145);
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('나무킹은 메가나무킹으로 메가진화했다!', 850, sid);
    } else if (p.gk === 'PKYOGRE') {
      markUsed('원시가이오가 원시회귀');
      p.primal = true;
      await say(`${pLbl}의 쪽빛구슬이 눈부시게 빛난다!`, 700, sid);
      await playEvoFx(
        slot,
        '#38bdf8',
        '#1d4ed8',
        () => {
          p.id = 10077;
          p.sd = 'kyogre-primal';
          p.nm = '원시가이오가';
          p.sc = 1.59;
          p.st.atk = calcStat(150);
          p.st.def = calcStat(90);
          p.st.spa = calcStat(180);
          p.st.spd = calcStat(160);
          p.st.spe = calcStat(90);
          s.w = { type: 'RAIN', t: 5 };
          syncUi();
        },
        sid,
        'PRIMAL'
      );
      await say('가이오가는 원시가이오가로 원시회귀했다! (특성 시작의바다!)', 850, sid);
    } else if (p.gk === 'PGROUDON') {
      markUsed('원시그란돈 원시회귀');
      p.primal = true;
      await say(`${pLbl}의 주홍구슬이 작열한다!`, 700, sid);
      await playEvoFx(
        slot,
        '#ef4444',
        '#f59e0b',
        () => {
          p.id = 10078;
          p.sd = 'groudon-primal';
          p.nm = '원시그란돈';
          p.tp = ['땅', '불꽃'];
          p.ot = ['땅', '불꽃'];
          p.sc = 1.61;
          p.st.atk = calcStat(180);
          p.st.def = calcStat(160);
          p.st.spa = calcStat(150);
          p.st.spd = calcStat(90);
          p.st.spe = calcStat(90);
          s.w = { type: 'SUN_EX', t: 5 };
          syncUi();
        },
        sid,
        'PRIMAL'
      );
      await say('그란돈은 원시그란돈으로 원시회귀했다! (특성 끝의대지!)', 850, sid);
    } else if (p.gk === 'MRAY') {
      markUsed('메가레쿠쟈 메가진화');
      p.mRay = true;
      await say(`${pLbl}의 염원이 레쿠쟈에게 닿아 천공의 힘이 해방된다!`, 700, sid);
      await playEvoFx(
        slot,
        '#4ade80',
        '#fde047',
        () => {
          p.id = 10079;
          p.sd = 'rayquaza-mega';
          p.nm = '메가레쿠쟈';
          p.sc = 1.61;
          p.st.atk = calcStat(180);
          p.st.def = calcStat(100);
          p.st.spa = calcStat(180);
          p.st.spd = calcStat(100);
          p.st.spe = calcStat(115);
          s.w = { type: 'DELTA', t: 5 };
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('레쿠쟈는 메가레쿠쟈로 메가진화했다! (특성 델타스트림!)', 850, sid);
    } else if (p.gk === 'MLATIAS') {
      markUsed('메가라티아스 메가진화');
      p.mLati = true;
      await say(`${pLbl}의 라티아스나이트가 신비롭게 빛난다!`, 700, sid);
      await playEvoFx(
        slot,
        '#f472b6',
        '#a855f7',
        () => {
          p.id = 10062;
          p.sd = 'latias-mega';
          p.nm = '메가라티아스';
          p.sc = 1.43;
          p.st.atk = calcStat(100);
          p.st.def = calcStat(120);
          p.st.spa = calcStat(140);
          p.st.spd = calcStat(150);
          p.st.spe = calcStat(110);
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('라티아스는 메가라티아스로 메가진화했다!', 850, sid);
    } else if (p.gk === 'MLATIOS') {
      markUsed('메가라티오스 메가진화');
      p.mLati = true;
      await say(`${pLbl}의 라티오스나이트가 날카롭게 빛난다!`, 700, sid);
      await playEvoFx(
        slot,
        '#60a5fa',
        '#818cf8',
        () => {
          p.id = 10063;
          p.sd = 'latios-mega';
          p.nm = '메가라티오스';
          p.sc = 1.46;
          p.st.atk = calcStat(130);
          p.st.def = calcStat(100);
          p.st.spa = calcStat(160);
          p.st.spd = calcStat(120);
          p.st.spe = calcStat(110);
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('라티오스는 메가라티오스로 메가진화했다!', 850, sid);
    }
  };

  const execAtk = async (
    a: Pokemon,
    d: Pokemon,
    m: Move,
    attackerSlot: 1 | 2,
    sid: number,
    options?: { foeMoveCat?: Move['cat']; foeAlreadyMoved?: boolean }
  ): Promise<{ fl: number }> => {
    const defenderSlot: 1 | 2 = attackerSlot === 1 ? 2 : 1;
    if (a.hp <= 0 || snapRef.current.over || sid !== sessionRef.current) return { fl: 0 };

    if (a.sts === 'SLP') {
      a.slp--;
      if (a.slp > 0) {
        a.chargingMove = null;
        await say(`${getPlayerLabel(attackerSlot)}의 ${josa(a.nm, '은', '는')} 쿨쿨 잠들어 있다!`, 750, sid);
        return { fl: 0 };
      }
      a.sts = 0;
      syncUi();
      await say(`${josa(a.nm, '은', '는')} 눈을 떴다!`, 650, sid);
    }

    if (a.sts === 'FRZ') {
      if (Math.random() < 0.2 || m.type === '불꽃') {
        a.sts = 0;
        syncUi();
        await say(`${a.nm}의 얼음이 녹았다!`, 650, sid);
      } else {
        a.chargingMove = null;
        await say(`${josa(a.nm, '은', '는')} 얼어붙어서 움직일 수 없다!`, 750, sid);
        return { fl: 0 };
      }
    }

    if (a.sts === 'PAR' && Math.random() < 0.25) {
      a.chargingMove = null;
      await say(`${josa(a.nm, '은', '는')} 몸이 저려서 움직일 수 없다!`, 750, sid);
      return { fl: 0 };
    }

    if (a.cf > 0) {
      a.cf--;
      if (!a.cf) {
        await say(`${a.nm}의 혼란이 풀렸다!`, 650, sid);
      } else {
        await say(`${josa(a.nm, '은', '는')} 혼란에 빠져 있다!`, 450, sid);
        if (Math.random() < 1 / 3) {
          a.chargingMove = null;
          a.hp = Math.max(
            0,
            a.hp - Math.max(1, Math.floor((22 * 40 * (a.st.atk / a.st.def)) / 50 + 2))
          );
          battleSound.hit(1);
          syncUi();
          await say('영문도 모르고 자신을 공격했다!', 600, sid);
          return { fl: 0 };
        }
      }
    }

    if (sid !== sessionRef.current) return { fl: 0 };

    if (a.taunt && a.taunt > 0 && m.cat === '변화') {
      battleSound.statusMove('FAIL');
      await say(`${josa(a.nm, '은', '는')} 도발에 걸려 ${josa(m.name, '을', '를')} 쓸 수 없다!`, 650, sid);
      return { fl: 0 };
    }

    const wTypeNow = snapRef.current.w?.type;
    if (m.solar && wTypeNow !== 'SUN' && wTypeNow !== 'SUN_EX' && a.chargingMove !== m.name) {
      a.chargingMove = m.name;
      battleSound.powerUp();
      syncUi();
      await say(`${getPlayerLabel(attackerSlot)}의 ${josa(a.nm, '은', '는')} 빛을 모으기 시작했다!`, 700, sid);
      return { fl: 0 };
    }
    a.chargingMove = null;

    m.cp = Math.max(0, m.cp - 1);
    syncUi();
    await say(`${getPlayerLabel(attackerSlot)} · ${a.nm}의 ${m.name}!`, 480, sid);
    if (sid !== sessionRef.current) return { fl: 0 };

    if (m.fakeOut && (a.turnsOnField ?? 0) > 0) {
      battleSound.statusMove('FAIL');
      await say('하지만 실패했다! (나온 첫 턴에만 사용할 수 있다)', 700, sid);
      return { fl: 0 };
    }

    if (m.suckerPunch && (options?.foeAlreadyMoved || options?.foeMoveCat === '변화')) {
      battleSound.statusMove('FAIL');
      await say('하지만 실패했다!', 650, sid);
      return { fl: 0 };
    }

    const isFgAttacker = isForegroundSlot(attackerSlot);
    const arenaEl = arenaRef.current;
    const fxCv = fxCanvasRef.current;
    const aw = isFgAttacker ? playerWrapRef.current : enemyWrapRef.current;
    const dw = isFgAttacker ? enemyWrapRef.current : playerWrapRef.current;
    const ac = arenaEl && aw ? getElementCenter(arenaEl, aw) : { x: 200, y: 200 };
    const dc = arenaEl && dw ? getElementCenter(arenaEl, dw) : { x: 500, y: 150 };

    const runFxSafe = (onHit?: () => void) => {
      if (SIGNATURE_MOVES.has(m.name)) {
        battleSound.signatureMove(m.name, Boolean(a.heroTransformed));
      } else {
        battleSound.moveSfx(m);
      }
      if (arenaEl && fxCv) {
        return runMoveFx(arenaEl, fxCv, m, ac, dc, a, onHit, aw);
      }
      if (onHit) onHit();
      return Promise.resolve();
    };

    const STAT_KO: Record<StatKey, string> = {
      atk: '공격',
      def: '방어',
      spa: '특수공격',
      spd: '특수방어',
      spe: '스피드',
    };

    if (m.cat === '변화') {
      if (m.w) {
        const curW = snapRef.current.w?.type;
        if (curW === m.w || curW === 'SUN_EX' || curW === 'RAIN' || curW === 'DELTA') {
          battleSound.statusMove('FAIL');
          await say('하지만 실패했다!', 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        battleSound.statusMove('HAZE');
        snapRef.current.w = { type: m.w, t: 5 };
        syncUi();
        await say('하늘에서 싸라기눈이 내리기 시작했다!', 650, sid);
        return { fl: 0 };
      }
      if (m.aurora) {
        const myScr = attackerSlot === 1 ? snapRef.current.scr1 : snapRef.current.scr2;
        if (snapRef.current.w?.type !== 'HAIL' || (myScr.ls > 0 && myScr.rf > 0)) {
          battleSound.statusMove('FAIL');
          await say('하지만 실패했다! (싸라기눈이 내릴 때만 쓸 수 있다)', 700, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        battleSound.statusMove('SCREEN');
        myScr.ls = 5;
        myScr.rf = 5;
        syncUi();
        await say(`오로라베일로 ${getPlayerLabel(attackerSlot)} 필드의 방어가 모두 강해졌다!`, 650, sid);
        return { fl: 0 };
      }
      if (m.scr) {
        const myScr = attackerSlot === 1 ? snapRef.current.scr1 : snapRef.current.scr2;
        if ((m.scr === 'LS' && myScr.ls > 0) || (m.scr === 'RF' && myScr.rf > 0)) {
          battleSound.statusMove('FAIL');
          await say('이미 장막 효과가 지속되고 있다!', 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        battleSound.statusMove('SCREEN');
        if (m.scr === 'LS') {
          myScr.ls = 5;
          syncUi();
          await say(`빛의장막으로 ${getPlayerLabel(attackerSlot)} 필드의 특수 방어가 강해졌다!`, 600, sid);
        } else {
          myScr.rf = 5;
          syncUi();
          await say(`리플렉터로 ${getPlayerLabel(attackerSlot)} 필드의 물리 방어가 강해졌다!`, 600, sid);
        }
        return { fl: 0 };
      }
      if (m.sr) {
        const alreadySet = defenderSlot === 1 ? snapRef.current.sr1 : snapRef.current.sr2;
        if (alreadySet) {
          battleSound.statusMove('FAIL');
          await say('이미 뾰족한 바위가 펼쳐져 있다!', 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        battleSound.statusMove('ROCK');
        if (defenderSlot === 1) snapRef.current.sr1 = true;
        else snapRef.current.sr2 = true;
        syncUi();
        await say(`${getPlayerLabel(defenderSlot)} 진영 주위에 뾰족한 바위가 떠다니기 시작했다!`, 650, sid);
        return { fl: 0 };
      }
      if (m.taunt) {
        if (d.taunt && d.taunt > 0) {
          battleSound.statusMove('FAIL');
          await say('이미 도발에 걸려 있다!', 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        battleSound.statusMove('TAUNT');
        d.taunt = 3;
        syncUi();
        await say(`${josa(d.nm, '은', '는')} 도발에 넘어가 버렸다! (3턴간 변화기 불가)`, 650, sid);
        return { fl: 0 };
      }
      if (m.haze) {
        await runFxSafe();
        battleSound.statusMove('HAZE');
        a.stg = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        d.stg = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        syncUi();
        await say('흑안개로 모두의 능력 변화가 원래대로 돌아왔다!', 650, sid);
        return { fl: 0 };
      }
      if (m.dn) {
        if (Math.random() * 100 > m.acc) {
          battleSound.statusMove('FAIL');
          await say('그러나 빗나갔다!', 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        for (const [k, v] of Object.entries(m.dn) as Array<[StatKey, number]>) {
          if (d.stg[k] <= -6) {
            battleSound.statusMove('FAIL');
            await say(`${d.nm}의 ${josa(STAT_KO[k], '은', '는')} 더 이상 떨어지지 않는다!`, 550, sid);
          } else {
            d.stg[k] = Math.max(-6, Math.min(6, d.stg[k] + v));
            battleSound.statStage(false, v <= -2);
            syncUi();
            await say(`${d.nm}의 ${josa(STAT_KO[k], '이', '가')} 크게 떨어졌다!`, 550, sid);
          }
        }
        return { fl: 0 };
      }
      if (m.hl) {
        if (a.hp >= a.maxHp && (!m.healStatus || a.sts === 0)) {
          battleSound.statusMove('FAIL');
          await say(`${a.nm}의 체력은 이미 가득 차 있다!`, 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        const healedHp = a.hp < a.maxHp;
        const curedStatus = Boolean(m.healStatus && a.sts !== 0);
        a.hp = Math.min(a.maxHp, a.hp + Math.floor(a.maxHp * m.hl));
        if (m.healStatus) {
          a.sts = 0;
          a.slp = 0;
          a.tox = 0;
        }
        if (m.roost) a.roosted = true;
        battleSound.heal();
        syncUi();
        await say(
          curedStatus && healedHp
            ? `${a.nm}의 체력과 상태이상이 모두 회복되었다!`
            : curedStatus
              ? `${a.nm}의 상태이상이 말끔히 회복되었다!`
              : `${a.nm}의 체력이 회복되었다!`,
          650,
          sid
        );
        return { fl: 0 };
      }
      if (m.inf) {
        const effAcc = m.inf === 'TOX' && a.tp.includes('독') ? 999 : m.acc;
        if (effAcc < 999 && Math.random() * 100 > effAcc) {
          battleSound.statusMove('FAIL');
          await say(`그러나 ${a.nm}의 공격은 빗나갔다!`, 650, sid);
          return { fl: 0 };
        }
        if (m.name === '수면가루' && d.tp.includes('풀')) {
          battleSound.statusMove('FAIL');
          await say(`풀 타입인 ${d.nm}에게는 가루가 통하지 않는다!`, 650, sid);
          return { fl: 0 };
        }
        if (m.inf === 'PAR' && d.lr) {
          await runFxSafe();
          d.stg.spa = Math.min(6, d.stg.spa + 1);
          battleSound.statStage(true);
          syncUi();
          await say(`${d.nm}의 피뢰침으로 특수공격이 올랐다!`, 650, sid);
          return { fl: 0 };
        }
        if (m.inf === 'PAR' && d.tp.includes('땅')) {
          battleSound.statusMove('FAIL');
          await say(`${d.nm}에게는 효과가 없는 것 같다...`, 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        if (d.sts !== 0) {
          battleSound.statusMove('FAIL');
          await say(`${josa(d.nm, '은', '는')} 이미 상태이상 상태다!`, 650, sid);
        } else if (!(await infSt(d, m.inf, sid))) {
          battleSound.statusMove('FAIL');
          await say(`${d.nm}에게는 효과가 없었다...`, 650, sid);
        }
        return { fl: 0 };
      }
      if (m.cf) {
        await runFxSafe();
        if (d.cf > 0) {
          battleSound.statusMove('FAIL');
          await say('이미 혼란 상태다!', 650, sid);
        } else {
          d.cf = 2 + Math.floor(Math.random() * 3);
          battleSound.statusMove('CF');
          await say(`${josa(d.nm, '은', '는')} 혼란에 빠졌다!`, 600, sid);
        }
        return { fl: 0 };
      }
      if (m.seed) {
        if (Math.random() * 100 > m.acc) {
          battleSound.statusMove('FAIL');
          await say('그러나 빗나갔다!', 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        if (d.tp.includes('풀') || d.seed) {
          battleSound.statusMove('FAIL');
          await say(`${d.nm}에게는 효과가 없었다...`, 650, sid);
        } else {
          d.seed = 1;
          battleSound.statusMove('SEED');
          syncUi();
          await say(`${d.nm}에게 씨앗을 심었다!`, 600, sid);
        }
        return { fl: 0 };
      }
      if (m.curse) {
        if (a.tp.includes('고스트')) {
          if (d.cursed) {
            battleSound.statusMove('FAIL');
            await say(`${josa(d.nm, '은', '는')} 이미 저주에 걸려 있다!`, 650, sid);
            return { fl: 0 };
          }
          await runFxSafe();
          a.hp = Math.max(0, a.hp - Math.floor(a.maxHp / 2));
          d.cursed = 1;
          battleSound.statusMove('TOX');
          syncUi();
          await say(`${josa(a.nm, '은', '는')} 자신의 체력을 깎아 ${d.nm}에게 저주를 걸었다!`, 650, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        for (const [k, v] of [
          ['spe', -1],
          ['atk', 1],
          ['def', 1],
        ] as Array<[StatKey, number]>) {
          const prev = a.stg[k];
          const next = Math.max(-6, Math.min(6, prev + v));
          a.stg[k] = next;
          syncUi();
          if (prev !== next) {
            battleSound.statStage(v > 0);
            await say(`${a.nm}의 ${josa(STAT_KO[k], '이', '가')} ${v > 0 ? '올랐다!' : '떨어졌다!'}`, 450, sid);
          }
        }
        return { fl: 0 };
      }
      if (m.up) {
        await runFxSafe();
        const entries = Object.entries(m.up) as Array<[StatKey, number]>;
        let raisedAny = false;
        let maxBoost = 1;
        for (const [k, v] of entries) {
          const prev = a.stg[k];
          const next = Math.max(-6, Math.min(6, prev + v));
          if (v > 0 && next > prev) {
            raisedAny = true;
            if (v > maxBoost) maxBoost = v;
          }
          a.stg[k] = next;
          syncUi();
          if (prev === next) {
            battleSound.statusMove('FAIL');
            await say(`${a.nm}의 ${josa(STAT_KO[k], '은', '는')} 더 이상 ${v > 0 ? '오르지' : '떨어지지'} 않는다!`, 480, sid);
          } else {
            if (v > 0) battleSound.statStage(true, v >= 2);
            else battleSound.statStage(false, v <= -2);
            await say(
              `${a.nm}의 ${josa(STAT_KO[k], '이', '가')} ${
                v > 0
                  ? v >= 2
                    ? '크게 올랐다!'
                    : '올랐다!'
                  : v <= -2
                    ? '크게 떨어졌다!'
                    : '떨어졌다!'
              }`,
              480,
              sid
            );
          }
        }
        if (raisedAny && maxBoost >= 2) battleSound.powerUp();
        return { fl: 0 };
      }
    }

    const wType = snapRef.current.w?.type;
    const ra =
      m.acc >= 999
        ? 999
        : wType === 'HAIL' && m.name === '눈보라'
          ? 100
          : wType === 'RAIN' && (m.name === '번개' || m.name === '폭풍')
            ? 100
            : (wType === 'SUN' || wType === 'SUN_EX') &&
                (m.name === '번개' || m.name === '폭풍')
              ? 50
              : m.acc;
    if (ra < 999 && Math.random() * 100 > ra) {
      await say(`그러나 ${a.nm}의 공격은 빗나갔다!`, 650, sid);
      return { fl: 0 };
    }
    if (m.type === '전기' && d.lr) {
      d.stg.spa = Math.min(6, d.stg.spa + 1);
      battleSound.statStage(true);
      syncUi();
      await say(`${d.nm}의 피뢰침이 전기 기술을 흡수했다!`, 650, sid);
      return { fl: 0 };
    }
    if (wType === 'RAIN' && m.type === '불꽃') {
      await say('시작의 바다의 강한 비로 불꽃 공격이 사라졌다!', 650, sid);
      return { fl: 0 };
    }
    if (wType === 'SUN_EX' && m.type === '물') {
      await say('끝의 대지의 강렬한 햇살로 물 공격이 증발했다!', 650, sid);
      return { fl: 0 };
    }
    if (calcEff(m, d) === 0) {
      await say(`${d.nm}에게는 효과가 없는 것 같다...`, 650, sid);
      return { fl: 0 };
    }

    const hits = m.h3
      ? 3
      : m.h2
        ? 2
        : m.mh
          ? m.ash
            ? 3
            : Math.random() < 0.35
              ? 2
              : Math.random() < 0.6
                ? 3
                : 4
          : 1;
    let td = 0;
    let le = 1;
    let acr = 0;
    let msTriggered = 0;
    let knockedNow = false;

    for (let h = 0; h < hits; h++) {
      if (d.hp <= 0 || sid !== sessionRef.current) break;
      const atkCls =
        m.name === '화룡점정'
          ? ''
          : m.ds
            ? isFgAttacker
              ? 'a-dp'
              : 'a-de'
            : isFgAttacker
              ? 'a-ap'
              : 'a-ae';
      if (isFgAttacker) setPlayerAnimClass(atkCls);
      else setEnemyAnimClass(atkCls);

      await runFxSafe(() => {
        if (HEAVY_QUAKE_MOVES.has(m.name) || m.power >= 95) {
          triggerQuake();
        }
        if (isFgAttacker) setEnemyAnimClass('a-hit');
        else setPlayerAnimClass('a-hit');

        const { dmg, ef, cr, msHit } = dmgCalc(a, d, m, defenderSlot);
        le = ef;
        if (cr) acr = 1;
        if (msHit) msTriggered = 1;
        const act = Math.min(d.hp, dmg);
        d.hp -= act;
        td += act;
        if (m.knockOff && d.hp > 0 && act > 0 && !d.knocked) {
          d.knocked = true;
          knockedNow = true;
        }
        if ((m.type === '불꽃' || m.name === '열탕') && d.sts === 'FRZ') d.sts = 0;
        battleSound.hit(ef, SIGNATURE_MOVES.has(m.name));
        syncUi();
      });

      setPlayerAnimClass('');
      setEnemyAnimClass('');
    }

    if (sid !== sessionRef.current) return { fl: 0 };
    if (msTriggered) await say(`${d.nm}의 멀티스케일로 데미지가 약해졌다!`, 520, sid);
    if (hits > 1) await say(`${hits}번 맞았다!`, 520, sid);
    if (acr) await say('급소에 맞았다!', 500, sid);
    if (le >= 2) await say('효과가 굉장했다!', 550, sid);
    else if (le < 1) await say('효과가 별로인 듯하다...', 550, sid);
    if (knockedNow && d.hp > 0) {
      await say(`${d.nm}의 지닌 도구를 탁쳐서 떨어뜨렸다!`, 520, sid);
    }

    if (m.dr && td > 0) {
      a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.floor(td * m.dr)));
      battleSound.heal();
      syncUi();
      await say(`${d.nm}의 체력을 흡수했다!`, 520, sid);
    }
    if (m.rc && td > 0) {
      a.hp = Math.max(0, a.hp - Math.max(1, Math.floor(td * m.rc)));
      syncUi();
      await say(`${josa(a.nm, '은', '는')} 반동으로 데미지를 입었다!`, 550, sid);
    }
    if (m.sd && a.hp > 0) {
      const loweredLabels: string[] = [];
      let bigDrop = false;
      for (const [k, v] of Object.entries(m.sd) as Array<[StatKey, number]>) {
        a.stg[k] = Math.max(-6, Math.min(6, a.stg[k] + v));
        loweredLabels.push(STAT_KO[k]);
        if (v <= -2) bigDrop = true;
      }
      battleSound.statStage(false, bigDrop);
      syncUi();
      await say(
        `${a.nm}의 ${josa(loweredLabels.join('·'), '이', '가')} ${bigDrop ? '크게 ' : ''}떨어졌다!`,
        520,
        sid
      );
    }
    if (m.ou && a.hp > 0) {
      a.ouc++;
      if (a.ouc >= 2) {
        a.ouc = 0;
        if (!a.cf) {
          a.cf = 2 + Math.floor(Math.random() * 2);
          battleSound.statusMove('CF');
          await say(`${josa(a.nm, '은', '는')} 너무 지쳐서 혼란에 빠졌다!`, 550, sid);
        }
      }
    }

    let fl = m.fakeOut ? 1 : 0;
    const ec = m.ef ? m.ef.c * (a.sg ? 2 : 1) : 0;
    if (d.hp > 0 && m.ef && Math.random() * 100 < ec) {
      if (m.ef.t === 'st' && m.ef.s && m.ef.s !== 'def' && m.ef.s !== 'spd') {
        await infSt(d, m.ef.s as Exclude<StatusCondition, 0>, sid);
      } else if (m.ef.t === 'dn' && m.ef.s && m.ef.v !== undefined) {
        const sk = m.ef.s as StatKey;
        d.stg[sk] = Math.max(-6, d.stg[sk] + m.ef.v);
        battleSound.statStage(false);
        syncUi();
        await say(`${d.nm}의 ${josa(STAT_KO[sk], '이', '가')} 떨어졌다!`, 520, sid);
      } else if (m.ef.t === 'cf' && !d.cf) {
        d.cf = 2 + Math.floor(Math.random() * 3);
        battleSound.statusMove('CF');
        await say(`${josa(d.nm, '은', '는')} 혼란에 빠졌다!`, 520, sid);
      } else if (m.ef.t === 'fl') {
        fl = 1;
      }
    }

    return { fl };
  };

  const endTurnStatusForMon = async (m: Pokemon, o: Pokemon, slot: 1 | 2, sid: number) => {
    if (m.hp <= 0 || sid !== sessionRef.current) return;
    const lbl = `${getPlayerLabel(slot)}의 `;
    if (snapRef.current.w?.type === 'HAIL' && !m.tp.includes('얼음')) {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor(m.maxHp / 16)));
      syncUi();
      await say(`${lbl}${josa(m.nm, '은', '는')} 싸라기눈에 데미지를 입었다!`, 500, sid);
    }
    if (m.hp <= 0 || sid !== sessionRef.current) return;
    if (m.sts === 'BRN') {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor(m.maxHp / 16)));
      syncUi();
      await say(`${lbl}${josa(m.nm, '은', '는')} 화상 데미지를 입었다!`, 500, sid);
    } else if (m.sts === 'PSN') {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor(m.maxHp / 8)));
      syncUi();
      await say(`${lbl}${josa(m.nm, '은', '는')} 독 데미지를 입었다!`, 500, sid);
    } else if (m.sts === 'TOX') {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor((m.maxHp / 16) * m.tox++)));
      syncUi();
      await say(`${lbl}${josa(m.nm, '은', '는')} 맹독 데미지를 입었다!`, 500, sid);
    }
    if (m.hp > 0 && m.cursed && sid === sessionRef.current) {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor(m.maxHp / 4)));
      battleSound.statusMove('TOX');
      syncUi();
      await say(`${lbl}${josa(m.nm, '은', '는')} 저주로 인해 체력이 깎였다!`, 500, sid);
    }
    if (m.hp > 0 && m.seed && o && o.hp > 0 && sid === sessionRef.current) {
      const d = Math.max(1, Math.floor(m.maxHp / 8));
      m.hp = Math.max(0, m.hp - d);
      o.hp = Math.min(o.maxHp, o.hp + d);
      syncUi();
      await say(`${lbl}${m.nm}의 체력이 씨뿌리기로 흡수되었다!`, 500, sid);
    }
  };

  const announceZygardeIfNeeded = async (sid: number) => {
    for (const slot of [1, 2] as const) {
      const mon = getMon(slot);
      if (mon.hp > 0 && mon.hp <= mon.maxHp * 0.5 && mon.swarmChange && !mon.zygarde100) {
        await transformZygarde100(mon, slot, sid);
        if (sid !== sessionRef.current) return;
      }
    }
  };

  const performSwitchIn = async (
    slot: 1 | 2,
    targetIndex: number,
    forced: boolean,
    sid: number
  ) => {
    const s = snapRef.current;
    const oldMon = getMon(slot);
    oldMon.stg = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    oldMon.cf = 0;
    oldMon.seed = 0;
    oldMon.cursed = 0;
    oldMon.taunt = 0;
    oldMon.roosted = false;
    oldMon.chargingMove = null;
    oldMon.turnsOnField = 0;
    oldMon.ouc = 0;
    if (oldMon.sts === 'TOX') oldMon.tox = 1;

    if (!forced) {
      await say(`${getPlayerLabel(slot)}: 돌아와! ${oldMon.nm}!`, 550, sid);
      if (sid !== sessionRef.current) return;
    }

    if (slot === 1) s.i1 = targetIndex;
    else s.i2 = targetIndex;

    const entering = getMon(slot);
    entering.turnsOnField = 0;
    entering.roosted = false;
    entering.chargingMove = null;

    const isFg = isForegroundSlot(slot);
    if (isFg) setPlayerAnimClass('');
    else setEnemyAnimClass('');
    ballBurst(isFg, slot === 1 ? '#38bdf8' : '#fb7185');
    syncUi();
    await say(`${getPlayerLabel(slot)}: 가랏! ${entering.nm}!`, 650, sid);
    if (sid !== sessionRef.current) return;

    const hasSr = slot === 1 ? s.sr1 : s.sr2;
    if (hasSr) {
      await applyStealthRock(entering, slot, sid);
      if (sid !== sessionRef.current) return;
      if (entering.hp <= 0) {
        if (isFg) setPlayerAnimClass('fnt');
        else setEnemyAnimClass('fnt');
        await say(`${getPlayerLabel(slot)}의 ${josa(entering.nm, '은', '는')} 쓰러졌다!`, 700, sid);
      }
    }
  };

  const performBagItem = async (slot: 1 | 2, item: 'hp' | 'fh', sid: number) => {
    const s = snapRef.current;
    const bag = slot === 1 ? s.bag1 : s.bag2;
    const mon = getMon(slot);
    if (bag[item] <= 0 || mon.hp <= 0) return;
    bag[item]--;

    if (item === 'hp') {
      mon.hp = Math.min(mon.maxHp, mon.hp + 120);
      battleSound.heal();
      syncUi();
      await say(`${getPlayerLabel(slot)}: 고급상처약으로 ${mon.nm}의 체력이 회복되었다!`, 750, sid);
    } else {
      mon.sts = 0;
      mon.cf = 0;
      mon.slp = 0;
      mon.tox = 0;
      battleSound.heal();
      syncUi();
      await say(`${getPlayerLabel(slot)}: 만병통치제로 ${mon.nm}의 상태이상이 회복되었다!`, 750, sid);
    }
  };

  const promptNextStateAfterAction = async (sid: number) => {
    if (sid !== sessionRef.current) return;
    const s = snapRef.current;

    const p1Alive = s.t1.some((m) => m.hp > 0);
    const p2Alive = s.t2.some((m) => m.hp > 0);

    if (!p1Alive || !p2Alive) {
      s.over = true;
      s.busy = false;
      s.forcedSwitchQueue = [];
      const winnerSlot: 1 | 2 = p1Alive ? 1 : 2;
      s.winner = winnerSlot;
      const winName = winnerSlot === 1 ? p1Name : p2Name;
      const loseName = winnerSlot === 1 ? p2Name : p1Name;
      battleSound.playBgm('VICTORY');
      syncUi();
      await say(
        `🏆 P${winnerSlot} ${josa(winName, '이', '가')} P${winnerSlot === 1 ? 2 : 1} ${loseName}와의 멀티 실전배틀에서 승리했다!!`,
        950,
        sid
      );
      return;
    }

    const needSwitch: Array<1 | 2> = [];
    if (s.t1[s.i1].hp <= 0) needSwitch.push(1);
    if (s.t2[s.i2].hp <= 0) needSwitch.push(2);

    if (needSwitch.length > 0) {
      s.forcedSwitchQueue = needSwitch;
      const nextSlot = needSwitch[0];
      s.perspective = nextSlot;
      s.busy = false;
      syncUi();

      // Re-sync sprite visibility for new perspective
      setPlayerAnimClass(getMon(nextSlot).hp <= 0 ? 'fnt' : '');
      setEnemyAnimClass(getMon(nextSlot === 1 ? 2 : 1).hp <= 0 ? 'fnt' : '');
      setMenuView('SWITCH');
      const nextName = nextSlot === 1 ? p1Name : p2Name;
      updateDialogue(`P${nextSlot} ${nextName}: 다음 포켓몬을 선택하세요!`);
      return;
    }

    // Normal next turn -> Switch back to Player 1 perspective immediately
    s.perspective = 1;
    s.p1Pending = null;
    s.gArm1 = false;
    s.gArm2 = false;
    s.busy = false;
    syncUi();

    setPlayerAnimClass(s.t1[s.i1].hp <= 0 ? 'fnt' : '');
    setEnemyAnimClass(s.t2[s.i2].hp <= 0 ? 'fnt' : '');
    setMenuView('MAIN');
    updateDialogue(`P1 ${p1Name}의 차례! ${josa(s.t1[s.i1].nm, '은', '는')} 무엇을 할까?`);
  };

  const resolveMultiTurn = async (a1: MultiPendingAction, a2: MultiPendingAction) => {
    const sid = sessionRef.current;
    const s = snapRef.current;
    s.busy = true;
    s.p1Pending = null;
    syncUi();

    const p1FaintedFlags = { done: false };
    const p2FaintedFlags = { done: false };

    const handlePostHitFaint = async (
      attacker: Pokemon,
      attackerSlot: 1 | 2,
      defender: Pokemon,
      defenderSlot: 1 | 2
    ) => {
      if (sid !== sessionRef.current) return;
      await announceZygardeIfNeeded(sid);
      if (sid !== sessionRef.current) return;

      if (defender.hp <= 0 && !(defenderSlot === 1 ? p1FaintedFlags.done : p2FaintedFlags.done)) {
        if (defenderSlot === 1) p1FaintedFlags.done = true;
        else p2FaintedFlags.done = true;
        if (isForegroundSlot(defenderSlot)) setPlayerAnimClass('fnt');
        else setEnemyAnimClass('fnt');
        await say(`${getPlayerLabel(defenderSlot)}의 ${josa(defender.nm, '은', '는')} 쓰러졌다!`, 750, sid);
        if (sid !== sessionRef.current) return;
        await triggerKillTransform(attacker, attackerSlot, sid);
      }

      if (attacker.hp <= 0 && !(attackerSlot === 1 ? p1FaintedFlags.done : p2FaintedFlags.done)) {
        if (attackerSlot === 1) p1FaintedFlags.done = true;
        else p2FaintedFlags.done = true;
        if (isForegroundSlot(attackerSlot)) setPlayerAnimClass('fnt');
        else setEnemyAnimClass('fnt');
        await say(`${getPlayerLabel(attackerSlot)}의 ${josa(attacker.nm, '은', '는')} 쓰러졌다!`, 750, sid);
      }
    };

    // Phase 1: Switches & Bag items resolve before attacks
    const nonMoveSlots: Array<{ slot: 1 | 2; act: MultiPendingAction }> = [];
    if (a1.type !== 'MOVE') nonMoveSlots.push({ slot: 1, act: a1 });
    if (a2.type !== 'MOVE') nonMoveSlots.push({ slot: 2, act: a2 });

    // Faster active Pokémon switches/heals first if both non-move
    if (nonMoveSlots.length === 2) {
      if (getSpeed(getMon(2)) > getSpeed(getMon(1))) {
        nonMoveSlots.reverse();
      }
    }

    for (const entry of nonMoveSlots) {
      if (sid !== sessionRef.current) return;
      if (entry.act.type === 'SWITCH') {
        await performSwitchIn(entry.slot, entry.act.targetIndex, false, sid);
      } else if (entry.act.type === 'BAG') {
        await performBagItem(entry.slot, entry.act.item, sid);
      }
    }
    if (sid !== sessionRef.current) return;

    // Phase 2: Armed gimmicks activate before moves
    const moveEntries: Array<{
      slot: 1 | 2;
      moveIndex: number;
      armGimmick: boolean;
    }> = [];
    if (a1.type === 'MOVE' && getMon(1).hp > 0) {
      moveEntries.push({ slot: 1, moveIndex: a1.moveIndex, armGimmick: a1.armGimmick });
    }
    if (a2.type === 'MOVE' && getMon(2).hp > 0) {
      moveEntries.push({ slot: 2, moveIndex: a2.moveIndex, armGimmick: a2.armGimmick });
    }

    // Activate gimmicks for move users that armed them (in speed order)
    const gimmickUsers = moveEntries.filter((e) => e.armGimmick);
    if (gimmickUsers.length === 2 && getSpeed(getMon(2)) > getSpeed(getMon(1))) {
      gimmickUsers.reverse();
    }
    for (const gUser of gimmickUsers) {
      if (sid !== sessionRef.current) return;
      await evoForSlot(gUser.slot, getMon(gUser.slot), sid);
    }
    if (sid !== sessionRef.current) return;

    // Phase 3: Move Execution Order
    if (moveEntries.length === 1) {
      const only = moveEntries[0];
      const foeSlot: 1 | 2 = only.slot === 1 ? 2 : 1;
      const attacker = getMon(only.slot);
      const defender = getMon(foeSlot);
      if (attacker.hp > 0 && defender.hp > 0) {
        const mv = attacker.mv[only.moveIndex];
        await execAtk(attacker, defender, mv, only.slot, sid, {
          foeMoveCat: '변화',
          foeAlreadyMoved: true,
        });
        await handlePostHitFaint(attacker, only.slot, defender, foeSlot);
      }
    } else if (moveEntries.length === 2) {
      const m1 = getMon(1);
      const m2 = getMon(2);
      const mv1 = m1.mv[a1.type === 'MOVE' ? a1.moveIndex : 0];
      const mv2 = m2.mv[a2.type === 'MOVE' ? a2.moveIndex : 0];
      const pr1 = mv1.pr || 0;
      const pr2 = mv2.pr || 0;
      let p1First: boolean;
      if (pr1 !== pr2) {
        p1First = pr1 > pr2;
      } else {
        const sp1 = getSpeed(m1);
        const sp2 = getSpeed(m2);
        p1First = sp1 === sp2 ? Math.random() < 0.5 : sp1 > sp2;
      }

      const firstSlot: 1 | 2 = p1First ? 1 : 2;
      const secondSlot: 1 | 2 = p1First ? 2 : 1;
      const firstMon = getMon(firstSlot);
      const secondMon = getMon(secondSlot);
      const firstMv = p1First ? mv1 : mv2;
      const secondMv = p1First ? mv2 : mv1;

      if (firstMon.hp > 0 && secondMon.hp > 0) {
        const r = await execAtk(firstMon, secondMon, firstMv, firstSlot, sid, {
          foeMoveCat: secondMv.cat,
          foeAlreadyMoved: false,
        });
        await handlePostHitFaint(firstMon, firstSlot, secondMon, secondSlot);

        if (sid === sessionRef.current && firstMon.hp > 0 && secondMon.hp > 0) {
          if (r.fl) {
            secondMon.chargingMove = null;
            await say(`${getPlayerLabel(secondSlot)}의 ${josa(secondMon.nm, '은', '는')} 풀죽어서 움직일 수 없다!`, 650, sid);
          } else {
            await execAtk(secondMon, firstMon, secondMv, secondSlot, sid, {
              foeMoveCat: firstMv.cat,
              foeAlreadyMoved: true,
            });
            await handlePostHitFaint(secondMon, secondSlot, firstMon, firstSlot);
          }
        }
      }
    }

    if (sid !== sessionRef.current) return;

    // Phase 4: End of Turn (only if both active mons are alive on field, or apply to surviving ones)
    const cur1 = getMon(1);
    const cur2 = getMon(2);
    cur1.roosted = false;
    cur2.roosted = false;

    if (cur1.hp > 0) {
      await endTurnStatusForMon(cur1, cur2, 1, sid);
      if (cur1.hp <= 0 && !p1FaintedFlags.done) {
        p1FaintedFlags.done = true;
        if (isForegroundSlot(1)) setPlayerAnimClass('fnt');
        else setEnemyAnimClass('fnt');
        await say(`${getPlayerLabel(1)}의 ${josa(cur1.nm, '은', '는')} 쓰러졌다!`, 700, sid);
      }
    }
    if (cur2.hp > 0 && sid === sessionRef.current) {
      await endTurnStatusForMon(cur2, cur1, 2, sid);
      if (cur2.hp <= 0 && !p2FaintedFlags.done) {
        p2FaintedFlags.done = true;
        if (isForegroundSlot(2)) setPlayerAnimClass('fnt');
        else setEnemyAnimClass('fnt');
        await say(`${getPlayerLabel(2)}의 ${josa(cur2.nm, '은', '는')} 쓰러졌다!`, 700, sid);
      }
    }
    if (sid !== sessionRef.current) return;

    await announceZygardeIfNeeded(sid);
    if (sid !== sessionRef.current) return;

    for (const mon of [cur1, cur2]) {
      if (mon.hp > 0) {
        mon.turnsOnField = (mon.turnsOnField ?? 0) + 1;
        if (mon.taunt && mon.taunt > 0) {
          mon.taunt--;
          if (mon.taunt === 0) {
            await say(`${mon.nm}의 도발이 풀렸다!`, 480, sid);
          }
        }
      }
    }

    if (s.scr1.ls > 0) s.scr1.ls--;
    if (s.scr1.rf > 0) s.scr1.rf--;
    if (s.scr2.ls > 0) s.scr2.ls--;
    if (s.scr2.rf > 0) s.scr2.rf--;

    if (s.w) {
      s.w.t--;
      if (s.w.t <= 0) {
        const wt = s.w.type;
        s.w = null;
        syncUi();
        const weatherEndMsg =
          wt === 'HAIL'
            ? '싸라기눈이 그쳤다!'
            : wt === 'RAIN'
              ? '시작의 바다의 폭우가 잦아들었다!'
              : wt === 'SUN_EX'
                ? '끝의 대지의 강렬한 햇살이 잦아들었다!'
                : wt === 'DELTA'
                  ? '델타스트림의 난기류가 잦아들었다!'
                  : '햇살이 원래대로 돌아왔다!';
        await say(weatherEndMsg, 600, sid);
      } else {
        syncUi();
      }
    }

    await promptNextStateAfterAction(sid);
  };

  const commitPlayerAction = async (action: MultiPendingAction) => {
    const s = snapRef.current;
    if (s.busy || s.over) return;

    if (s.perspective === 1) {
      // Save P1's secret decision & flip immediately to P2!
      s.p1Pending = action;
      s.gArm1 = false;
      s.perspective = 2;
      syncUi();
      setPlayerAnimClass(s.t2[s.i2].hp <= 0 ? 'fnt' : '');
      setEnemyAnimClass(s.t1[s.i1].hp <= 0 ? 'fnt' : '');
      setMenuView('MAIN');
      updateDialogue(
        `P1 ${josa(p1Name, '이', '가')} 선택을 마쳤다! 바로 P2 ${p2Name}의 차례! ${josa(s.t2[s.i2].nm, '은', '는')} 무엇을 할까?`
      );
      return;
    }

    // perspective === 2 -> Both actions collected -> Resolve turn!
    const p1Act = s.p1Pending;
    if (!p1Act) return;
    s.gArm2 = false;
    await resolveMultiTurn(p1Act, action);
  };

  const handleUseMove = (moveIdx: number) => {
    const s = snapRef.current;
    if (s.busy || s.over) return;
    battleSound.uiMenu('MOVE');
    const armGimmick = s.perspective === 1 ? s.gArm1 : s.gArm2;
    void commitPlayerAction({ type: 'MOVE', moveIndex: moveIdx, armGimmick });
  };

  const handleSwitchPokemon = async (ni: number, forced: boolean) => {
    const s = snapRef.current;
    if ((s.busy && !forced) || s.over) return;
    battleSound.uiMenu('CONFIRM');

    if (forced) {
      const sid = sessionRef.current;
      const activeSlot = s.perspective;
      s.busy = true;
      if (activeSlot === 1) s.gArm1 = false;
      else s.gArm2 = false;
      syncUi();

      await performSwitchIn(activeSlot, ni, true, sid);
      if (sid !== sessionRef.current) return;

      // Remove this slot from forcedSwitchQueue & check next
      s.forcedSwitchQueue = s.forcedSwitchQueue.filter((x) => x !== activeSlot);
      await promptNextStateAfterAction(sid);
      return;
    }

    void commitPlayerAction({ type: 'SWITCH', targetIndex: ni });
  };

  const handleUseBag = async (item: 'hp' | 'fh') => {
    const s = snapRef.current;
    if (s.busy || s.over) return;
    const mon = getMon(s.perspective);
    if (item === 'hp' && mon.hp === mon.maxHp) {
      await say('이미 체력이 가득 차 있다!', 700);
      return;
    }
    if (item === 'fh' && !mon.sts && !mon.cf) {
      await say('상태이상에 걸려 있지 않다!', 700);
      return;
    }
    battleSound.uiMenu('CONFIRM');
    void commitPlayerAction({ type: 'BAG', item });
  };

  const handleTryRun = async () => {
    const s = snapRef.current;
    if (s.busy || s.over) return;
    battleSound.uiMenu('RUN');
    const sid = sessionRef.current;
    await say('안돼! 멀티 실전배틀에서는 도망칠 수 없다!', 750, sid);
    if (sid !== sessionRef.current) return;
    const curSlot = snapRef.current.perspective;
    const curName = curSlot === 1 ? p1Name : p2Name;
    updateDialogue(`P${curSlot} ${curName}의 차례! ${josa(getMon(curSlot).nm, '은', '는')} 무엇을 할까?`);
  };

  const handleToggleGimmick = () => {
    const s = snapRef.current;
    if (s.busy || s.over) return;
    const slot = s.perspective;
    const isUsed = slot === 1 ? s.gUsed1 : s.gUsed2;
    if (isUsed) return;
    const p = getMon(slot);
    const team = getTeam(slot);
    const hasFusionPartner = team.some((m) => m.id === 643 || m.id === 644);
    if (p.id === 646 && !p.kyuremForm && hasFusionPartner) {
      battleSound.uiMenu('GIMMICK', true);
      setFusionModal(true);
      return;
    }
    if (slot === 1) {
      const next = !s.gArm1;
      battleSound.uiMenu('GIMMICK', next);
      s.gArm1 = next;
    } else {
      const next = !s.gArm2;
      battleSound.uiMenu('GIMMICK', next);
      s.gArm2 = next;
    }
    syncUi();
  };

  const handleConfirmFusion = async (partner: 'RESHIRAM' | 'ZEKROM') => {
    setFusionModal(false);
    const s = snapRef.current;
    const slot = s.perspective;
    const isUsed = slot === 1 ? s.gUsed1 : s.gUsed2;
    if (s.busy || s.over || isUsed) return;

    const team = getTeam(slot);
    const p = getMon(slot);
    if (p.id !== 646 || p.kyuremForm) return;
    const hasPartner = team.some((m) =>
      partner === 'RESHIRAM' ? m.id === 643 : m.id === 644
    );
    if (!hasPartner) return;

    const sid = sessionRef.current;
    s.busy = true;
    if (slot === 1) {
      s.gArm1 = false;
      s.gUsed1 = true;
    } else {
      s.gArm2 = false;
      s.gUsed2 = true;
    }
    syncUi();

    if (partner === 'RESHIRAM') {
      if (slot === 1) s.gLbl1 = '화이트큐레무 합체';
      else s.gLbl2 = '화이트큐레무 합체';
      await say(
        `${getPlayerLabel(slot)}의 유전자쐐기가 공명한다! 큐레무와 레시라무가 하나가 된다!`,
        700,
        sid
      );
      await playEvoFx(
        slot,
        '#f97316',
        '#38bdf8',
        () => {
          p.id = 10023;
          p.sd = 'kyurem-white';
          p.nm = '화이트큐레무';
          p.kyuremForm = 'WHITE';
          p.sc = 1.56;
          p.dm = 'dot-f';
          p.maxHp += 120;
          p.hp += 120;
          p.st.atk = calcStat(120);
          p.st.def = calcStat(90);
          p.st.spa = calcStat(170);
          p.st.spd = calcStat(100);
          p.st.spe = calcStat(95);
          const glIdx = p.mv.findIndex((mv) => mv.name === '얼다세계');
          if (glIdx >= 0) p.mv[glIdx] = { ...MOVES.iceburn, cp: MOVES.iceburn.pp };
          const partnerIdx = team.findIndex((m) => m.id === 643);
          if (partnerIdx >= 0) {
            const [absorbed] = team.splice(partnerIdx, 1);
            p.fusedPartner = absorbed;
            if (slot === 1) s.i1 = team.indexOf(p);
            else s.i2 = team.indexOf(p);
          }
          syncUi();
        },
        sid,
        'FUSION'
      );
      if (sid !== sessionRef.current) return;
      await say('레시라무가 합체하여 화이트큐레무가 되었다!', 850, sid);
    } else {
      if (slot === 1) s.gLbl1 = '블랙큐레무 합체';
      else s.gLbl2 = '블랙큐레무 합체';
      await say(
        `${getPlayerLabel(slot)}의 유전자쐐기가 격렬하게 공명한다! 큐레무와 제크로무가 하나가 된다!`,
        700,
        sid
      );
      await playEvoFx(
        slot,
        '#6366f1',
        '#facc15',
        () => {
          p.id = 10022;
          p.sd = 'kyurem-black';
          p.nm = '블랙큐레무';
          p.kyuremForm = 'BLACK';
          p.sc = 1.56;
          p.dm = 'dot-f';
          p.maxHp += 120;
          p.hp += 120;
          p.st.atk = calcStat(170);
          p.st.def = calcStat(100);
          p.st.spa = calcStat(120);
          p.st.spd = calcStat(90);
          p.st.spe = calcStat(95);
          const glIdx = p.mv.findIndex((mv) => mv.name === '얼다세계');
          if (glIdx >= 0) p.mv[glIdx] = { ...MOVES.freezeshock, cp: MOVES.freezeshock.pp };
          const partnerIdx = team.findIndex((m) => m.id === 644);
          if (partnerIdx >= 0) {
            const [absorbed] = team.splice(partnerIdx, 1);
            p.fusedPartner = absorbed;
            if (slot === 1) s.i1 = team.indexOf(p);
            else s.i2 = team.indexOf(p);
          }
          syncUi();
        },
        sid,
        'FUSION'
      );
      if (sid !== sessionRef.current) return;
      await say('제크로무가 합체하여 블랙큐레무가 되었다!', 850, sid);
    }

    if (sid !== sessionRef.current) return;
    s.busy = false;
    syncUi();
    const curName = slot === 1 ? p1Name : p2Name;
    updateDialogue(`P${slot} ${curName}의 차례! ${josa(p.nm, '은', '는')} 무엇을 할까?`);
    setMenuView('FIGHT');
  };

  const handleSelectMenu = (view: MenuView) => {
    if (view === 'FIGHT') battleSound.uiMenu('FIGHT');
    else if (view === 'BAG') battleSound.uiMenu('BAG');
    else if (view === 'SWITCH') battleSound.uiMenu('SWITCH');
    else battleSound.uiMenu('BACK');
    if (view !== 'FIGHT') {
      if (snapRef.current.perspective === 1) snapRef.current.gArm1 = false;
      else snapRef.current.gArm2 = false;
      syncUi();
    }
    setMenuView(view);
  };

  const isP1View = snap.perspective === 1;
  const activeMon = isP1View ? snap.t1[snap.i1] : snap.t2[snap.i2];
  const oppMon = isP1View ? snap.t2[snap.i2] : snap.t1[snap.i1];
  const activeTeam = isP1View ? snap.t1 : snap.t2;
  const oppTeam = isP1View ? snap.t2 : snap.t1;
  const activeIdx = isP1View ? snap.i1 : snap.i2;
  const activeBag = isP1View ? snap.bag1 : snap.bag2;
  const activeGimmickUsed = isP1View ? snap.gUsed1 : snap.gUsed2;
  const activeGimmickLbl = isP1View ? snap.gLbl1 : snap.gLbl2;
  const activeGimmickArm = isP1View ? snap.gArm1 : snap.gArm2;
  const activeScreens = isP1View ? snap.scr1 : snap.scr2;
  const oppScreens = isP1View ? snap.scr2 : snap.scr1;
  const activeSr = isP1View ? snap.sr1 : snap.sr2;
  const oppSr = isP1View ? snap.sr2 : snap.sr1;
  const forcedSwitch =
    !snap.over && snap.forcedSwitchQueue.includes(snap.perspective);

  const multiArenaInfo: MultiArenaInfo = {
    perspectiveSlot: snap.perspective,
    perspectiveName: isP1View ? p1Name : p2Name,
    perspectiveChar: isP1View ? p1Char : p2Char,
    opponentName: isP1View ? p2Name : p1Name,
    opponentChar: isP1View ? p2Char : p1Char,
    p1Name,
    p1Char,
    p2Name,
    p2Char,
  };

  return (
    <main className="w-full max-w-[840px] bg-[#161b29] border-4 border-slate-700 rounded-[18px] shadow-[0_24px_60px_rgba(0,0,0,0.7)] overflow-hidden relative">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 bg-[#0f1422] border-b-2 border-[#2b334e] text-sm">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded bg-gradient-to-r from-sky-600 to-rose-600 text-white text-[11px] font-black shrink-0">
            멀티 실전배틀
          </span>
          <span className="font-black text-sky-300 truncate">{p1Name}</span>
          <span className="text-slate-500 text-xs font-black">VS</span>
          <span className="font-black text-rose-300 truncate">{p2Name}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {snap.w && (
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold text-white whitespace-nowrap ${
                snap.w.type === 'HAIL'
                  ? 'bg-[linear-gradient(90deg,#38bdf8,#0284c7)]'
                  : snap.w.type === 'RAIN'
                    ? 'bg-[linear-gradient(90deg,#2563eb,#1d4ed8)]'
                    : snap.w.type === 'DELTA'
                      ? 'bg-[linear-gradient(90deg,#10b981,#0f766e)]'
                      : snap.w.type === 'SUN_EX'
                        ? 'bg-[linear-gradient(90deg,#dc2626,#ea580c)]'
                        : 'bg-[linear-gradient(90deg,#f59e0b,#ef4444)]'
              }`}
            >
              {snap.w.type === 'HAIL'
                ? `🌨️ 싸라기눈 (${snap.w.t}턴)`
                : snap.w.type === 'RAIN'
                  ? `🌧️ 시작의바다 (${snap.w.t}턴)`
                  : snap.w.type === 'DELTA'
                    ? `🌪️ 델타스트림 (${snap.w.t}턴)`
                    : snap.w.type === 'SUN_EX'
                      ? `🌋 끝의대지 (${snap.w.t}턴)`
                      : `☀️ 쾌청 (${snap.w.t}턴)`}
            </span>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? '소리 켜기' : '음소거'}
            aria-label={muted ? '소리 켜기' : '음소거'}
            className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#2c3552] hover:bg-[#384366] text-slate-200 border border-[#495682] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              battleSound.click();
              onRerollDraft();
            }}
            className="flex items-center gap-1 bg-amber-600/85 hover:bg-amber-500 text-white border border-amber-400/60 rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-bold whitespace-nowrap"
          >
            <Dices className="w-3.5 h-3.5" />
            다시 뽑기
          </button>

          <button
            type="button"
            onClick={() => {
              battleSound.click();
              startBattleSession();
            }}
            className="flex items-center gap-1 bg-sky-700/85 hover:bg-sky-600 text-white border border-sky-400/60 rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-bold whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            재대결
          </button>

          <button
            type="button"
            onClick={() => {
              battleSound.click();
              onBackToSingle();
            }}
            className="bg-[#2c3552] hover:bg-[#384366] text-white border border-[#495682] rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-bold whitespace-nowrap"
          >
            싱글 모드
          </button>
        </div>
      </header>

      {/* Arena */}
      <BattleArena
        stage="CYNTHIA"
        weather={snap.w}
        playerMon={activeMon}
        enemyMon={oppMon}
        playerTeam={activeTeam}
        enemyTeam={oppTeam}
        arenaRef={arenaRef}
        snowCanvasRef={snowCanvasRef}
        fxCanvasRef={fxCanvasRef}
        fxOverlayRef={fxOverlayRef}
        playerWrapRef={playerWrapRef}
        enemyWrapRef={enemyWrapRef}
        arenaQuake={arenaQuake}
        hideEnemyHud={hideEnemyHud}
        hidePlayerHud={hidePlayerHud}
        playerAnimClass={playerAnimClass}
        enemyAnimClass={enemyAnimClass}
        intro={intro}
        playerScreens={activeScreens}
        enemyScreens={oppScreens}
        playerStealthRock={activeSr}
        enemyStealthRock={oppSr}
        multiInfo={multiArenaInfo}
      />

      {/* Controls */}
      <ControlPanel
        dialogue={dialogue}
        logs={logs}
        menuView={menuView}
        busy={snap.busy}
        over={snap.over}
        forcedSwitch={forcedSwitch}
        stage="CYNTHIA"
        playerMon={activeMon}
        playerTeam={activeTeam}
        playerIdx={activeIdx}
        bag={activeBag}
        gimmickUsed={activeGimmickUsed}
        gimmickLabel={activeGimmickLbl}
        gimmickArmed={activeGimmickArm}
        onSelectMenu={handleSelectMenu}
        onToggleGimmick={handleToggleGimmick}
        onUseMove={handleUseMove}
        onSwitchPokemon={handleSwitchPokemon}
        onUseBag={handleUseBag}
        onTryRun={handleTryRun}
        onRetryStage={() => startBattleSession()}
        onRestartAll={onRerollDraft}
        onPlayNewGamePlus={() => startBattleSession()}
        activeTurnBadge={
          !snap.over
            ? {
                slot: snap.perspective,
                name: isP1View ? p1Name : p2Name,
                character: isP1View ? p1Char : p2Char,
              }
            : undefined
        }
        multiVictory={
          snap.over && snap.winner
            ? {
                winnerSlot: snap.winner,
                winnerName: snap.winner === 1 ? p1Name : p2Name,
                onRerollDraft: () => {
                  battleSound.click();
                  onRerollDraft();
                },
                onRematchSameTeam: () => {
                  battleSound.click();
                  startBattleSession();
                },
                onBackToSingle: () => {
                  battleSound.click();
                  onBackToSingle();
                },
              }
            : undefined
        }
      />

      {/* Kyurem Fusion Modal */}
      {fusionModal && (
        <FusionModal
          hasReshiram={activeTeam.some((m) => m.id === 643)}
          hasZekrom={activeTeam.some((m) => m.id === 644)}
          onSelect={handleConfirmFusion}
          onCancel={() => setFusionModal(false)}
        />
      )}
    </main>
  );
};
