import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Swords } from 'lucide-react';
import { BattleArena, type IntroVisualState } from './components/BattleArena';
import { ControlPanel } from './components/ControlPanel';
import { FusionModal } from './components/FusionModal';
import { LegendaryDraftModal } from './components/LegendaryDraftModal';
import { LegendaryEncounterOverlay } from './components/LegendaryEncounterOverlay';
import { MultiBattleView } from './components/MultiBattleView';
import { MultiSetupFlow } from './components/MultiSetupFlow';
import { ReviveModal } from './components/ReviveModal';
import { SaveResumeModal } from './components/SaveResumeModal';
import {
  CH,
  MOVES,
  STAGES,
  TERA_THEME,
  calcHp,
  calcStat,
  createEnemyTeam,
  createHighLegendaryGroup,
  createPlayerTeam,
  createRandomLegendaryGroup,
  josa,
  resetTeamForBattle,
} from './data/pokemonData';
import type {
  BattleSnapshot,
  LegendaryDraftState,
  MenuView,
  Move,
  MultiPhase,
  MultiPlayerSetup,
  Pokemon,
  RevivePromptState,
  SavedGameData,
  SaveSlotId,
  SaveSlotMap,
  StatKey,
  StageId,
  StatusCondition,
} from './types/battle';
import {
  getElementCenter,
  runEvoFx,
  runMoveFx,
  startAmbientParticles,
} from './utils/canvasFx';
import {
  clearSaveSlot,
  hasAnySavedSlot,
  loadAllSaveSlots,
  loadAllSaveSlotsBackup,
  writeSaveSlot,
} from './utils/saveGame';
import { battleSound, type GimmickSfxKind } from './utils/sound';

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

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const stageMod = (s: number) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
const getSpeed = (m: Pokemon) =>
  m.st.spe * stageMod(m.stg.spe) * (m.sts === 'PAR' ? 0.5 : 1);

function createInitialSnapshot(
  stage: StageId,
  customTeam?: Pokemon[]
): BattleSnapshot {
  return {
    stage,
    pt: customTeam ? resetTeamForBattle(customTeam) : createPlayerTeam(),
    et: createEnemyTeam(stage),
    pi: 0,
    ei: 0,
    bag: { hp: 2, fh: 1 },
    gUsed: false,
    gLbl: '',
    gArm: false,
    w: null,
    eScr: { ls: 0, rf: 0 },
    pScr: { ls: 0, rf: 0 },
    eSr: false,
    pSr: false,
    busy: true,
    over: false,
    fs: false,
  };
}

export default function App() {
  const [snap, setSnap] = useState<BattleSnapshot>(() =>
    createInitialSnapshot('GREEN')
  );
  const snapRef = useRef<BattleSnapshot>(snap);

  const [, setRenderTick] = useState(0);
  const syncUi = useCallback(() => {
    setSnap({ ...snapRef.current });
    setRenderTick((t) => t + 1);
  }, []);

  const [dialogue, setDialogue] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [menuView, setMenuView] = useState<MenuView>('MAIN');
  const [muted, setMuted] = useState(false);
  const [encounterDraft, setEncounterDraft] = useState<LegendaryDraftState | null>(null);
  const [legendaryDraft, setLegendaryDraft] = useState<LegendaryDraftState | null>(null);
  const [revivePrompt, setRevivePrompt] = useState<RevivePromptState | null>(null);
  const [fusionModal, setFusionModal] = useState(false);
  const [saveSlots, setSaveSlots] = useState<SaveSlotMap>(() => loadAllSaveSlots());
  const hasSavedGame = hasAnySavedSlot(saveSlots);
  const [saveModal, setSaveModal] = useState<{
    mode: 'boot' | 'save' | 'load' | 'reset';
  } | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<SaveSlotId | null>(null);

  // Multi Real Battle (2P) state
  const [appMode, setAppMode] = useState<'SINGLE' | 'MULTI_SETUP' | 'MULTI_BATTLE'>('SINGLE');
  const [multiSetupKey, setMultiSetupKey] = useState(0);
  const [multiInitPhase, setMultiInitPhase] = useState<MultiPhase>('CHAR_P1');
  const [multiP1, setMultiP1] = useState<MultiPlayerSetup | undefined>(undefined);
  const [multiP2, setMultiP2] = useState<MultiPlayerSetup | undefined>(undefined);

  const encounterRef = useRef<LegendaryDraftState | null>(null);
  const legendaryDraftRef = useRef<LegendaryDraftState | null>(null);
  const reviveResolverRef = useRef<((indices: number[]) => void) | null>(null);
  const stageWonRef = useRef(false);
  const seenLowGroupsRef = useRef<number[]>([]);
  const seenHighGroupsRef = useRef<number[]>([]);
  const logsRef = useRef<string[]>([]);
  const dialogueRef = useRef<string>('');

  // Visual animation states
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

  // Cancellation token for async battle sequences
  const sessionRef = useRef(0);

  const pMon = () => snapRef.current.pt[snapRef.current.pi];
  const eMon = () => snapRef.current.et[snapRef.current.ei];

  const updateDialogue = useCallback((msg: string) => {
    dialogueRef.current = msg;
    setDialogue(msg);
  }, []);

  const addLog = useCallback((msg: string) => {
    setLogs((prev) => {
      const next = [...prev, msg];
      logsRef.current = next;
      return next;
    });
  }, []);

  const saveCurrentGameToSlot = useCallback(
    (slot: SaveSlotId, pendingDraftOverride?: LegendaryDraftState | null) => {
      const currentSnap = snapRef.current;
      const wonChampion =
        currentSnap.over &&
        currentSnap.stage === 'GIOVANNI' &&
        currentSnap.pt.some((m) => m.hp > 0);
      if (currentSnap.over && !wonChampion) return false;

      const pendingDraft =
        pendingDraftOverride !== undefined
          ? pendingDraftOverride
          : encounterRef.current ?? legendaryDraftRef.current;

      const ok = writeSaveSlot(slot, {
        version: 1,
        slot,
        savedAt: Date.now(),
        snap: currentSnap,
        dialogue: dialogueRef.current,
        logs: logsRef.current,
        seenLowGroups: seenLowGroupsRef.current,
        seenHighGroups: seenHighGroupsRef.current,
        pendingDraft,
      });
      if (ok) {
        setSaveSlots(loadAllSaveSlots());
      }
      return ok;
    },
    []
  );

  const say = useCallback(
    async (msg: string, delay = 800, sid?: number) => {
      if (sid !== undefined && sid !== sessionRef.current) return;
      updateDialogue(msg);
      addLog(msg);
      const isCharacterSpeech =
        /[:：]\s*["'“]|[(（](?:그린|레드|난천|N|비주기)\s*[:：]/.test(msg);
      const effectiveDelay = isCharacterSpeech ? Math.max(delay, 3200) : delay;
      await wait(effectiveDelay);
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

  const ballBurst = useCallback((isPlayer: boolean, col = '#fff') => {
    const ov = fxOverlayRef.current;
    const arenaEl = arenaRef.current;
    const wrap = isPlayer ? playerWrapRef.current : enemyWrapRef.current;
    if (ov && arenaEl && wrap) {
      const { x, y } = getElementCenter(arenaEl, wrap);
      ov.innerHTML = `<div class="fx-rng" style="left:${x}px;top:${y}px;border-color:${col}"></div><div class="fx-fl" style="background:rgba(255,255,255,.35)"></div>`;
    }
    if (isPlayer) {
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
      isPlayer: boolean,
      col1: string,
      col2: string,
      onTransform: () => void,
      sid: number,
      sfxKind: GimmickSfxKind = 'MEGA'
    ) => {
      if (sid !== sessionRef.current) return;
      const ov = fxOverlayRef.current;
      const arenaEl = arenaRef.current;
      const cv = fxCanvasRef.current;
      const wrap = isPlayer ? playerWrapRef.current : enemyWrapRef.current;
      const monId = isPlayer ? pMon().id : eMon().id;
      battleSound.playGimmickSfx(sfxKind, monId);

      if (isPlayer) setPlayerAnimClass('a-ev');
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
      if (isPlayer) setPlayerAnimClass('');
      else setEnemyAnimClass('');
      if (ov) ov.innerHTML = '';
    },
    [triggerQuake]
  );

  // Ambient particles loop
  useEffect(() => {
    if (appMode !== 'SINGLE') return;
    const cv = snowCanvasRef.current;
    if (!cv) return;
    return startAmbientParticles(cv, () => ({
      stage: snapRef.current.stage,
      weather: snapRef.current.w,
    }));
  }, [appMode]);

  const playIntro = useCallback(
    async (stage: StageId, sid: number) => {
      const meta = STAGES[stage];
      battleSound.playBgm(stage);
      setMenuView('MAIN');
      setHideEnemyHud(true);
      setHidePlayerHud(true);
      setEnemyAnimClass('fnt');
      setPlayerAnimClass('fnt');
      setIntro({ show: true, open: false, flashGo: false, barPhase: 'idle' });

      const chalMsg = `${josa(meta.trainerName, '이', '가')} 승부를 걸어왔다!`;
      updateDialogue(chalMsg);
      addLog(chalMsg);

      await wait(120);
      if (sid !== sessionRef.current) return;
      setIntro((prev) => ({ ...prev, flashGo: true }));

      await wait(500);
      if (sid !== sessionRef.current) return;
      setIntro((prev) => ({ ...prev, barPhase: 'in' }));

      await wait(3450);
      if (sid !== sessionRef.current) return;
      setIntro((prev) => ({ ...prev, barPhase: 'out' }));

      await wait(240);
      if (sid !== sessionRef.current) return;
      setIntro((prev) => ({ ...prev, open: true }));

      await wait(480);
      if (sid !== sessionRef.current) return;

      setHideEnemyHud(false);
      ballBurst(false, '#ef4444');
      await say(
        `${josa(meta.trainerName, '은', '는')} ${josa(meta.leadName, '을', '를')} 내보냈다!`,
        650,
        sid
      );
      if (sid !== sessionRef.current) return;

      setHidePlayerHud(false);
      ballBurst(true, '#38bdf8');
      await say(`가랏! ${pMon().nm}!`, 600, sid);
      if (sid !== sessionRef.current) return;

      setIntro({ show: false, open: false, flashGo: false, barPhase: 'idle' });
      snapRef.current.busy = false;
      syncUi();
      updateDialogue(`${josa(pMon().nm, '은', '는')} 무엇을 할까?`);
      setMenuView('MAIN');
    },
    [addLog, ballBurst, say, syncUi, updateDialogue]
  );

  const launchStage = useCallback(
    async (
      stage: StageId,
      options: {
        clearLog?: boolean;
        announceReset?: boolean;
        preserveTeam?: boolean;
        overrideTeam?: Pokemon[];
      } = {}
    ) => {
      const {
        clearLog = false,
        announceReset = false,
        preserveTeam = false,
        overrideTeam,
      } = options;
      const sid = ++sessionRef.current;
      encounterRef.current = null;
      legendaryDraftRef.current = null;
      stageWonRef.current = false;
      if (reviveResolverRef.current) {
        reviveResolverRef.current([]);
        reviveResolverRef.current = null;
      }
      setRevivePrompt(null);
      setFusionModal(false);
      setEncounterDraft(null);
      setLegendaryDraft(null);
      setSaveModal(null);
      if (clearLog) {
        logsRef.current = [];
        setLogs([]);
        seenLowGroupsRef.current = [];
        seenHighGroupsRef.current = [];
      }
      if (announceReset) {
        await say('내 포켓몬 6마리의 체력과 기믹이 모두 초기화되었다!', 850, sid);
        if (sid !== sessionRef.current) return;
      }
      if (fxOverlayRef.current) fxOverlayRef.current.innerHTML = '';
      const nextTeam = overrideTeam
        ? overrideTeam
        : preserveTeam
          ? snapRef.current.pt
          : undefined;
      snapRef.current = createInitialSnapshot(stage, nextTeam);
      syncUi();
      await playIntro(stage, sid);
    },
    [playIntro, say, syncUi]
  );

  const restoreSavedGame = useCallback(
    (saved: SavedGameData) => {
      sessionRef.current++;
      if (reviveResolverRef.current) {
        reviveResolverRef.current([]);
        reviveResolverRef.current = null;
      }
      if (fxOverlayRef.current) fxOverlayRef.current.innerHTML = '';

      const restoredSnap: BattleSnapshot = JSON.parse(JSON.stringify(saved.snap));
      restoredSnap.busy = false;
      restoredSnap.gArm = false;
      restoredSnap.pScr = restoredSnap.pScr || { ls: 0, rf: 0 };
      restoredSnap.eScr = restoredSnap.eScr || { ls: 0, rf: 0 };
      restoredSnap.pSr = Boolean(restoredSnap.pSr);
      restoredSnap.eSr = Boolean(restoredSnap.eSr);
      restoredSnap.pt.forEach((mon) => {
        if ((mon.gk as unknown as string) === 'ZYGARDE100') {
          mon.gk = 0;
          mon.swarmChange = true;
        }
      });
      const activePRaw = restoredSnap.pt[restoredSnap.pi];
      if (!restoredSnap.over && (!activePRaw || activePRaw.hp <= 0)) {
        if (!restoredSnap.pt.some((m) => m.hp > 0)) {
          restoredSnap.over = true;
        } else {
          restoredSnap.fs = true;
        }
      }
      snapRef.current = restoredSnap;
      setSnap(restoredSnap);
      setFusionModal(false);

      seenLowGroupsRef.current = [...(saved.seenLowGroups || [])];
      seenHighGroupsRef.current = [...(saved.seenHighGroups || [])];

      const restoredLogs = [...(saved.logs || [])];
      logsRef.current = restoredLogs;
      setLogs(restoredLogs);

      const activeP = restoredSnap.pt[restoredSnap.pi];
      const activeE = restoredSnap.et[restoredSnap.ei];

      setArenaQuake(false);
      setIntro({ show: false, open: false, flashGo: false, barPhase: 'idle' });
      setHideEnemyHud(false);
      setHidePlayerHud(false);
      setPlayerAnimClass(activeP && activeP.hp <= 0 ? 'fnt' : '');
      setEnemyAnimClass(activeE && activeE.hp <= 0 ? 'fnt' : '');
      setRevivePrompt(null);
      setSaveModal(null);

      if (saved.pendingDraft) {
        battleSound.playBgm('VICTORY');
        stageWonRef.current = true;
        encounterRef.current = null;
        setEncounterDraft(null);
        legendaryDraftRef.current = saved.pendingDraft;
        setLegendaryDraft(saved.pendingDraft);
        updateDialogue('전설의 포켓몬 선택을 이어갑니다!');
        setMenuView('MAIN');
        return;
      }

      stageWonRef.current = false;
      encounterRef.current = null;
      legendaryDraftRef.current = null;
      setEncounterDraft(null);
      setLegendaryDraft(null);

      const wonChampion =
        restoredSnap.over &&
        restoredSnap.stage === 'GIOVANNI' &&
        restoredSnap.pt.some((m) => m.hp > 0);

      if (!restoredSnap.over) {
        const isMmyPhase =
          restoredSnap.stage === 'GIOVANNI' &&
          (activeE?.mMY === 1 || restoredSnap.et.some((m) => m.mMY === 1 && m.hp > 0));
        battleSound.playBgm(isMmyPhase ? 'GIOVANNI_MMY' : restoredSnap.stage);
      } else if (wonChampion) {
        battleSound.playBgm('VICTORY');
      } else {
        battleSound.stopBgm(true);
      }

      const nextDialogue =
        saved.dialogue ||
        (restoredSnap.fs
          ? '다음 포켓몬을 선택하세요!'
          : restoredSnap.over
            ? '🏆 챔피언 결전 기록을 불러왔습니다!'
            : `${josa(activeP.nm, '은', '는')} 무엇을 할까?`);
      updateDialogue(nextDialogue);
      setMenuView(restoredSnap.fs ? 'SWITCH' : 'MAIN');
    },
    [updateDialogue]
  );

  useEffect(() => {
    let cancelled = false;
    const slots = loadAllSaveSlots();
    if (hasAnySavedSlot(slots)) {
      setSaveSlots(slots);
      setIntro({ show: false, open: false, flashGo: false, barPhase: 'idle' });
      setSaveModal({ mode: 'boot' });
    } else {
      void loadAllSaveSlotsBackup().then((backup) => {
        if (cancelled) return;
        if (hasAnySavedSlot(backup)) {
          setSaveSlots(backup);
          setIntro({ show: false, open: false, flashGo: false, barPhase: 'idle' });
          setSaveModal({ mode: 'boot' });
        } else {
          launchStage('GREEN', { clearLog: true });
        }
      });
    }
    return () => {
      cancelled = true;
      sessionRef.current++;
      battleSound.stopBgm(true);
    };
  }, [launchStage]);

  const calcEff = (m: Move, d: Pokemon): number => {
    const types = d.roosted ? d.tp.filter((t) => t !== '비행') : d.tp;
    if (types.length === 0) return 1;
    return types.reduce((acc, t) => {
      let mult = m.freezeDry && t === '물' ? 2 : (CH[m.type]?.[t] ?? 1);
      if (m.hitFly && t === '비행' && mult === 0) {
        mult = 1;
      }
      if (snapRef.current.w?.type === 'DELTA' && t === '비행' && mult > 1) {
        mult = 1;
      }
      return acc * mult;
    }, 1);
  };

  const dmgCalc = (a: Pokemon, d: Pokemon, m: Move, isP: boolean) => {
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
    const defScreens = isP
      ? snapRef.current.eScr
      : (snapRef.current.pScr ?? { ls: 0, rf: 0 });
    if (!cr) {
      if (!ph && defScreens.ls > 0) dmg = Math.floor(dmg * 0.5);
      if (ph && defScreens.rf > 0) dmg = Math.floor(dmg * 0.5);
    }
    const msHit = d.ms && d.hp === d.maxHp && ef > 0;
    if (msHit) dmg = Math.floor(dmg * 0.5);
    if (ef > 0 && dmg < 1) dmg = 1;
    return { dmg, ef, cr, msHit };
  };

  const aiMove = (): Move => {
    const e = eMon();
    const p = pMon();
    if (e.chargingMove) {
      const charged = e.mv.find((m) => m.name === e.chargingMove && m.cp > 0);
      if (charged) return charged;
    }
    const rawValid = e.mv.filter((m) => m.cp > 0);
    const v =
      e.taunt && e.taunt > 0
        ? rawValid.filter((m) => m.cat !== '변화')
        : rawValid;
    const pool = v.length > 0 ? v : rawValid;
    let best = pool[0];
    let bs = -1;
    for (const m of pool) {
      let s = 10;
      if (m.hl) s = e.hp >= e.maxHp ? 0 : e.hp < e.maxHp * 0.5 ? 140 : 4;
      else if (m.aurora)
        s =
          snapRef.current.w?.type === 'HAIL' &&
          (snapRef.current.eScr.ls <= 0 || snapRef.current.eScr.rf <= 0)
            ? 88
            : 0;
      else if (m.w) {
        const curW = snapRef.current.w?.type;
        s = curW === m.w || curW === 'SUN_EX' || curW === 'RAIN' || curW === 'DELTA' ? 0 : 78;
      } else if (m.scr)
        s = (m.scr === 'LS' ? snapRef.current.eScr.ls : snapRef.current.eScr.rf) > 0 ? 0 : 78;
      else if (m.sr)
        s = snapRef.current.pSr
          ? 0
          : snapRef.current.pt.filter((mon) => mon.hp > 0).length > 1
            ? 86
            : 12;
      else if (m.taunt)
        s =
          p.taunt && p.taunt > 0
            ? 0
            : p.mv.some((pm) => pm.cat === '변화')
              ? 76
              : 6;
      else if (m.haze)
        s =
          p.stg.atk + p.stg.spa + p.stg.spe >= 2 && e.stg.atk + e.stg.spa <= 0
            ? 94
            : 0;
      else if (m.dn) s = p.stg.spd > -3 ? 68 : 4;
      else if (m.inf) {
        const immune =
          Boolean(p.sts) ||
          (m.inf === 'BRN' && p.tp.includes('불꽃')) ||
          (m.inf === 'PAR' && (p.tp.includes('전기') || p.tp.includes('땅'))) ||
          ((m.inf === 'PSN' || m.inf === 'TOX') &&
            (p.tp.includes('독') || p.tp.includes('강철'))) ||
          (m.name === '수면가루' && p.tp.includes('풀'));
        s = immune ? 0 : m.inf === 'SLP' ? 84 : 74;
      } else if (m.cf) s = p.cf ? 0 : 66;
      else if (m.seed) s = p.seed || p.tp.includes('풀') ? 0 : 74;
      else if (m.curse)
        s = e.tp.includes('고스트')
          ? p.cursed || e.hp <= Math.floor(e.maxHp / 2)
            ? 0
            : 76
          : e.hp > e.maxHp * 0.5 && e.stg.atk < 3
            ? 74
            : 4;
      else if (m.cat === '변화')
        s = e.hp > e.maxHp * 0.52 && e.stg.atk < 2 && e.stg.spa < 2 ? 74 : 4;
      else {
        const { dmg, ef } = dmgCalc(e, p, m, false);
        const wType = snapRef.current.w?.type;
        const ea =
          (wType === 'SUN' || wType === 'SUN_EX') && (m.name === '번개' || m.name === '폭풍')
            ? 50
            : wType === 'RAIN' && (m.name === '번개' || m.name === '폭풍')
              ? 100
              : wType === 'HAIL' && m.name === '눈보라'
                ? 100
                : m.acc;
        s = dmg * (Math.min(100, ea) / 100);
        if (m.mh || m.h2) s *= 2.2;
        if (m.solar && wType !== 'SUN' && wType !== 'SUN_EX') s *= 0.55;
        if (m.fakeOut) s = (e.turnsOnField ?? 0) === 0 && ef > 0 ? s + 95 : 0;
        if (m.suckerPunch && p.hp > dmg * 1.35) s *= 0.72;
        if (
          ef === 0 ||
          (p.lr && m.type === '전기') ||
          (wType === 'RAIN' && m.type === '불꽃') ||
          (wType === 'SUN_EX' && m.type === '물')
        ) {
          s = 0;
        }
        if (m.pr && p.hp <= dmg * 1.2 && (!m.fakeOut || (e.turnsOnField ?? 0) === 0)) {
          s += 150;
        }
      }
      s += Math.random() * 12;
      if (s > bs) {
        bs = s;
        best = m;
      }
    }
    return best;
  };

  const applyStealthRock = async (m: Pokemon, sid: number) => {
    if (m.hp <= 0 || sid !== sessionRef.current) return;
    const eff = m.tp.reduce((acc, t) => acc * (CH['바위']?.[t] ?? 1), 1);
    const dmg = Math.max(1, Math.floor((m.maxHp * eff) / 8));
    m.hp = Math.max(0, m.hp - dmg);
    battleSound.hit(eff >= 2 ? 2 : eff < 1 ? 0.5 : 1);
    syncUi();
    await say(`${m.nm}에게 뾰족한 바위가 박혔다!`, 700, sid);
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

  const evoEnemy = async (m: Pokemon, sid: number) => {
    if (m.cMB) {
      m.cMB = false;
      m.mB = 1;
      await say('그린의 거북왕나이트가 파랗게 빛난다!', 700, sid);
      await playEvoFx(
        false,
        '#38bdf8',
        '#0284c7',
        () => {
          m.id = 10036;
          m.sd = 'blastoise-mega';
          m.nm = '메가거북왕';
          m.ml = 1;
          m.sc = 1.14;
          m.st.atk = calcStat(103);
          m.st.def = calcStat(120);
          m.st.spa = calcStat(135);
          m.st.spd = calcStat(115);
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('그린의 거북왕은 메가거북왕으로 메가진화했다! (특성 메가런처!)', 900, sid);
    }
    if (m.cMX) {
      m.cMX = false;
      m.mX = 1;
      await say('상대 리자몽의 리자몽나이트X가 격렬하게 빛난다!', 700, sid);
      await playEvoFx(
        false,
        '#38bdf8',
        '#ec4899',
        () => {
          m.id = 10034;
          m.sd = 'charizard-megax';
          m.nm = '메가리자몽X';
          m.tp = ['불꽃', '드래곤'];
          m.tc = 1;
          m.sc = 1.18;
          m.st.atk = calcStat(130);
          m.st.def = calcStat(111);
          m.st.spa = calcStat(130);
          m.st.spe = calcStat(100);
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('상대의 리자몽은 메가리자몽X로 메가진화했다!', 900, sid);
    }
    if (m.cMG) {
      m.cMG = false;
      m.mG = 1;
      await say('난천의 한카리아스나이트가 찬란하게 빛난다!', 700, sid);
      await playEvoFx(
        false,
        '#c084fc',
        '#ef4444',
        () => {
          m.id = 10058;
          m.sd = 'garchomp-mega';
          m.nm = '메가한카리아스';
          m.sc = 1.18;
          m.st.atk = calcStat(170);
          m.st.def = calcStat(115);
          m.st.spa = calcStat(120);
          m.st.spd = calcStat(95);
          m.st.spe = calcStat(92);
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('난천의 한카리아스는 메가한카리아스로 메가진화했다!', 900, sid);
    }
    if (m.cMMX) {
      m.cMMX = false;
      await say('비주기의 키스톤과 뮤츠나이트X가 검붉은 빛으로 공명한다!', 750, sid);
      await playEvoFx(
        false,
        '#6366f1',
        '#a855f7',
        () => {
          m.id = 10043;
          m.sd = 'mewtwo-megax';
          m.nm = '메가뮤츠 X';
          m.tp = ['에스퍼', '격투'];
          m.mMX = 1;
          m.sc = 1.53;
          m.dm = 'dot-n';
          m.st.atk = calcStat(190);
          m.st.def = calcStat(100);
          m.st.spa = calcStat(154);
          m.st.spd = calcStat(100);
          m.st.spe = calcStat(130);
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('비주기의 뮤츠는 메가뮤츠 X로 메가진화했다!', 900, sid);
    }
    if (m.cTZ || m.cTR) {
      const teraType = m.tt || (m.cTR ? '불꽃' : '전기');
      const teraTheme = TERA_THEME[teraType];
      m.cTZ = false;
      m.cTR = false;
      await say(`N의 테라스탈오브가 빛난다! ${m.nm}에게 테라스탈 에너지가 모인다!`, 700, sid);
      await playEvoFx(
        false,
        teraTheme.primary,
        teraTheme.secondary,
        () => {
          m.tera = 1;
          if (m.tt) m.tp = [m.tt];
          syncUi();
        },
        sid,
        'TERA'
      );
      await say(
        `${josa(m.nm, '은', '는')} ${teraType} 타입으로 테라스탈했다! (${teraType} 기술 자속 2.0배!)`,
        900,
        sid
      );
    }
  };

  const transformZygarde100 = async (p: Pokemon, sid: number) => {
    if (p.zygarde100) return;
    p.zygarde100 = true;
    await say(
      '지가르데의 특성 스웜체인지 발동! 수많은 셀이 모여든다!',
      700,
      sid
    );
    await playEvoFx(
      true,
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
    await say('지가르데는 퍼펙트 지가르데(100%폼)로 변신했다!', 900, sid);
  };

  const evoPlayer = async (p: Pokemon, sid: number) => {
    if (snapRef.current.gUsed) return;
    if (p.gk === 'TERA' && p.tt) {
      const teraTheme = TERA_THEME[p.tt];
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = `${p.nm} ${p.tt} 테라스탈`;
      await say(
        `테라스탈오브가 눈부시게 빛난다! ${p.nm}에게 테라스탈의 힘이 모인다!`,
        700,
        sid
      );
      await playEvoFx(
        true,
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
      await say(`${josa(p.nm, '은', '는')} ${p.tt} 타입으로 테라스탈했다! (자속 2.0배!)`, 900, sid);
    } else if (p.gk === 'BOND') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '지우개굴닌자 유대변화';
      p.ash = 1;
      await say('개굴닌자와 트레이너의 유대가 강하게 공명한다!', 700, sid);
      await playEvoFx(
        true,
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
          const s = p.mv.find((x) => x.name === '물수리검');
          if (s) {
            s.power = 20;
            s.ash = 1;
          }
          syncUi();
        },
        sid,
        'BOND'
      );
      await say('개굴닌자는 지우개굴닌자로 변신했다! (물수리검 강화!)', 900, sid);
    } else if (p.gk === 'MY') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '메가리자몽Y 메가진화';
      p.mY = 1;
      await say('내 리자몽의 리자몽나이트Y가 뜨겁게 빛난다!', 700, sid);
      await playEvoFx(
        true,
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
          snapRef.current.w = { type: 'SUN', t: 5 };
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('리자몽은 메가리자몽Y로 메가진화했다! (특성 가뭄: 쾌청!)', 900, sid);
    } else if (p.gk === 'MD') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '메가망나뇽 메가진화';
      p.mD = 1;
      await say('내 망나뇽의 망나뇽나이트가 눈부시게 빛난다!', 700, sid);
      await playEvoFx(
        true,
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
      await say('망나뇽은 메가망나뇽으로 메가진화했다! (멀티스케일 유지!)', 900, sid);
    } else if (p.gk === 'MS') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '메가나무킹 메가진화';
      p.mS = 1;
      await say('내 나무킹의 나무킹나이트가 눈부시게 빛난다!', 700, sid);
      await playEvoFx(
        true,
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
      await say('나무킹은 메가나무킹으로 메가진화했다! (풀·드래곤 / 피뢰침!)', 900, sid);
    } else if (p.gk === 'PKYOGRE') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '원시가이오가 원시회귀';
      p.primal = true;
      await say('쪽빛구슬이 눈부시게 빛난다! 가이오가에게 고대의 에너지가 흘러든다!', 700, sid);
      await playEvoFx(
        true,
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
          snapRef.current.w = { type: 'RAIN', t: 5 };
          syncUi();
        },
        sid,
        'PRIMAL'
      );
      await say('가이오가는 원시가이오가로 원시회귀했다! (특성 시작의바다 발동!)', 900, sid);
    } else if (p.gk === 'PGROUDON') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '원시그란돈 원시회귀';
      p.primal = true;
      await say('주홍구슬이 작열한다! 그란돈에게 태고의 대지 에너지가 솟구친다!', 700, sid);
      await playEvoFx(
        true,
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
          snapRef.current.w = { type: 'SUN_EX', t: 5 };
          syncUi();
        },
        sid,
        'PRIMAL'
      );
      await say('그란돈은 원시그란돈으로 원시회귀했다! (땅·불꽃 / 특성 끝의대지!)', 900, sid);
    } else if (p.gk === 'MRAY') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '메가레쿠쟈 메가진화';
      p.mRay = true;
      await say('트레이너의 염원이 레쿠쟈에게 닿아 천공의 힘이 해방된다!', 700, sid);
      await playEvoFx(
        true,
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
          snapRef.current.w = { type: 'DELTA', t: 5 };
          syncUi();
        },
        sid,
        'MEGA'
      );
      await say('레쿠쟈는 메가레쿠쟈로 메가진화했다! (특성 델타스트림 발동!)', 900, sid);
    } else if (p.gk === 'MLATIAS') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '메가라티아스 메가진화';
      p.mLati = true;
      await say('라티아스나이트가 신비롭게 빛난다!', 700, sid);
      await playEvoFx(
        true,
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
      await say('라티아스는 메가라티아스로 메가진화했다!', 900, sid);
    } else if (p.gk === 'MLATIOS') {
      snapRef.current.gUsed = true;
      snapRef.current.gLbl = '메가라티오스 메가진화';
      p.mLati = true;
      await say('라티오스나이트가 날카롭게 빛난다!', 700, sid);
      await playEvoFx(
        true,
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
      await say('라티오스는 메가라티오스로 메가진화했다!', 900, sid);
    }
  };

  const execAtk = async (
    a: Pokemon,
    d: Pokemon,
    m: Move,
    isP: boolean,
    sid: number,
    options?: { foeMoveCat?: Move['cat']; foeAlreadyMoved?: boolean }
  ): Promise<{ fl: number }> => {
    if (a.hp <= 0 || snapRef.current.over || sid !== sessionRef.current) return { fl: 0 };

    if (a.sts === 'SLP') {
      a.slp--;
      if (a.slp > 0) {
        a.chargingMove = null;
        await say(`${josa(a.nm, '은', '는')} 쿨쿨 잠들어 있다!`, 800, sid);
        return { fl: 0 };
      }
      a.sts = 0;
      syncUi();
      await say(`${josa(a.nm, '은', '는')} 눈을 떴다!`, 700, sid);
    }

    if (a.sts === 'FRZ') {
      if (Math.random() < 0.2 || m.type === '불꽃') {
        a.sts = 0;
        syncUi();
        await say(`${a.nm}의 얼음이 녹았다!`, 700, sid);
      } else {
        a.chargingMove = null;
        await say(`${josa(a.nm, '은', '는')} 얼어붙어서 움직일 수 없다!`, 800, sid);
        return { fl: 0 };
      }
    }

    if (a.sts === 'PAR' && Math.random() < 0.25) {
      a.chargingMove = null;
      await say(`${josa(a.nm, '은', '는')} 몸이 저려서 움직일 수 없다!`, 800, sid);
      return { fl: 0 };
    }

    if (a.cf > 0) {
      a.cf--;
      if (!a.cf) {
        await say(`${a.nm}의 혼란이 풀렸다!`, 700, sid);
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
      await say(`${josa(a.nm, '은', '는')} 도발에 걸려 ${josa(m.name, '을', '를')} 쓸 수 없다!`, 700, sid);
      return { fl: 0 };
    }

    const wTypeNow = snapRef.current.w?.type;
    if (m.solar && wTypeNow !== 'SUN' && wTypeNow !== 'SUN_EX' && a.chargingMove !== m.name) {
      a.chargingMove = m.name;
      battleSound.powerUp();
      syncUi();
      await say(`${isP ? '' : '상대 '}${josa(a.nm, '은', '는')} 빛을 모으기 시작했다!`, 750, sid);
      return { fl: 0 };
    }
    a.chargingMove = null;

    m.cp = Math.max(0, m.cp - 1);
    syncUi();
    await say(`${isP ? '' : '상대 '}${a.nm}의 ${m.name}!`, 480, sid);
    if (sid !== sessionRef.current) return { fl: 0 };

    if (m.fakeOut && (a.turnsOnField ?? 0) > 0) {
      battleSound.statusMove('FAIL');
      await say('하지만 실패했다! (나온 첫 턴에만 사용할 수 있다)', 750, sid);
      return { fl: 0 };
    }

    if (m.suckerPunch && (options?.foeAlreadyMoved || options?.foeMoveCat === '변화')) {
      battleSound.statusMove('FAIL');
      await say('하지만 실패했다!', 700, sid);
      return { fl: 0 };
    }

    const arenaEl = arenaRef.current;
    const fxCv = fxCanvasRef.current;
    const aw = isP ? playerWrapRef.current : enemyWrapRef.current;
    const dw = isP ? enemyWrapRef.current : playerWrapRef.current;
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
          await say('하지만 실패했다!', 700, sid);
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
        const myScr = isP ? (snapRef.current.pScr ??= { ls: 0, rf: 0 }) : snapRef.current.eScr;
        if (snapRef.current.w?.type !== 'HAIL' || (myScr.ls > 0 && myScr.rf > 0)) {
          battleSound.statusMove('FAIL');
          await say('하지만 실패했다! (싸라기눈이 내릴 때만 쓸 수 있다)', 750, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        battleSound.statusMove('SCREEN');
        myScr.ls = 5;
        myScr.rf = 5;
        syncUi();
        await say(
          `오로라베일로 ${isP ? '내' : '상대'} 필드의 물리·특수 방어가 모두 강해졌다!`,
          650,
          sid
        );
        return { fl: 0 };
      }
      if (m.scr) {
        const myScr = isP ? (snapRef.current.pScr ??= { ls: 0, rf: 0 }) : snapRef.current.eScr;
        if ((m.scr === 'LS' && myScr.ls > 0) || (m.scr === 'RF' && myScr.rf > 0)) {
          battleSound.statusMove('FAIL');
          await say('이미 장막 효과가 지속되고 있다!', 700, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        battleSound.statusMove('SCREEN');
        if (m.scr === 'LS') {
          myScr.ls = 5;
          syncUi();
          await say(`빛의장막으로 ${isP ? '내' : '상대'} 필드의 특수 방어가 강해졌다!`, 600, sid);
        } else {
          myScr.rf = 5;
          syncUi();
          await say(`리플렉터로 ${isP ? '내' : '상대'} 필드의 물리 방어가 강해졌다!`, 600, sid);
        }
        return { fl: 0 };
      }
      if (m.sr) {
        const alreadySet = isP ? snapRef.current.eSr : snapRef.current.pSr;
        if (alreadySet) {
          battleSound.statusMove('FAIL');
          await say('이미 뾰족한 바위가 펼쳐져 있다!', 700, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        battleSound.statusMove('ROCK');
        if (isP) snapRef.current.eSr = true;
        else snapRef.current.pSr = true;
        syncUi();
        await say(`${isP ? '상대' : '내'} 진영 주위에 뾰족한 바위가 떠다니기 시작했다!`, 650, sid);
        return { fl: 0 };
      }
      if (m.taunt) {
        if (d.taunt && d.taunt > 0) {
          battleSound.statusMove('FAIL');
          await say('이미 도발에 걸려 있다!', 700, sid);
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
          await say('그러나 빗나갔다!', 700, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        for (const [k, v] of Object.entries(m.dn) as Array<[StatKey, number]>) {
          if (d.stg[k] <= -6) {
            battleSound.statusMove('FAIL');
            await say(`${d.nm}의 ${josa(STAT_KO[k], '은', '는')} 더 이상 떨어지지 않는다!`, 600, sid);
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
          await say(`${a.nm}의 체력은 이미 가득 차 있다!`, 700, sid);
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
              : `${a.nm}의 체력이 회복되었다!${
                  m.roost && a.tp.includes('비행') ? ' (이 턴 동안 비행 타입 해제!)' : ''
                }`,
          650,
          sid
        );
        return { fl: 0 };
      }
      if (m.inf) {
        const effAcc = m.inf === 'TOX' && a.tp.includes('독') ? 999 : m.acc;
        if (effAcc < 999 && Math.random() * 100 > effAcc) {
          battleSound.statusMove('FAIL');
          await say(`그러나 ${a.nm}의 공격은 빗나갔다!`, 700, sid);
          return { fl: 0 };
        }
        if (m.name === '수면가루' && d.tp.includes('풀')) {
          battleSound.statusMove('FAIL');
          await say(`풀 타입인 ${d.nm}에게는 가루가 통하지 않는다!`, 700, sid);
          return { fl: 0 };
        }
        if (m.inf === 'PAR' && d.lr) {
          await runFxSafe();
          if (d.stg.spa >= 6) {
            battleSound.statusMove('FAIL');
            await say(`${d.nm}의 피뢰침! 하지만 특수공격은 더 이상 오르지 않는다!`, 700, sid);
          } else {
            d.stg.spa = Math.min(6, d.stg.spa + 1);
            battleSound.statStage(true);
            syncUi();
            await say(`${d.nm}의 피뢰침으로 특수공격이 올랐다!`, 700, sid);
          }
          return { fl: 0 };
        }
        if (m.inf === 'PAR' && d.tp.includes('땅')) {
          battleSound.statusMove('FAIL');
          await say(`${d.nm}에게는 효과가 없는 것 같다...`, 700, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        if (d.sts !== 0) {
          battleSound.statusMove('FAIL');
          await say(`${josa(d.nm, '은', '는')} 이미 상태이상 상태다!`, 700, sid);
        } else if (!(await infSt(d, m.inf, sid))) {
          battleSound.statusMove('FAIL');
          await say(`${d.nm}에게는 효과가 없었다...`, 700, sid);
        }
        return { fl: 0 };
      }
      if (m.cf) {
        await runFxSafe();
        if (d.cf > 0) {
          battleSound.statusMove('FAIL');
          await say('이미 혼란 상태다!', 700, sid);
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
          await say('그러나 빗나갔다!', 700, sid);
          return { fl: 0 };
        }
        await runFxSafe();
        if (d.tp.includes('풀') || d.seed) {
          battleSound.statusMove('FAIL');
          await say(`${d.nm}에게는 효과가 없었다...`, 700, sid);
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
            await say(`${josa(d.nm, '은', '는')} 이미 저주에 걸려 있다!`, 700, sid);
            return { fl: 0 };
          }
          await runFxSafe();
          a.hp = Math.max(0, a.hp - Math.floor(a.maxHp / 2));
          d.cursed = 1;
          battleSound.statusMove('TOX');
          syncUi();
          await say(
            `${josa(a.nm, '은', '는')} 자신의 체력을 깎아 ${d.nm}에게 저주를 걸었다!`,
            700,
            sid
          );
          return { fl: 0 };
        }
        await runFxSafe();
        const curseChanges: Array<[StatKey, number]> = [
          ['spe', -1],
          ['atk', 1],
          ['def', 1],
        ];
        for (const [k, v] of curseChanges) {
          const prev = a.stg[k];
          const next = Math.max(-6, Math.min(6, prev + v));
          a.stg[k] = next;
          syncUi();
          if (prev === next) {
            battleSound.statusMove('FAIL');
            await say(
              `${a.nm}의 ${josa(STAT_KO[k], '은', '는')} 더 이상 ${v > 0 ? '오르지' : '떨어지지'} 않는다!`,
              450,
              sid
            );
          } else {
            battleSound.statStage(v > 0);
            await say(
              `${a.nm}의 ${josa(STAT_KO[k], '이', '가')} ${v > 0 ? '올랐다!' : '떨어졌다!'}`,
              450,
              sid
            );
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
            await say(
              `${a.nm}의 ${josa(STAT_KO[k], '은', '는')} 더 이상 ${v > 0 ? '오르지' : '떨어지지'} 않는다!`,
              480,
              sid
            );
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
        if (raisedAny && maxBoost >= 2) {
          battleSound.powerUp();
        }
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
      await say(`그러나 ${a.nm}의 공격은 빗나갔다!`, 700, sid);
      return { fl: 0 };
    }
    if (m.type === '전기' && d.lr) {
      d.stg.spa = Math.min(6, d.stg.spa + 1);
      battleSound.statStage(true);
      syncUi();
      await say(`${d.nm}의 피뢰침이 전기 기술을 흡수했다!`, 700, sid);
      return { fl: 0 };
    }
    if (wType === 'RAIN' && m.type === '불꽃') {
      await say('시작의 바다의 강한 비로 불꽃 공격이 사라졌다!', 700, sid);
      return { fl: 0 };
    }
    if (wType === 'SUN_EX' && m.type === '물') {
      await say('끝의 대지의 강렬한 햇살로 물 공격이 증발했다!', 700, sid);
      return { fl: 0 };
    }
    if (calcEff(m, d) === 0) {
      await say(`${d.nm}에게는 효과가 없는 것 같다...`, 700, sid);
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
            ? isP
              ? 'a-dp'
              : 'a-de'
            : isP
              ? 'a-ap'
              : 'a-ae';
      if (isP) setPlayerAnimClass(atkCls);
      else setEnemyAnimClass(atkCls);

      await runFxSafe(() => {
        if (
          [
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
          ].includes(m.name)
        ) {
          triggerQuake();
        }
        if (isP) setEnemyAnimClass('a-hit');
        else setPlayerAnimClass('a-hit');

        const { dmg, ef, cr, msHit } = dmgCalc(a, d, m, isP);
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

      if (isP) {
        setPlayerAnimClass('');
        setEnemyAnimClass('');
      } else {
        setEnemyAnimClass('');
        setPlayerAnimClass('');
      }
    }

    if (sid !== sessionRef.current) return { fl: 0 };
    if (msTriggered) await say(`${d.nm}의 멀티스케일로 데미지가 약해졌다!`, 550, sid);
    if (hits > 1) await say(`${hits}번 맞았다!`, 550, sid);
    if (acr) await say('급소에 맞았다!', 520, sid);
    if (le >= 2) await say('효과가 굉장했다!', 600, sid);
    else if (le < 1) await say('효과가 별로인 듯하다...', 600, sid);
    if (knockedNow && d.hp > 0) {
      await say(`${d.nm}의 지닌 도구를 탁쳐서 떨어뜨렸다!`, 550, sid);
    }

    if (m.dr && td > 0) {
      a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.floor(td * m.dr)));
      battleSound.heal();
      syncUi();
      await say(`${d.nm}의 체력을 흡수했다!`, 550, sid);
    }
    if (m.rc && td > 0) {
      a.hp = Math.max(0, a.hp - Math.max(1, Math.floor(td * m.rc)));
      syncUi();
      await say(`${josa(a.nm, '은', '는')} 반동으로 데미지를 입었다!`, 600, sid);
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
          await say(`${josa(a.nm, '은', '는')} 너무 지쳐서 혼란에 빠졌다!`, 600, sid);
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
        await say(`${d.nm}의 ${josa(STAT_KO[sk], '이', '가')} 떨어졌다!`, 550, sid);
      } else if (m.ef.t === 'cf' && !d.cf) {
        d.cf = 2 + Math.floor(Math.random() * 3);
        battleSound.statusMove('CF');
        await say(`${josa(d.nm, '은', '는')} 혼란에 빠졌다!`, 550, sid);
      } else if (m.ef.t === 'fl') {
        fl = 1;
      }
    }

    return { fl };
  };

  const endTurn = async (m: Pokemon, o: Pokemon, sid: number) => {
    if (m.hp <= 0 || sid !== sessionRef.current) return;
    if (snapRef.current.w?.type === 'HAIL' && !m.tp.includes('얼음')) {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor(m.maxHp / 16)));
      syncUi();
      await say(`${josa(m.nm, '은', '는')} 싸라기눈에 데미지를 입었다!`, 500, sid);
    }
    if (m.hp <= 0 || sid !== sessionRef.current) return;
    if (m.sts === 'BRN') {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor(m.maxHp / 16)));
      syncUi();
      await say(`${josa(m.nm, '은', '는')} 화상 데미지를 입었다!`, 550, sid);
    } else if (m.sts === 'PSN') {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor(m.maxHp / 8)));
      syncUi();
      await say(`${josa(m.nm, '은', '는')} 독 데미지를 입었다!`, 550, sid);
    } else if (m.sts === 'TOX') {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor((m.maxHp / 16) * m.tox++)));
      syncUi();
      await say(`${josa(m.nm, '은', '는')} 맹독 데미지를 입었다!`, 550, sid);
    }
    if (m.hp > 0 && m.cursed && sid === sessionRef.current) {
      m.hp = Math.max(0, m.hp - Math.max(1, Math.floor(m.maxHp / 4)));
      battleSound.statusMove('TOX');
      syncUi();
      await say(`${josa(m.nm, '은', '는')} 저주로 인해 체력이 깎였다!`, 550, sid);
    }
    if (m.hp > 0 && m.seed && o && o.hp > 0 && sid === sessionRef.current) {
      const d = Math.max(1, Math.floor(m.maxHp / 8));
      m.hp = Math.max(0, m.hp - d);
      o.hp = Math.min(o.maxHp, o.hp + d);
      syncUi();
      await say(`${m.nm}의 체력이 씨뿌리기로 흡수되었다!`, 550, sid);
    }
  };

  const triggerLegendaryEncounter = (
    defeatedStage: StageId,
    nextStage: StageId | 'CHAMPION',
    group: LegendaryDraftState['group']
  ) => {
    const payload: LegendaryDraftState = { defeatedStage, nextStage, group };
    encounterRef.current = payload;
    battleSound.powerUp();
    setEncounterDraft(payload);
  };

  const chkFnt = async (sid: number): Promise<boolean> => {
    if (
      sid !== sessionRef.current ||
      snapRef.current.over ||
      encounterRef.current ||
      stageWonRef.current
    ) {
      return true;
    }
    const p = pMon();
    const e = eMon();

    if (
      p.hp > 0 &&
      p.hp <= p.maxHp * 0.5 &&
      p.swarmChange &&
      !p.zygarde100
    ) {
      await transformZygarde100(p, sid);
      if (sid !== sessionRef.current) return true;
    }

    if (e.hp <= 0) {
      setEnemyAnimClass('fnt');
      await say(`상대의 ${josa(e.nm, '은', '는')} 쓰러졌다!`, 800, sid);
      if (sid !== sessionRef.current) return true;

      if (p.hp > 0 && p.heroForm && !p.heroTransformed) {
        p.heroTransformed = true;
        if (p.heroForm === 'ZACIAN') {
          await say('자시안이 첫 쓰러뜨리기를 달성해 녹슨검이 눈부시게 빛난다!', 700, sid);
          await playEvoFx(
            true,
            '#38bdf8',
            '#fde047',
            () => {
              p.id = 10188;
              p.sd = 'zacian-crowned';
              p.nm = '자시안(검왕)';
              p.tp = ['페어리', '강철'];
              p.ot = ['페어리', '강철'];
              p.sc = 1.53;
              p.st.atk = calcStat(150);
              p.st.spe = calcStat(148);
              p.stg.atk = Math.min(6, p.stg.atk + 1);
              syncUi();
            },
            sid,
            'HERO'
          );
          await say('자시안은 검왕 자시안으로 각성했다! (공격 1단계 상승!)', 900, sid);
        } else {
          await say('자마젠타가 첫 쓰러뜨리기를 달성해 녹슨방패가 눈부시게 빛난다!', 700, sid);
          await playEvoFx(
            true,
            '#ef4444',
            '#fde047',
            () => {
              p.id = 10189;
              p.sd = 'zamazenta-crowned';
              p.nm = '자마젠타(방패왕)';
              p.tp = ['격투', '강철'];
              p.ot = ['격투', '강철'];
              p.sc = 1.53;
              p.st.def = calcStat(140);
              p.st.spd = calcStat(140);
              p.st.spe = calcStat(128);
              p.stg.def = Math.min(6, p.stg.def + 1);
              syncUi();
            },
            sid,
            'HERO'
          );
          await say('자마젠타는 방패왕 자마젠타로 각성했다! (방어 1단계 상승!)', 900, sid);
        }
        if (sid !== sessionRef.current) return true;
      }

      if (p.hp > 0 && p.battleBond && !p.ash) {
        p.ash = 1;
        await say('개굴닌자가 첫 쓰러뜨리기를 달성해 트레이너와의 유대가 강하게 공명한다!', 700, sid);
        await playEvoFx(
          true,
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
            const s = p.mv.find((x) => x.name === '물수리검');
            if (s) {
              s.power = 20;
              s.ash = 1;
            }
            syncUi();
          },
          sid,
          'BOND'
        );
        if (sid !== sessionRef.current) return true;
        await say('특성 유대변화로 지우개굴닌자로 변신했다! (물수리검 강화!)', 900, sid);
      }

      if (e.canReviveMMY) {
        e.canReviveMMY = false;
        battleSound.stopBgm(true);
        await say('비주기: "크윽... 여기서 끝날 순 없다! 일어나라, 뮤츠!!"', 3200, sid);
        if (sid !== sessionRef.current) return true;
        setEnemyAnimClass('');
        ballBurst(false, '#a855f7');
        e.id = 150;
        e.sd = 'mewtwo';
        e.nm = '뮤츠';
        e.tp = ['에스퍼'];
        e.mMX = 0;
        e.hp = e.maxHp;
        e.sts = 0;
        e.cf = 0;
        e.slp = 0;
        e.tox = 0;
        e.seed = 0;
        e.cursed = 0;
        e.taunt = 0;
        e.roosted = false;
        e.chargingMove = null;
        e.turnsOnField = 0;
        e.stg = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        e.sc = 1.5;
        e.dm = 'dot-f';
        e.st.atk = calcStat(110);
        e.st.def = calcStat(90);
        e.st.spa = calcStat(154);
        e.st.spd = calcStat(90);
        e.st.spe = calcStat(130);
        e.mv.forEach((mv) => {
          mv.cp = mv.pp;
        });
        battleSound.heal();
        syncUi();
        await say('쓰러졌던 뮤츠가 강렬한 염력과 함께 부활했다!', 1300, sid);
        if (sid !== sessionRef.current) return true;

        await say('비주기의 뮤츠나이트Y가 눈부신 보랏빛으로 폭주한다!', 1100, sid);
        await playEvoFx(
          false,
          '#c084fc',
          '#38bdf8',
          () => {
            e.id = 10044;
            e.sd = 'mewtwo-megay';
            e.nm = '메가뮤츠 Y';
            e.tp = ['에스퍼'];
            e.mMY = 1;
            e.sc = 1.46;
            e.dm = 'dot-f';
            e.st.atk = calcStat(150);
            e.st.def = calcStat(70);
            e.st.spa = calcStat(194);
            e.st.spd = calcStat(120);
            e.st.spe = calcStat(140);
            syncUi();
          },
          sid,
          'MEGA'
        );
        if (sid !== sessionRef.current) return true;
        battleSound.playBgm('GIOVANNI_MMY');
        await say('뮤츠는 메가뮤츠 Y로 새롭게 메가진화했다!!', 1400, sid);
        if (sid !== sessionRef.current) return true;

        const faintedCount = snapRef.current.pt.filter((m) => m.hp <= 0).length;
        if (faintedCount > 0) {
          const maxRevive = Math.min(2, faintedCount);
          await say(
            `메가뮤츠 Y의 강대한 사이코 에너지가 공명한다! 쓰러진 내 포켓몬 ${maxRevive}마리를 선택해 부활시킬 수 있다!`,
            1400,
            sid
          );
          if (sid !== sessionRef.current) return true;

          const chosenIndices = await new Promise<number[]>((resolve) => {
            reviveResolverRef.current = resolve;
            setRevivePrompt({ maxCount: maxRevive });
          });
          if (sid !== sessionRef.current) return true;

          const revivedNames: string[] = [];
          for (const idx of chosenIndices) {
            const ally = snapRef.current.pt[idx];
            if (ally && ally.hp <= 0) {
              ally.hp = ally.maxHp;
              ally.sts = 0;
              ally.cf = 0;
              ally.slp = 0;
              ally.tox = 0;
              ally.seed = 0;
              ally.cursed = 0;
              ally.taunt = 0;
              ally.roosted = false;
              ally.chargingMove = null;
              ally.turnsOnField = 0;
              ally.ouc = 0;
              ally.stg = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
              revivedNames.push(ally.nm);
            }
          }
          if (revivedNames.length > 0) {
            battleSound.heal();
            syncUi();
            await say(
              `${revivedNames.join(', ')}의 체력이 모두 회복되어 부활했다!`,
              900,
              sid
            );
          } else {
            await say('부활을 선택하지 않고 승부를 이어간다!', 650, sid);
          }
          if (sid !== sessionRef.current) return true;
        }

        if (p.hp <= 0 && sid === sessionRef.current) {
          setPlayerAnimClass('fnt');
          await say(`${josa(p.nm, '은', '는')} 쓰러졌다!`, 800, sid);
          if (sid !== sessionRef.current) return true;
          if (!snapRef.current.pt.some((m) => m.hp > 0)) {
            snapRef.current.over = true;
            battleSound.stopBgm(true);
            battleSound.defeat();
            syncUi();
            await say('눈앞이 깜깜해졌다... 비주기에게 패배했다.', 1100, sid);
            return true;
          }
          snapRef.current.fs = true;
          syncUi();
          updateDialogue('다음 포켓몬을 선택하세요!');
          setMenuView('SWITCH');
          return true;
        }

        return true;
      }

      const ne = snapRef.current.et.findIndex((m) => m.hp > 0);
      if (ne === -1) {
        stageWonRef.current = true;
        battleSound.playBgm('VICTORY');
        if (snapRef.current.stage === 'GREEN') {
          await say(
            '트레이너 그린과의 승부에서 이겼다! (그린: 칫... 역시 만만치 않군!)',
            3200,
            sid
          );
          if (sid !== sessionRef.current) return true;
          if (seenLowGroupsRef.current.length >= 6) seenLowGroupsRef.current = [];
          const group = createRandomLegendaryGroup(seenLowGroupsRef.current);
          seenLowGroupsRef.current = [...seenLowGroupsRef.current, group.id];
          await say('어디선가 전설의 포켓몬의 기운이 느껴진다!', 1100, sid);
          if (sid !== sessionRef.current) return true;
          triggerLegendaryEncounter('GREEN', 'RED', group);
          return true;
        }
        if (snapRef.current.stage === 'RED') {
          await say(
            '포켓몬 트레이너 레드와의 승부에서 이겼다! (레드: ...... ......)',
            3200,
            sid
          );
          if (sid !== sessionRef.current) return true;
          if (seenLowGroupsRef.current.length >= 6) seenLowGroupsRef.current = [];
          const group = createRandomLegendaryGroup(seenLowGroupsRef.current);
          seenLowGroupsRef.current = [...seenLowGroupsRef.current, group.id];
          await say('어디선가 전설의 포켓몬의 기운이 느껴진다!', 1100, sid);
          if (sid !== sessionRef.current) return true;
          triggerLegendaryEncounter('RED', 'CYNTHIA', group);
          return true;
        }
        if (snapRef.current.stage === 'CYNTHIA') {
          await say(
            '챔피언 난천과의 결승전에서 승리했다! (난천: 훌륭한 유대감이었어!)',
            3200,
            sid
          );
          if (sid !== sessionRef.current) return true;
          if (seenHighGroupsRef.current.length >= 7) seenHighGroupsRef.current = [];
          const group = createHighLegendaryGroup(seenHighGroupsRef.current);
          seenHighGroupsRef.current = [...seenHighGroupsRef.current, group.id];
          await say('시공을 뒤흔드는 초전설의 기운이 몰려온다!', 1100, sid);
          if (sid !== sessionRef.current) return true;
          triggerLegendaryEncounter('CYNTHIA', 'N', group);
          return true;
        }
        if (snapRef.current.stage === 'N') {
          await say(
            '플라스마단 N과의 결전에서 승리했다! (N: 진실과 이상이 하나가 되었어...)',
            3200,
            sid
          );
          if (sid !== sessionRef.current) return true;
          if (seenHighGroupsRef.current.length >= 7) seenHighGroupsRef.current = [];
          const group = createHighLegendaryGroup(seenHighGroupsRef.current);
          seenHighGroupsRef.current = [...seenHighGroupsRef.current, group.id];
          await say('로켓단 비밀 기지 결전을 앞두고 초전설의 기운이 응답한다!', 1100, sid);
          if (sid !== sessionRef.current) return true;
          triggerLegendaryEncounter('N', 'GIOVANNI', group);
          return true;
        }
        await say(
          '로켓단 보스 비주기와의 최종 결전에서 승리했다! (비주기: 큭... 로켓단의 야망이 여기서 무너지다니...)',
          3200,
          sid
        );
        if (sid !== sessionRef.current) return true;
        snapRef.current.over = true;
        syncUi();
        await say(
          '🏆 그린, 레드, 난천, N, 그리고 최강의 보스 비주기까지 모두 꺾고 진정한 챔피언이 되었다!!',
          3200,
          sid
        );
        return true;
      }

      snapRef.current.ei = ne;
      const enteringEnemy = eMon();
      enteringEnemy.turnsOnField = 0;
      enteringEnemy.roosted = false;
      enteringEnemy.chargingMove = null;
      setEnemyAnimClass('');
      syncUi();
      const tn =
        snapRef.current.stage === 'GIOVANNI'
          ? '보스 비주기'
          : snapRef.current.stage === 'N'
            ? '트레이너 N'
            : snapRef.current.stage === 'CYNTHIA'
              ? '챔피언 난천'
              : snapRef.current.stage === 'RED'
                ? '포켓몬 트레이너 레드'
                : '트레이너 그린';
      await say(`${josa(tn, '은', '는')} ${josa(enteringEnemy.nm, '을', '를')} 내보냈다!`, 800, sid);
      if (snapRef.current.eSr && sid === sessionRef.current) {
        await applyStealthRock(enteringEnemy, sid);
        if (await chkFnt(sid)) return true;
      }
      await evoEnemy(enteringEnemy, sid);
    }

    if (p.hp <= 0 && sid === sessionRef.current) {
      setPlayerAnimClass('fnt');
      await say(`${josa(p.nm, '은', '는')} 쓰러졌다!`, 800, sid);
      if (sid !== sessionRef.current) return true;

      if (!snapRef.current.pt.some((m) => m.hp > 0)) {
        snapRef.current.over = true;
        battleSound.stopBgm(true);
        battleSound.defeat();
        syncUi();
        const lm =
          snapRef.current.stage === 'GIOVANNI'
            ? '비주기에게 패배했다.'
            : snapRef.current.stage === 'N'
              ? 'N에게 패배했다.'
              : snapRef.current.stage === 'CYNTHIA'
                ? '난천에게 패배했다.'
                : snapRef.current.stage === 'RED'
                  ? '레드에게 패배했다.'
                  : '그린에게 패배했다.';
        await say(`눈앞이 깜깜해졌다... ${lm}`, 1100, sid);
        return true;
      }

      snapRef.current.fs = true;
      syncUi();
      updateDialogue('다음 포켓몬을 선택하세요!');
      setMenuView('SWITCH');
      return true;
    }

    return false;
  };

  const turnEnd = async (sid: number) => {
    if (
      sid !== sessionRef.current ||
      snapRef.current.over ||
      encounterRef.current ||
      stageWonRef.current
    ) {
      return;
    }
    if (!snapRef.current.over && !snapRef.current.fs) {
      const pCur = pMon();
      const eCur = eMon();
      pCur.roosted = false;
      eCur.roosted = false;
      await endTurn(pCur, eCur, sid);
      await endTurn(eCur, pCur, sid);
      if (!(await chkFnt(sid))) {
        pCur.turnsOnField = (pCur.turnsOnField ?? 0) + 1;
        eCur.turnsOnField = (eCur.turnsOnField ?? 0) + 1;
        for (const mon of [pCur, eCur]) {
          if (mon.hp > 0 && mon.taunt && mon.taunt > 0) {
            mon.taunt--;
            if (mon.taunt === 0) {
              await say(`${mon.nm}의 도발이 풀렸다!`, 480, sid);
            }
          }
        }
        if (snapRef.current.eScr.ls > 0) snapRef.current.eScr.ls--;
        if (snapRef.current.eScr.rf > 0) snapRef.current.eScr.rf--;
        if (snapRef.current.pScr) {
          if (snapRef.current.pScr.ls > 0) snapRef.current.pScr.ls--;
          if (snapRef.current.pScr.rf > 0) snapRef.current.pScr.rf--;
        }
        if (snapRef.current.w) {
          snapRef.current.w.t--;
          if (snapRef.current.w.t <= 0) {
            const wt = snapRef.current.w.type;
            snapRef.current.w = null;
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
            await say(weatherEndMsg, 650, sid);
          } else {
            syncUi();
          }
        }
      }
    }
    if (sid !== sessionRef.current) return;
    snapRef.current.busy = false;
    syncUi();
    if (!snapRef.current.over && !snapRef.current.fs) {
      updateDialogue(`${josa(pMon().nm, '은', '는')} 무엇을 할까?`);
      setMenuView('MAIN');
    }
  };

  const handleUseMove = async (i: number) => {
    if (snapRef.current.busy || snapRef.current.over) return;
    battleSound.uiMenu('MOVE');
    const sid = sessionRef.current;
    snapRef.current.busy = true;
    const ag = snapRef.current.gArm;
    snapRef.current.gArm = false;
    syncUi();

    const p = pMon();
    const e = eMon();
    if (ag && !snapRef.current.gUsed) {
      await evoPlayer(p, sid);
      if (sid !== sessionRef.current) return;
    }

    const pm = p.mv[i];
    const em = aiMove();
    const pf =
      (pm.pr || 0) !== (em.pr || 0)
        ? (pm.pr || 0) > (em.pr || 0)
        : getSpeed(p) >= getSpeed(e);

    if (pf) {
      const r = await execAtk(p, e, pm, true, sid, {
        foeMoveCat: em.cat,
        foeAlreadyMoved: false,
      });
      if (!(await chkFnt(sid)) && e.hp > 0 && sid === sessionRef.current) {
        if (r.fl) {
          e.chargingMove = null;
          await say(`${josa(e.nm, '은', '는')} 풀죽어서 움직일 수 없다!`, 700, sid);
        } else {
          await execAtk(e, p, em, false, sid, {
            foeMoveCat: pm.cat,
            foeAlreadyMoved: true,
          });
        }
        await chkFnt(sid);
      }
    } else {
      const r = await execAtk(e, p, em, false, sid, {
        foeMoveCat: pm.cat,
        foeAlreadyMoved: false,
      });
      if (!(await chkFnt(sid)) && p.hp > 0 && sid === sessionRef.current) {
        if (r.fl) {
          p.chargingMove = null;
          await say(`${josa(p.nm, '은', '는')} 풀죽어서 움직일 수 없다!`, 700, sid);
        } else {
          await execAtk(p, e, pm, true, sid, {
            foeMoveCat: em.cat,
            foeAlreadyMoved: true,
          });
        }
        await chkFnt(sid);
      }
    }

    if (
      !snapRef.current.over &&
      !encounterRef.current &&
      !stageWonRef.current &&
      sid === sessionRef.current
    ) {
      await turnEnd(sid);
    }
  };

  const handleSwitchPokemon = async (ni: number, forced: boolean) => {
    if (snapRef.current.busy && !forced) return;
    battleSound.uiMenu('CONFIRM');
    const sid = sessionRef.current;
    snapRef.current.busy = true;
    snapRef.current.fs = false;
    snapRef.current.gArm = false;
    syncUi();

    const o = pMon();
    o.stg = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    o.cf = 0;
    o.seed = 0;
    o.cursed = 0;
    o.taunt = 0;
    o.roosted = false;
    o.chargingMove = null;
    o.turnsOnField = 0;
    o.ouc = 0;
    if (o.sts === 'TOX') o.tox = 1;

    if (!forced) {
      await say(`돌아와! ${o.nm}!`, 600, sid);
      if (sid !== sessionRef.current) return;
    }

    snapRef.current.pi = ni;
    const enteringPlayer = pMon();
    enteringPlayer.turnsOnField = 0;
    enteringPlayer.roosted = false;
    enteringPlayer.chargingMove = null;
    setPlayerAnimClass('');
    ballBurst(true, '#38bdf8');
    syncUi();
    await say(`가랏! ${enteringPlayer.nm}!`, 700, sid);
    if (sid !== sessionRef.current) return;

    let enteredDead = false;
    if (snapRef.current.pSr && sid === sessionRef.current) {
      await applyStealthRock(enteringPlayer, sid);
      enteredDead = await chkFnt(sid);
    }

    if (!enteredDead && !forced && sid === sessionRef.current) {
      const em = aiMove();
      await execAtk(eMon(), enteringPlayer, em, false, sid, {
        foeMoveCat: '변화',
        foeAlreadyMoved: true,
      });
      await chkFnt(sid);
    }

    if (
      !snapRef.current.over &&
      !encounterRef.current &&
      !stageWonRef.current &&
      !snapRef.current.fs &&
      sid === sessionRef.current
    ) {
      await turnEnd(sid);
    }
  };

  const handleUseBag = async (k: 'hp' | 'fh') => {
    if (snapRef.current.busy || snapRef.current.over) return;
    const p = pMon();
    if (k === 'hp' && p.hp === p.maxHp) {
      await say('이미 체력이 가득 차 있다!', 800);
      return;
    }
    if (k === 'fh' && !p.sts && !p.cf) {
      await say('상태이상에 걸려 있지 않다!', 800);
      return;
    }

    battleSound.uiMenu('CONFIRM');
    const sid = sessionRef.current;
    snapRef.current.busy = true;
    snapRef.current.gArm = false;
    snapRef.current.bag[k]--;

    if (k === 'hp') {
      p.hp = Math.min(p.maxHp, p.hp + 120);
      battleSound.heal();
      syncUi();
      await say(`고급상처약으로 ${p.nm}의 체력이 회복되었다!`, 800, sid);
    } else {
      p.sts = 0;
      p.cf = 0;
      p.slp = 0;
      p.tox = 0;
      battleSound.heal();
      syncUi();
      await say(`만병통치제로 ${p.nm}의 상태이상이 회복되었다!`, 800, sid);
    }

    if (sid !== sessionRef.current) return;
    await execAtk(eMon(), p, aiMove(), false, sid);
    await chkFnt(sid);
    if (
      !snapRef.current.over &&
      !encounterRef.current &&
      !stageWonRef.current &&
      sid === sessionRef.current
    ) {
      await turnEnd(sid);
    }
  };

  const handleTryRun = async () => {
    if (snapRef.current.busy || snapRef.current.over) return;
    battleSound.uiMenu('RUN');
    const sid = sessionRef.current;
    await say('안돼! 트레이너와의 승부에서는 도망칠 수 없다!', 850, sid);
    if (sid !== sessionRef.current) return;
    setDialogue(`${josa(pMon().nm, '은', '는')} 무엇을 할까?`);
  };

  const handleToggleGimmick = () => {
    if (snapRef.current.busy || snapRef.current.over || snapRef.current.gUsed) return;
    const p = pMon();
    const hasFusionPartner = snapRef.current.pt.some((m) => m.id === 643 || m.id === 644);
    if (p.id === 646 && !p.kyuremForm && hasFusionPartner) {
      battleSound.uiMenu('GIMMICK', true);
      setFusionModal(true);
      return;
    }
    const nextArmed = !snapRef.current.gArm;
    battleSound.uiMenu('GIMMICK', nextArmed);
    snapRef.current.gArm = nextArmed;
    syncUi();
  };

  const handleConfirmFusion = async (partner: 'RESHIRAM' | 'ZEKROM') => {
    setFusionModal(false);
    const cur = snapRef.current;
    if (cur.busy || cur.over || cur.gUsed) return;
    const p = pMon();
    if (p.id !== 646 || p.kyuremForm) return;
    const hasPartner = cur.pt.some((m) =>
      partner === 'RESHIRAM' ? m.id === 643 : m.id === 644
    );
    if (!hasPartner) return;

    const sid = sessionRef.current;
    cur.busy = true;
    cur.gArm = false;
    cur.gUsed = true;
    syncUi();

    if (partner === 'RESHIRAM') {
      cur.gLbl = '화이트큐레무 합체';
      await say(
        '유전자쐐기가 눈부시게 공명한다! 큐레무와 레시라무의 진실의 힘이 하나가 된다!',
        700,
        sid
      );
      await playEvoFx(
        true,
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
          if (glIdx >= 0) {
            p.mv[glIdx] = { ...MOVES.iceburn, cp: MOVES.iceburn.pp };
          }
          const partnerIdx = cur.pt.findIndex((m) => m.id === 643);
          if (partnerIdx >= 0) {
            const [absorbed] = cur.pt.splice(partnerIdx, 1);
            p.fusedPartner = absorbed;
            cur.pi = cur.pt.indexOf(p);
          }
          syncUi();
        },
        sid,
        'FUSION'
      );
      if (sid !== sessionRef.current) return;
      await say(
        '레시라무가 합체하여 화이트큐레무가 되었다! (HP+120 / 얼다세계 → 콜드플레어 / 모든 기술에 화염·얼음결정 이펙트!)',
        950,
        sid
      );
    } else {
      cur.gLbl = '블랙큐레무 합체';
      await say(
        '유전자쐐기가 격렬하게 공명한다! 큐레무와 제크로무의 이상의 힘이 하나가 된다!',
        700,
        sid
      );
      await playEvoFx(
        true,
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
          if (glIdx >= 0) {
            p.mv[glIdx] = { ...MOVES.freezeshock, cp: MOVES.freezeshock.pp };
          }
          const partnerIdx = cur.pt.findIndex((m) => m.id === 644);
          if (partnerIdx >= 0) {
            const [absorbed] = cur.pt.splice(partnerIdx, 1);
            p.fusedPartner = absorbed;
            cur.pi = cur.pt.indexOf(p);
          }
          syncUi();
        },
        sid,
        'FUSION'
      );
      if (sid !== sessionRef.current) return;
      await say(
        '제크로무가 합체하여 블랙큐레무가 되었다! (HP+120 / 얼다세계 → 프리즈볼트 / 모든 기술에 번개·얼음결정 이펙트!)',
        950,
        sid
      );
    }

    if (sid !== sessionRef.current) return;
    cur.busy = false;
    syncUi();
    updateDialogue(`${josa(p.nm, '은', '는')} 무엇을 할까?`);
    setMenuView('FIGHT');
  };

  const handleSelectMenu = (view: MenuView) => {
    if (view === 'FIGHT') battleSound.uiMenu('FIGHT');
    else if (view === 'BAG') battleSound.uiMenu('BAG');
    else if (view === 'SWITCH') battleSound.uiMenu('SWITCH');
    else battleSound.uiMenu('BACK');
    if (view !== 'FIGHT') {
      snapRef.current.gArm = false;
      syncUi();
    }
    setMenuView(view);
  };

  const handleEncounterComplete = useCallback(() => {
    const current = encounterRef.current;
    encounterRef.current = null;
    setEncounterDraft(null);
    if (current) {
      legendaryDraftRef.current = current;
      setLegendaryDraft(current);
    }
  }, []);

  const handleConfirmRevive = useCallback((indices: number[]) => {
    setRevivePrompt(null);
    const resolver = reviveResolverRef.current;
    reviveResolverRef.current = null;
    resolver?.(indices);
  }, []);

  const handleConfirmLegendarySwap = async (
    legendaryIndex: number,
    replaceSlotIndex: number
  ) => {
    if (!legendaryDraft) return;
    battleSound.powerUp();
    const { nextStage, group } = legendaryDraft;
    const chosen = group.mons[legendaryIndex];
    const replaced = snapRef.current.pt[replaceSlotIndex];
    const updatedTeam = [...snapRef.current.pt];
    updatedTeam[replaceSlotIndex] = chosen;
    if (replaced.fusedPartner && updatedTeam.length < 6) {
      updatedTeam.push(replaced.fusedPartner);
    }
    snapRef.current.pt = updatedTeam;
    legendaryDraftRef.current = null;
    setLegendaryDraft(null);
    await say(
      `${replaced.nm} 대신 ${josa(chosen.nm, '이', '가')} 파티에 합류했다!`,
      900
    );
    if (nextStage === 'CHAMPION') {
      snapRef.current.pt = resetTeamForBattle(updatedTeam);
      snapRef.current.over = true;
      syncUi();
      await say(
        '🏆 그린, 레드, 난천, N, 그리고 최강의 보스 비주기까지 모두 꺾고 진정한 챔피언이 되었다!!',
        3200
      );
      return;
    }
    await launchStage(nextStage, {
      announceReset: true,
      overrideTeam: updatedTeam,
    });
  };

  const handleSkipLegendarySwap = async () => {
    if (!legendaryDraft) return;
    battleSound.click();
    const { nextStage } = legendaryDraft;
    legendaryDraftRef.current = null;
    setLegendaryDraft(null);
    if (nextStage === 'CHAMPION') {
      snapRef.current.pt = resetTeamForBattle(snapRef.current.pt);
      snapRef.current.over = true;
      syncUi();
      await say(
        '🏆 그린, 레드, 난천, N, 그리고 최강의 보스 비주기까지 모두 꺾고 진정한 챔피언이 되었다!!',
        3200
      );
      return;
    }
    await launchStage(nextStage, {
      announceReset: true,
      preserveTeam: true,
    });
  };

  const handleOpenSaveModal = () => {
    battleSound.click();
    setSaveSlots(loadAllSaveSlots());
    setSaveModal({ mode: 'save' });
  };

  const handleSaveToSlot = (slot: SaveSlotId) => {
    battleSound.click();
    if (saveCurrentGameToSlot(slot)) {
      setSaveModal(null);
      setSaveFeedback(slot);
      setTimeout(() => setSaveFeedback(null), 1900);
    }
  };

  const handleLoadSavedFromUi = async () => {
    battleSound.click();
    const backup = await loadAllSaveSlotsBackup();
    setSaveSlots(backup);
    if (hasAnySavedSlot(backup)) {
      setSaveModal({ mode: 'load' });
    }
  };

  const handleLoadSlot = (slot: SaveSlotId) => {
    battleSound.click();
    const target = saveSlots[slot] ?? loadAllSaveSlots()[slot];
    if (target) {
      restoreSavedGame(target);
    }
  };

  const handleFreshRestart = () => {
    battleSound.click();
    setSaveModal(null);
    launchStage('GREEN', { clearLog: true, preserveTeam: false });
  };

  const handleDeleteSlot = (slot: SaveSlotId) => {
    battleSound.click();
    const wasBoot = saveModal?.mode === 'boot';
    const next = clearSaveSlot(slot);
    setSaveSlots(next);
    if (wasBoot && !hasAnySavedSlot(next)) {
      setSaveModal(null);
      launchStage('GREEN', { clearLog: true, preserveTeam: false });
    } else if (saveModal?.mode === 'load' && !hasAnySavedSlot(next)) {
      setSaveModal(null);
    }
  };

  const handleSkipGame = () => {
    const cur = snapRef.current;
    if (
      cur.over ||
      encounterRef.current ||
      legendaryDraftRef.current ||
      revivePrompt !== null ||
      fusionModal ||
      saveModal !== null
    ) {
      return;
    }
    battleSound.click();
    sessionRef.current++;

    if (reviveResolverRef.current) {
      reviveResolverRef.current([]);
      reviveResolverRef.current = null;
    }
    setRevivePrompt(null);
    setFusionModal(false);
    if (fxOverlayRef.current) fxOverlayRef.current.innerHTML = '';
    if (fxCanvasRef.current) {
      const ctx = fxCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, fxCanvasRef.current.width, fxCanvasRef.current.height);
    }
    if (arenaRef.current) arenaRef.current.style.transform = '';

    setIntro({ show: false, open: false, flashGo: false, barPhase: 'idle' });
    setHideEnemyHud(false);
    setHidePlayerHud(false);
    setPlayerAnimClass('');
    setEnemyAnimClass('fnt');

    cur.et.forEach((m) => {
      m.hp = 0;
      m.canReviveMMY = false;
    });
    cur.busy = false;
    cur.fs = false;
    cur.gArm = false;
    stageWonRef.current = true;
    battleSound.playBgm('VICTORY');

    const trainerLabel = STAGES[cur.stage].trainerTitle;
    const skipMsg = `[스킵] ${trainerLabel}와의 배틀을 스킵하고 승리 처리했다!`;
    updateDialogue(skipMsg);
    addLog(skipMsg);

    if (cur.stage === 'GREEN') {
      if (seenLowGroupsRef.current.length >= 6) seenLowGroupsRef.current = [];
      const group = createRandomLegendaryGroup(seenLowGroupsRef.current);
      seenLowGroupsRef.current = [...seenLowGroupsRef.current, group.id];
      syncUi();
      triggerLegendaryEncounter('GREEN', 'RED', group);
      return;
    }
    if (cur.stage === 'RED') {
      if (seenLowGroupsRef.current.length >= 6) seenLowGroupsRef.current = [];
      const group = createRandomLegendaryGroup(seenLowGroupsRef.current);
      seenLowGroupsRef.current = [...seenLowGroupsRef.current, group.id];
      syncUi();
      triggerLegendaryEncounter('RED', 'CYNTHIA', group);
      return;
    }
    if (cur.stage === 'CYNTHIA') {
      if (seenHighGroupsRef.current.length >= 7) seenHighGroupsRef.current = [];
      const group = createHighLegendaryGroup(seenHighGroupsRef.current);
      seenHighGroupsRef.current = [...seenHighGroupsRef.current, group.id];
      syncUi();
      triggerLegendaryEncounter('CYNTHIA', 'N', group);
      return;
    }
    if (cur.stage === 'N') {
      if (seenHighGroupsRef.current.length >= 7) seenHighGroupsRef.current = [];
      const group = createHighLegendaryGroup(seenHighGroupsRef.current);
      seenHighGroupsRef.current = [...seenHighGroupsRef.current, group.id];
      syncUi();
      triggerLegendaryEncounter('N', 'GIOVANNI', group);
      return;
    }

    cur.over = true;
    syncUi();
    const champMsg =
      '🏆 그린, 레드, 난천, N, 그리고 최강의 보스 비주기까지 모두 꺾고 진정한 챔피언이 되었다!!';
    updateDialogue(champMsg);
    addLog(champMsg);
  };

  const toggleMute = () => {
    const next = !muted;
    battleSound.muted = next;
    setMuted(next);
  };

  const handleEnterMultiMode = () => {
    battleSound.uiMenu('FIGHT');
    sessionRef.current++;
    battleSound.stopBgm(true);
    if (reviveResolverRef.current) {
      reviveResolverRef.current([]);
      reviveResolverRef.current = null;
    }
    setRevivePrompt(null);
    setFusionModal(false);
    setEncounterDraft(null);
    setLegendaryDraft(null);
    setSaveModal(null);
    setMultiP1(undefined);
    setMultiP2(undefined);
    setMultiInitPhase('CHAR_P1');
    setMultiSetupKey((k) => k + 1);
    setAppMode('MULTI_SETUP');
  };

  const handleExitMultiToSingle = () => {
    battleSound.stopBgm(true);
    setAppMode('SINGLE');
    if (intro.show || snapRef.current.busy || snapRef.current.over) {
      const hasAlive = snapRef.current.pt.some((m) => m.hp > 0);
      void launchStage(hasAlive ? snapRef.current.stage : 'GREEN', {
        preserveTeam: hasAlive,
        clearLog: !hasAlive,
      });
    } else {
      battleSound.playBgm(snapRef.current.stage);
    }
  };

  const handleRerollMultiDraft = () => {
    battleSound.stopBgm(true);
    setMultiP1((prev) =>
      prev ? { ...prev, draft: [], ready: false, nameConfirmed: true } : prev
    );
    setMultiP2((prev) =>
      prev ? { ...prev, draft: [], ready: false, nameConfirmed: true } : prev
    );
    setMultiInitPhase('NAME_AND_ROULETTE');
    setMultiSetupKey((k) => k + 1);
    setAppMode('MULTI_SETUP');
  };

  if (appMode === 'MULTI_SETUP') {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center p-3 sm:p-5">
        <main className="w-full max-w-[980px] bg-[#161b29] border-4 border-slate-700 rounded-[18px] shadow-[0_24px_60px_rgba(0,0,0,0.7)] overflow-hidden">
          <MultiSetupFlow
            key={multiSetupKey}
            initialPhase={multiInitPhase}
            initialP1={multiP1}
            initialP2={multiP2}
            onStartBattle={(p1, p2) => {
              setMultiP1(p1);
              setMultiP2(p2);
              setAppMode('MULTI_BATTLE');
            }}
            onExitToSingle={handleExitMultiToSingle}
          />
        </main>
      </div>
    );
  }

  if (appMode === 'MULTI_BATTLE' && multiP1 && multiP2) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center p-3 sm:p-5">
        <MultiBattleView
          p1Setup={multiP1}
          p2Setup={multiP2}
          onRerollDraft={handleRerollMultiDraft}
          onBackToSingle={handleExitMultiToSingle}
          muted={muted}
          onToggleMute={toggleMute}
        />
      </div>
    );
  }

  const stageMeta = STAGES[snap.stage];
  const stageOrder: StageId[] = ['GREEN', 'RED', 'CYNTHIA', 'N', 'GIOVANNI'];

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-3 sm:p-5">
      <main className="w-full max-w-[840px] bg-[#161b29] border-4 border-slate-700 rounded-[18px] shadow-[0_24px_60px_rgba(0,0,0,0.7)] overflow-hidden">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#0f1422] border-b-2 border-[#2b334e] text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-blue-300 truncate whitespace-nowrap">
              {stageMeta.location}
            </span>
            <span className="text-slate-500" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-200 font-semibold whitespace-nowrap">
              VS {stageMeta.trainerTitle} (6 vs 6)
            </span>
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

            <div
              className="hidden sm:flex items-center gap-1 bg-slate-900/90 border border-slate-700 rounded-lg p-0.5"
              role="group"
              aria-label="스테이지 선택"
            >
              {stageOrder.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    battleSound.click();
                    launchStage(st, {
                      clearLog: st === 'GREEN',
                      preserveTeam: st !== 'GREEN',
                    });
                  }}
                  className={`px-2 py-1 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    snap.stage === st
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {st === 'GREEN'
                    ? '그린'
                    : st === 'RED'
                      ? '레드'
                      : st === 'CYNTHIA'
                        ? '난천'
                        : st === 'N'
                          ? 'N'
                          : '비주기'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleEnterMultiMode}
              title="2명의 플레이어가 각자 캐릭터와 랜덤 파티를 뽑아 실전배틀을 펼칩니다"
              className="flex items-center gap-1.5 bg-gradient-to-r from-sky-600 to-rose-600 hover:brightness-110 text-white border border-sky-300/70 rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-black whitespace-nowrap shrink-0 shadow-[0_0_14px_rgba(56,189,248,0.28)] transition-all"
            >
              <Swords className="w-3.5 h-3.5" />
              멀티 실전배틀
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title={muted ? '소리 켜기' : '음소거'}
              aria-label={muted ? '소리 켜기' : '음소거'}
              className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#2c3552] hover:bg-[#384366] text-slate-200 border border-[#495682] cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleOpenSaveModal}
              disabled={
                intro.show ||
                revivePrompt !== null ||
                fusionModal ||
                (snap.over && !(snap.stage === 'GIOVANNI' && snap.pt.some((m) => m.hp > 0)))
              }
              title="최대 3개의 슬롯에 현재 시점을 영구 저장합니다"
              className={`border rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
                saveFeedback
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-[#1f3b3a] hover:bg-[#28504e] border-emerald-500/60 text-emerald-100'
              }`}
            >
              {saveFeedback ? `✓ 슬롯 ${saveFeedback} 저장됨!` : '💾 저장'}
            </button>

            {hasSavedGame && (
              <button
                type="button"
                onClick={handleLoadSavedFromUi}
                title="저장된 3개의 슬롯 중 하나를 골라 즉시 이어합니다"
                className="bg-[#1b3154] hover:bg-[#244170] text-sky-100 border border-sky-400/60 rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-bold whitespace-nowrap shrink-0"
              >
                ▶ 이어하기
              </button>
            )}

            <button
              type="button"
              onClick={handleSkipGame}
              disabled={
                snap.over ||
                encounterDraft !== null ||
                legendaryDraft !== null ||
                revivePrompt !== null ||
                fusionModal ||
                saveModal !== null
              }
              title="현재 배틀을 스킵하고 즉시 승리 처리합니다"
              className="bg-[#3a2414] hover:bg-[#52331b] text-amber-100 border border-amber-500/60 rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              ⏭ 스킵
            </button>

            <button
              type="button"
              onClick={async () => {
                battleSound.click();
                const backup = await loadAllSaveSlotsBackup();
                setSaveSlots(backup);
                if (hasAnySavedSlot(backup)) {
                  setSaveModal({ mode: 'reset' });
                } else {
                  handleFreshRestart();
                }
              }}
              className="bg-[#2c3552] hover:bg-[#384366] text-white border border-[#495682] rounded-lg px-2.5 py-1.5 cursor-pointer text-xs font-bold whitespace-nowrap shrink-0"
            >
              처음부터
            </button>
          </div>
        </header>

        {/* Battle Arena */}
        <BattleArena
          stage={snap.stage}
          weather={snap.w}
          playerMon={snap.pt[snap.pi]}
          enemyMon={snap.et[snap.ei]}
          playerTeam={snap.pt}
          enemyTeam={snap.et}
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
          playerScreens={snap.pScr}
          enemyScreens={snap.eScr}
          playerStealthRock={snap.pSr}
          enemyStealthRock={snap.eSr}
        />

        {/* Controls & Battle Log */}
        <ControlPanel
          dialogue={dialogue}
          logs={logs}
          menuView={menuView}
          busy={snap.busy}
          over={snap.over}
          forcedSwitch={snap.fs}
          stage={snap.stage}
          playerMon={snap.pt[snap.pi]}
          playerTeam={snap.pt}
          playerIdx={snap.pi}
          bag={snap.bag}
          gimmickUsed={snap.gUsed}
          gimmickLabel={snap.gLbl}
          gimmickArmed={snap.gArm}
          onSelectMenu={handleSelectMenu}
          onToggleGimmick={handleToggleGimmick}
          onUseMove={handleUseMove}
          onSwitchPokemon={handleSwitchPokemon}
          onUseBag={handleUseBag}
          onTryRun={handleTryRun}
          onRetryStage={(st) => {
            battleSound.click();
            launchStage(st, { preserveTeam: true });
          }}
          onRestartAll={handleFreshRestart}
          onPlayNewGamePlus={() => {
            battleSound.click();
            launchStage('GREEN', { clearLog: true, preserveTeam: true });
          }}
          hasSavedGame={hasSavedGame}
          onLoadSavedGame={handleLoadSavedFromUi}
        />
      </main>

      {saveModal && (
        <SaveResumeModal
          mode={saveModal.mode}
          saveSlots={saveSlots}
          onSaveToSlot={handleSaveToSlot}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
          onStartFresh={
            saveModal.mode === 'boot' || saveModal.mode === 'reset'
              ? handleFreshRestart
              : undefined
          }
          onCancel={
            saveModal.mode === 'save' ||
            saveModal.mode === 'load' ||
            saveModal.mode === 'reset'
              ? () => {
                  battleSound.click();
                  setSaveModal(null);
                }
              : undefined
          }
        />
      )}

      {encounterDraft && (
        <LegendaryEncounterOverlay
          group={encounterDraft.group}
          isHighTier={
            encounterDraft.defeatedStage === 'CYNTHIA' ||
            encounterDraft.defeatedStage === 'N'
          }
          onComplete={handleEncounterComplete}
        />
      )}

      {legendaryDraft && (
        <LegendaryDraftModal
          group={legendaryDraft.group}
          playerTeam={snap.pt}
          defeatedTrainer={legendaryDraft.defeatedStage}
          onConfirmSwap={handleConfirmLegendarySwap}
          onSkip={handleSkipLegendarySwap}
        />
      )}

      {revivePrompt && (
        <ReviveModal
          playerTeam={snap.pt}
          maxCount={revivePrompt.maxCount}
          onConfirm={handleConfirmRevive}
        />
      )}

      {fusionModal && (
        <FusionModal
          hasReshiram={snap.pt.some((m) => m.id === 643)}
          hasZekrom={snap.pt.some((m) => m.id === 644)}
          onSelect={handleConfirmFusion}
          onCancel={() => setFusionModal(false)}
        />
      )}
    </div>
  );
}
