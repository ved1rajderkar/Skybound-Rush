// tslint:disable
/* eslint-disable */
import {
  Gamepad,
  Home,
  Info,
  Pause,
  Play,
  RotateCw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  CITY_ATMOSPHERES,
  CITY_WEATHER_ORDER,
} from './components/city/cityMapData';
import {GarageView} from './components/GarageView';
import {TrackPreview3D} from './components/TrackPreview3D';
import {
  createDefaultVehicleCustomization,
  DEFAULT_AUDIO_MIX,
  getConfig,
  getDamageSeverity,
  THEME,
  VEHICLE_CHALLENGES,
  VEHICLE_ORDER,
  VEHICLES,
  WORLD_THEMES,
} from './constants';
import {Game, type ShowcaseOrbitState} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {getLevelById, LEVELS} from './tracks';
import {
  AudioContextStatus,
  AudioMixSettings,
  CameraMode,
  CityWeatherMode,
  GameplayFeedbackEvent,
  GameMode,
  GraphicsQuality,
  HudTelemetry,
  SaveProgress,
  VehicleCustomization,
  VehicleDamageState,
  VehicleId,
  WorldId,
} from './types';
import {gameAudio} from './utils';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  cgDataGetItem,
  cgDataSetItem,
  cgGameplayStart,
  cgGameplayStop,
  cgHappytime,
  cgLoadingStart,
  cgLoadingStop,
  cgRequestMidgameAd,
  initCrazyGames,
} from './utils/crazygames';
import {GameState, MenuOverlay, useIsMobile} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

const SAVE_STORAGE_KEY = 'skybound_rush_save_v1';
const TOTAL_LEVELS = LEVELS.length; // 30

type MenuTab = 'main' | 'garage' | 'levels' | 'challenges' | 'settings';

function createDefaultCustomsMap(): Record<VehicleId, VehicleCustomization> {
  return {
    veloce_gt: createDefaultVehicleCustomization('veloce_gt'),
    titan_terra: createDefaultVehicleCustomization('titan_terra'),
    volt_aero: createDefaultVehicleCustomization('volt_aero'),
    apex_stratos: createDefaultVehicleCustomization('apex_stratos'),
  };
}

function createDefaultSave(): SaveProgress {
  const customs = createDefaultCustomsMap();
  return {
    credits: 1200,
    unlockedLevel: 1,
    selectedVehicle: 'veloce_gt',
    ownedVehicles: ['veloce_gt'],
    vehicleColors: {
      veloce_gt: customs.veloce_gt.paintColor,
      apex_stratos: customs.apex_stratos.paintColor,
      titan_terra: customs.titan_terra.paintColor,
      volt_aero: customs.volt_aero.paintColor,
    },
    vehicleCustoms: customs,
    levels: {},
    challengesCompleted: {},
    musicVolume: DEFAULT_AUDIO_MIX.musicVolume,
    sfxVolume: DEFAULT_AUDIO_MIX.vehicleFxVolume,
    audioMix: {...DEFAULT_AUDIO_MIX},
    musicMuted: false,
    sfxMuted: false,
    cameraMode: 'chase',
    graphicsQuality: 'high',
  };
}

function parseSaveProgress(raw: string | null): SaveProgress {
  const def = createDefaultSave();
  try {
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    const mergedMix: AudioMixSettings = {
      ...DEFAULT_AUDIO_MIX,
      ...(parsed.audioMix ?? {}),
    };
    const mergedCustoms = createDefaultCustomsMap();
    for (const vid of VEHICLE_ORDER) {
      const savedC = parsed.vehicleCustoms?.[vid];
      const baseC = mergedCustoms[vid];
      if (savedC) {
        mergedCustoms[vid] = {
          ...baseC,
          ...savedC,
          aero: {...baseC.aero, ...(savedC.aero ?? {})},
          damage: {...baseC.damage, ...(savedC.damage ?? {})},
        };
      } else if (parsed.vehicleColors?.[vid]) {
        mergedCustoms[vid].paintColor = parsed.vehicleColors[vid]!;
      }
    }
    return {
      ...def,
      ...parsed,
      credits: typeof parsed.credits === 'number' ? parsed.credits : def.credits,
      ownedVehicles:
        Array.isArray(parsed.ownedVehicles) && parsed.ownedVehicles.length > 0
          ? parsed.ownedVehicles
          : def.ownedVehicles,
      vehicleColors: {...def.vehicleColors, ...(parsed.vehicleColors ?? {})},
      vehicleCustoms: mergedCustoms,
      levels: parsed.levels ?? {},
      challengesCompleted: parsed.challengesCompleted ?? {},
      audioMix: mergedMix,
      graphicsQuality: parsed.graphicsQuality ?? def.graphicsQuality,
    };
  } catch {
    return def;
  }
}

function loadSaveProgress(): SaveProgress {
  return parseSaveProgress(cgDataGetItem(SAVE_STORAGE_KEY));
}

function formatRaceTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe * 100) % 100);
  return `${mins.toString().padStart(2, '0')}:${secs
    .toString()
    .padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

/** Input-following touch mode detector (shows on coarse/touch/pen, hides on mouse/keyboard). */
function useTouchMode(): boolean {
  const [touchMode, setTouchMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)').matches ?? false;
  });

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        setTouchMode(true);
      } else if (e.pointerType === 'mouse') {
        setTouchMode(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active.matches('input, select, textarea')
      ) {
        return;
      }
      if (e.key !== 'Shift' && e.key !== 'Control' && e.key !== 'Alt' && e.key !== 'Meta') {
        setTouchMode(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, {passive: true});
    window.addEventListener('keydown', onKeyDown, {passive: true});
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return touchMode;
}

/** Two-thumb landscape-optimized touch controls (<= 3 right-thumb buttons, >=32px edge margins). */
function MobileControls({
  inputRef,
}: {
  inputRef: React.MutableRefObject<InputSnapshot>;
}) {
  useEffect(() => {
    const clearAll = () => {
      inputRef.current.actions.left = false;
      inputRef.current.actions.right = false;
      inputRef.current.actions.up = false;
      inputRef.current.actions.down = false;
      inputRef.current.actions.handbrake = false;
    };
    window.addEventListener('blur', clearAll);
    return () => {
      window.removeEventListener('blur', clearAll);
      clearAll();
    };
  }, [inputRef]);

  const bindAction = (
    action: 'left' | 'right' | 'up' | 'down' | 'handbrake',
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      void gameAudio.unlockAudio();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      inputRef.current.actions[action] = true;
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      inputRef.current.actions[action] = false;
    },
    onPointerLeave: () => {
      inputRef.current.actions[action] = false;
    },
    onPointerCancel: () => {
      inputRef.current.actions[action] = false;
    },
    onLostPointerCapture: () => {
      inputRef.current.actions[action] = false;
    },
  });

  return (
    <div className="absolute inset-0 pointer-events-none z-20 select-none">
      {/* Left Cluster: Steering (32px edge margin via left-8) */}
      <div className="absolute left-8 bottom-5 flex items-center gap-3 pointer-events-none">
        <button
          type="button"
          aria-label="Steer Left"
          data-testid="mobile-left"
          {...bindAction('left')}
          className="w-14 h-14 min-w-[48px] min-h-[48px] bg-[#090d14]/82 active:bg-cyan-500/85 border border-white/30 text-white font-black text-lg pointer-events-auto touch-none flex items-center justify-center shadow-lg">
          &lt;
        </button>
        <button
          type="button"
          aria-label="Steer Right"
          data-testid="mobile-right"
          {...bindAction('right')}
          className="w-14 h-14 min-w-[48px] min-h-[48px] bg-[#090d14]/82 active:bg-cyan-500/85 border border-white/30 text-white font-black text-lg pointer-events-auto touch-none flex items-center justify-center shadow-lg">
          &gt;
        </button>
      </div>

      {/* Right Cluster: 3 Compact Controls (Handbrake, Brake/Reverse, Gas) with >=32px margin */}
      <div className="absolute right-8 bottom-5 flex items-end gap-2.5 pointer-events-none">
        <button
          type="button"
          aria-label="Handbrake"
          data-testid="mobile-handbrake"
          {...bindAction('handbrake')}
          className="w-12 h-12 min-w-[48px] min-h-[48px] bg-[#090d14]/82 active:bg-yellow-500/80 border border-white/30 text-white font-bold text-xs pointer-events-auto touch-none flex items-center justify-center shadow-lg">
          DRF
        </button>
        <button
          type="button"
          aria-label="Brake and Reverse"
          data-testid="mobile-brake"
          {...bindAction('down')}
          className="w-14 h-14 min-w-[48px] min-h-[48px] bg-rose-950/85 active:bg-rose-600 border border-rose-400/60 text-white font-bold text-xs pointer-events-auto touch-none flex items-center justify-center shadow-lg">
          BRK
        </button>
        <button
          type="button"
          aria-label="Accelerate"
          data-testid="mobile-gas"
          {...bindAction('up')}
          className="w-14 h-14 min-w-[48px] min-h-[48px] bg-cyan-900/85 active:bg-cyan-500 border border-cyan-300/70 text-white font-black text-xs pointer-events-auto touch-none flex items-center justify-center shadow-lg">
          GAS
        </button>
      </div>
    </div>
  );
}

/** Radial Racing Speedometer, RPM Arc & Gear Cluster */
function RacingInstrumentCluster({
  hud,
  cameraMode,
  onCycleCamera,
  onReset,
  compact,
}: {
  hud: HudTelemetry;
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  onReset: () => void;
  compact: boolean;
}) {
  const rpmClamped = Math.max(0.08, Math.min(1, hud.rpmNorm));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 0.72;
  const totalArc = circumference * arcFraction;
  const filledArc = totalArc * rpmClamped;

  const rpmColor =
    hud.boostTimer > 0
      ? '#22d3ee'
      : rpmClamped > 0.86
        ? '#ef4444'
        : rpmClamped > 0.68
          ? '#facc15'
          : '#06b6d4';

  return (
    <div className={`flex items-end gap-2 ${compact ? 'pb-1 pr-1' : 'pb-3 pr-3'}`}>
      {/* Quick Action Strip */}
      <div className="flex flex-col gap-1 pointer-events-auto">
        <button
          type="button"
          onClick={() => {
            gameAudio.playCrispClick();
            onCycleCamera();
          }}
          className="min-h-[36px] px-2.5 py-1 bg-[#090d14]/85 hover:bg-slate-800 border border-white/15 text-[10px] font-bold tracking-wider text-cyan-300 uppercase">
          CAM · {cameraMode}
        </button>
        <button
          type="button"
          onClick={onReset}
          className="min-h-[32px] px-2.5 py-1 bg-[#090d14]/85 hover:bg-slate-800 border border-white/15 text-[10px] font-bold tracking-wider text-yellow-300 uppercase">
          RESET [R]
        </button>
      </div>

      {/* Radial RPM & Speed Gauge */}
      <div
        className={`relative bg-[#090d14]/85 border border-white/15 backdrop-blur-md flex items-center justify-center shadow-2xl ${
          compact ? 'w-24 h-24' : 'w-32 h-32'
        }`}>
        <svg viewBox="0 0 110 110" className="w-full h-full">
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="7"
            strokeDasharray={`${totalArc} ${circumference}`}
            strokeLinecap="butt"
            transform="rotate(140 55 55)"
          />
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke={rpmColor}
            strokeWidth="7"
            strokeDasharray={`${filledArc} ${circumference}`}
            strokeLinecap="butt"
            transform="rotate(140 55 55)"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
          <div className="text-[9px] font-bold tracking-widest text-yellow-400">
            {hud.gear === 0 ? 'REV' : `GEAR ${hud.gear}`}
          </div>
          <div
            style={{fontFamily: THEME.fontDisplay}}
            className={`${
              compact ? 'text-2xl' : 'text-3xl'
            } font-bold leading-none text-white tabular-nums`}>
            {hud.speedKmh}
          </div>
          <div className="text-[8px] font-bold tracking-widest text-slate-400">
            KM/H
          </div>
        </div>
      </div>
    </div>
  );
}

/** Star rating row */
function StarsRow({stars, size = 16}: {stars: number; size?: number}) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${stars} of 3 stars`}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          style={{fontSize: `${size}px`}}
          className={i <= stars ? 'text-yellow-400' : 'text-slate-700'}>
          ★
        </span>
      ))}
    </div>
  );
}

/** Unique stylized skyline artwork header for each of the 5 worlds */
function WorldArtworkBanner({worldId}: {worldId: WorldId}) {
  const theme = WORLD_THEMES[worldId];
  return (
    <div
      className="relative w-full h-20 overflow-hidden border-b border-white/10 flex items-end p-3"
      style={{
        background: `linear-gradient(135deg, #090d14 0%, ${theme.skyTop} 65%, ${theme.skyHorizon} 100%)`,
      }}>
      <svg
        viewBox="0 0 400 80"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full opacity-35 pointer-events-none">
        {worldId === 1 && (
          <path d="M0 80 L60 45 L130 62 L210 34 L290 58 L360 36 L400 50 L400 80 Z" fill="#090d14" />
        )}
        {worldId === 2 && (
          <>
            <circle cx="80" cy="48" r="24" fill="#ffffff" opacity="0.3" />
            <circle cx="120" cy="52" r="30" fill="#ffffff" opacity="0.25" />
            <circle cx="290" cy="44" r="28" fill="#ffffff" opacity="0.3" />
            <path d="M0 72 Q120 40 260 66 T400 52 L400 80 L0 80 Z" fill="#090d14" />
          </>
        )}
        {worldId === 3 && (
          <path d="M0 80 L45 25 L100 62 L160 18 L230 58 L300 22 L355 55 L400 28 L400 80 Z" fill="#090d14" />
        )}
        {worldId === 4 && (
          <>
            <circle cx="290" cy="40" r="26" fill="none" stroke={theme.accentColor} strokeWidth="4" />
            <path d="M0 75 L140 50 L260 60 L400 35 L400 80 L0 80 Z" fill="#090d14" />
          </>
        )}
        {worldId === 5 && (
          <>
            <line x1="0" y1="20" x2="400" y2="55" stroke="#facc15" strokeWidth="1.5" />
            <path d="M0 80 L80 35 L155 56 L225 14 L305 52 L380 18 L400 30 L400 80 Z" fill="#090d14" />
          </>
        )}
      </svg>
      <div className="relative z-10 w-full flex items-end justify-between gap-2">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
            WORLD {worldId} · {theme.subtitle}
          </div>
          <div
            style={{fontFamily: THEME.fontDisplay}}
            className="text-xl font-bold text-white uppercase tracking-wide leading-tight">
            {theme.name}
          </div>
        </div>
        <div className="px-2 py-0.5 bg-[#090d14]/85 border border-yellow-400/50 text-yellow-300 text-[10px] font-bold uppercase tracking-wider">
          {theme.difficulty}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const isMobile = useIsMobile();
  const showTouchControls = useTouchMode();
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());

  const [saveData, setSaveData] = useState<SaveProgress>(loadSaveProgress);
  const saveRef = useRef(saveData);
  saveRef.current = saveData;
  const [isAdPending, setIsAdPending] = useState(false);
  const [isAdMuted, setIsAdMuted] = useState(false);
  const cgReadyRef = useRef(false);

  useEffect(() => {
    cgLoadingStart();
    let mounted = true;
    initCrazyGames().then((ready) => {
      if (!mounted || !ready) return;
      cgReadyRef.current = true;
      const cloudRaw = cgDataGetItem(SAVE_STORAGE_KEY);
      if (cloudRaw) {
        setSaveData(parseSaveProgress(cloudRaw));
      }
    });
    return () => {
      mounted = false;
      cgGameplayStop();
    };
  }, []);

  useEffect(() => {
    cgDataSetItem(SAVE_STORAGE_KEY, JSON.stringify(saveData));
  }, [saveData]);

  const [audioStatus, setAudioStatus] = useState<AudioContextStatus>(() =>
    gameAudio.getAudioStatus(),
  );
  useEffect(() => {
    return gameAudio.subscribeStatus(setAudioStatus);
  }, []);

  useEffect(() => {
    const mix = saveData.audioMix ?? DEFAULT_AUDIO_MIX;
    gameAudio.setChannelVolumes({
      masterVolume: mix.masterVolume,
      engineVolume: mix.engineVolume,
      vehicleFxVolume: mix.vehicleFxVolume,
      environmentVolume: mix.environmentVolume,
      uiVolume: mix.uiVolume,
    });
    gameAudio.setMuted(saveData.sfxMuted || isAdMuted);
  }, [saveData.audioMix, saveData.sfxMuted, isAdMuted]);

  useEffect(() => {
    if (document.getElementById('skybound-fonts')) return;
    const link = document.createElement('link');
    link.id = 'skybound-fonts';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=Inter:wght@400;600;700&display=swap';
    document.head.appendChild(link);
  }, []);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(initialLevel, TOTAL_LEVELS);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);
  const [gameMode, setGameMode] = useState<GameMode>('career');
  const [cityWeather, setCityWeather] = useState<CityWeatherMode>('night');
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [menuTab, setMenuTab] = useState<MenuTab>('main');
  const [selectedWorldTab, setSelectedWorldTab] = useState<WorldId>(1);
  const [selectedPreviewLevelId, setSelectedPreviewLevelId] = useState<number>(1);
  const [levelSelectMode, setLevelSelectMode] = useState<'career' | 'timetrial'>('career');
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [howToPlaySource, setHowToPlaySource] = useState<'main' | 'pause' | 'settings'>('main');
  const [confirmResetSave, setConfirmResetSave] = useState(false);

  // Checkpoint resume state for Mission Failed
  const [resumeCheckpointIdx, setResumeCheckpointIdx] = useState(0);
  const [resumeElapsedSec, setResumeElapsedSec] = useState(0);
  const lastCheckpointRef = useRef<{idx: number; elapsed: number}>({idx: 0, elapsed: 0});

  const showcaseOrbitRef = useRef<ShowcaseOrbitState>({
    yaw: 0.68,
    pitch: 0.24,
    distance: 4.9,
    dragging: false,
    autoRotate: true,
    isGarage: false,
  });

  useEffect(() => {
    showcaseOrbitRef.current.isGarage = menuTab === 'garage';
  }, [menuTab]);

  const [bootProgress, setBootProgress] = useState(() =>
    new URLSearchParams(window.location.search).has('autoplay') || autoStartPending
      ? 100
      : 0,
  );
  useEffect(() => {
    if (bootProgress >= 100) return;
    const t = window.setInterval(() => {
      setBootProgress((p) => {
        if (p >= 100) {
          window.clearInterval(t);
          return 100;
        }
        return Math.min(100, p + 25);
      });
    }, 95);
    return () => window.clearInterval(t);
  }, [bootProgress]);

  useEffect(() => {
    if (bootProgress >= 100) {
      cgLoadingStop();
    }
  }, [bootProgress]);

  useEffect(() => {
    const isActiveGameplay =
      bootProgress >= 100 &&
      gameState.status === 'PLAYING' &&
      !isGameMenuOpen &&
      !isHowToPlayOpen &&
      !isAdPending;
    if (isActiveGameplay) {
      cgGameplayStart();
    } else {
      cgGameplayStop();
    }
  }, [
    bootProgress,
    gameState.status,
    isGameMenuOpen,
    isHowToPlayOpen,
    isAdPending,
  ]);

  const [feedbackToast, setFeedbackToast] = useState<GameplayFeedbackEvent | null>(null);
  const feedbackIdRef = useRef(0);
  const feedbackTimerRef = useRef<number | null>(null);

  const handleFeedback = useCallback((ev: Omit<GameplayFeedbackEvent, 'id'>) => {
    feedbackIdRef.current += 1;
    setFeedbackToast({...ev, id: feedbackIdRef.current});
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackToast(null);
    }, 1750);
  }, []);

  const [lastRunSummary, setLastRunSummary] = useState<{
    time: number;
    stars: number;
    bestTime: number;
    isNewBest: boolean;
    pointsEarned: number;
    creditsEarned: number;
    creditsBreakdown: string[];
    challengePassed?: boolean;
    unlockedWorld?: WorldId | null;
  } | null>(null);

  const telemetryRef = useRef<HudTelemetry>({
    speedKmh: 0,
    speedRatio: 0,
    rpmNorm: 0.2,
    elapsedTime: 0,
    activeCheckpoint: 0,
    totalCheckpoints: 0,
    progressPct: 0,
    airborne: false,
    falling: false,
    drifting: false,
    boostTimer: 0,
    cameraMode: saveData.cameraMode,
    gear: 1,
    damagePct: 0,
  });
  const [hud, setHud] = useState<HudTelemetry>(telemetryRef.current);

  useEffect(() => {
    if (gameState.status !== 'PLAYING' || isGameMenuOpen) return;
    const id = window.setInterval(() => {
      setHud({...telemetryRef.current});
    }, 75);
    return () => window.clearInterval(id);
  }, [gameState.status, isGameMenuOpen]);

  const resetTriggerRef = useRef(0);
  const camResetTriggerRef = useRef(0);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  useEffect(() => {
    const canHandleBackKey = ['PLAYING', 'PAUSED'].includes(gameState.status);
    (window as unknown as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
      cgHappytime();
    } else if (gameState.status === 'LEVEL_COMPLETE') {
      gameAudio.playLevelUpStinger();
    }
  }, [gameState.status]);

  const startRun = useCallback(
    (
      level: number,
      score: number,
      modeOverride?: GameMode,
      challengeId?: string | null,
      checkpointIdx = 0,
      elapsedOffset = 0,
    ) => {
      void gameAudio.unlockAudio();
      const targetMode = modeOverride ?? gameMode;
      const clampedLevel =
        targetMode === 'freedrive'
          ? 0
          : Math.max(1, Math.min(TOTAL_LEVELS, level));
      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedLevel;
      runWonRef.current = false;
      setResumeCheckpointIdx(checkpointIdx);
      setResumeElapsedSec(elapsedOffset);
      lastCheckpointRef.current = {idx: checkpointIdx, elapsed: elapsedOffset};
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setLastRunSummary(null);
      setFeedbackToast(null);
      if (modeOverride) setGameMode(modeOverride);
      if (challengeId !== undefined) setActiveChallengeId(challengeId);
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level: clampedLevel,
        score,
      }));
      setGameKey((prev) => prev + 1);
      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk, gameMode],
  );

  const initGame = useCallback(() => {
    gameAudio.playCrispClick();
    if (persistenceEnabled && !runWonRef.current) {
      startRun(
        gameStateRef.current.level || 1,
        levelStartScoreRef.current,
        'career',
        null,
      );
    } else {
      startRun(
        Math.min(saveRef.current.unlockedLevel, TOTAL_LEVELS),
        0,
        'career',
        null,
      );
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    gameAudio.playCrispClick();
    startRun(1, 0, 'career', null);
  }, [startRun]);

  const runAfterMidgameAd = useCallback(
    (action: () => void) => {
      if (isAdPending) return;
      setIsAdPending(true);
      cgRequestMidgameAd((muted) => setIsAdMuted(muted)).finally(() => {
        setIsAdMuted(false);
        setIsAdPending(false);
        action();
      });
    },
    [isAdPending],
  );

  usePlaygroundGameLifecycle(gameState, sdk);

  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      startRun(1, 0, 'career', null);
    }
  }, [startRun]);

  const handleTogglePause = useCallback(() => {
    if (gameStateRef.current.status !== 'PLAYING') return;
    gameAudio.playCrispClick();
    setIsGameMenuOpen((prev) => {
      const next = !prev;
      if (!next) setIsHowToPlayOpen(false);
      return next;
    });
  }, []);

  const handleCycleCamera = useCallback(() => {
    setSaveData((prev) => {
      const order: CameraMode[] = ['chase', 'hood', 'cockpit', 'cinematic'];
      const next = order[(order.indexOf(prev.cameraMode) + 1) % order.length];
      return {...prev, cameraMode: next};
    });
  }, []);

  const handleCycleCityWeather = useCallback(() => {
    gameAudio.playCrispClick();
    setCityWeather((prev) => {
      const idx = CITY_WEATHER_ORDER.indexOf(prev);
      const next = CITY_WEATHER_ORDER[(idx + 1) % CITY_WEATHER_ORDER.length];
      handleFeedback({
        label: CITY_ATMOSPHERES[next].label,
        sublabel: 'METROPOLIS ATMOSPHERE',
        tone: next === 'sunset' ? 'amber' : 'cyan',
      });
      return next;
    });
  }, [handleFeedback]);

  const handleResetVehicle = useCallback(() => {
    resetTriggerRef.current += 1;
  }, []);

  const handleCheckpointHit = useCallback((cpIndex: number, elapsedSec: number) => {
    lastCheckpointRef.current = {idx: cpIndex, elapsed: elapsedSec};
  }, []);

  const activeChallenge = useMemo(
    () => VEHICLE_CHALLENGES.find((c) => c.id === activeChallengeId) ?? null,
    [activeChallengeId],
  );
  const activeVehicleId: VehicleId =
    gameMode === 'challenges' && activeChallenge
      ? activeChallenge.requiredVehicle
      : saveData.selectedVehicle;

  const activeVehicleCustom: VehicleCustomization =
    saveData.vehicleCustoms[activeVehicleId] ??
    createDefaultVehicleCustomization(activeVehicleId);
  const activeVehicleColor = activeVehicleCustom.paintColor;

  const handleVehicleDamaged = useCallback(
    (zone: keyof VehicleDamageState, amount: number) => {
      setSaveData((prev) => {
        const cur =
          prev.vehicleCustoms[activeVehicleId] ??
          createDefaultVehicleCustomization(activeVehicleId);
        const nextDmg = {
          ...cur.damage,
          [zone]: Math.min(1, cur.damage[zone] + amount),
        };
        return {
          ...prev,
          vehicleCustoms: {
            ...prev.vehicleCustoms,
            [activeVehicleId]: {
              ...cur,
              damage: nextDmg,
            },
          },
        };
      });
    },
    [activeVehicleId],
  );

  const handleMissionFailed = useCallback((elapsedSec: number) => {
    setResumeElapsedSec(elapsedSec);
    setGameState((prev) => ({
      ...prev,
      status: 'GAME_OVER',
    }));
  }, []);

  const handleLevelFinish = useCallback(
    (elapsedSec: number) => {
      const curLevelId = gameStateRef.current.level;
      const lvlDef = getLevelById(curLevelId);
      const stars =
        elapsedSec <= lvlDef.parTime
          ? 3
          : elapsedSec <= lvlDef.silverTime
            ? 2
            : 1;
      const pointsEarned =
        stars * 300 + Math.max(50, Math.round(600 - elapsedSec * 8));

      const prevProg = saveRef.current.levels[curLevelId];
      const prevBest = prevProg?.bestTime ?? null;
      const isNewBest = prevBest === null || elapsedSec < prevBest;
      const bestTime = isNewBest ? elapsedSec : prevBest!;

      // Calculate Mission Credit Rewards
      let creditsEarned = 500;
      const breakdown: string[] = ['Stage Complete: +500 CR'];
      if (stars >= 2) {
        creditsEarned += 200;
        breakdown.push('Silver Time Bonus: +200 CR');
      }
      if (stars === 3) {
        creditsEarned += 400;
        breakdown.push('Gold Time Bonus: +400 CR');
        if ((prevProg?.stars ?? 0) < 3) {
          creditsEarned += 250;
          breakdown.push('First 3-Star Mastery: +250 CR');
        }
      }

      let challengePassed = false;
      if (gameMode === 'challenges' && activeChallengeId) {
        const ch = VEHICLE_CHALLENGES.find((c) => c.id === activeChallengeId);
        if (ch && elapsedSec <= ch.targetTime) {
          challengePassed = true;
          creditsEarned += ch.rewardCredits;
          breakdown.push(`Challenge Reward: +${ch.rewardCredits} CR`);
        }
      }

      const prevUnlocked = saveRef.current.unlockedLevel;
      const nextUnlocked =
        gameMode === 'career'
          ? Math.min(TOTAL_LEVELS, Math.max(prevUnlocked, curLevelId + 1))
          : prevUnlocked;

      const prevWorld = Math.ceil(prevUnlocked / 6);
      const nextWorld = Math.ceil(nextUnlocked / 6);
      const unlockedWorld =
        nextWorld > prevWorld ? (nextWorld as WorldId) : null;

      setSaveData((prev) => {
        const nextChallenges = {...prev.challengesCompleted};
        if (challengePassed && activeChallengeId) {
          const prevChBest = nextChallenges[activeChallengeId];
          if (prevChBest === undefined || elapsedSec < prevChBest) {
            nextChallenges[activeChallengeId] = elapsedSec;
          }
        }
        return {
          ...prev,
          credits: prev.credits + creditsEarned,
          unlockedLevel: nextUnlocked,
          levels: {
            ...prev.levels,
            [curLevelId]: {
              bestTime,
              stars: Math.max(prevProg?.stars ?? 0, stars),
              completed: true,
            },
          },
          challengesCompleted: nextChallenges,
        };
      });

      setLastRunSummary({
        time: elapsedSec,
        stars,
        bestTime,
        isNewBest,
        pointsEarned,
        creditsEarned,
        creditsBreakdown: breakdown,
        challengePassed,
        unlockedWorld,
      });

      const isFinalCareerLevel =
        gameMode === 'career' && curLevelId >= TOTAL_LEVELS;
      setGameState((prev) => ({
        ...prev,
        score: prev.score + pointsEarned,
        status: isFinalCareerLevel ? 'VICTORY' : 'LEVEL_COMPLETE',
      }));
    },
    [gameMode, activeChallengeId],
  );

  const activeLevel = useMemo(
    () => getLevelById(gameMode === 'freedrive' ? 0 : gameState.level),
    [gameMode, gameState.level],
  );

  const totalStarsEarned = useMemo(() => {
    return Object.values(saveData.levels).reduce(
      (acc, lp) => acc + (lp.stars || 0),
      0,
    );
  }, [saveData.levels]);

  const levelsCompletedCount = useMemo(() => {
    return Object.values(saveData.levels).filter((lp) => lp.completed).length;
  }, [saveData.levels]);

  const currentWorldNum = Math.min(
    5,
    Math.ceil(saveData.unlockedLevel / 6),
  ) as WorldId;

  const mix = saveData.audioMix ?? DEFAULT_AUDIO_MIX;
  const effectiveMusicVolume = Math.max(
    0,
    Math.min(1, mix.musicVolume * mix.masterVolume),
  );

  const isMusicPlaying =
    bootProgress >= 100 &&
    ['START', 'PLAYING', 'PAUSED', 'LEVEL_COMPLETE'].includes(gameState.status);

  const worldLevels = useMemo(
    () => LEVELS.filter((l) => l.worldId === selectedWorldTab),
    [selectedWorldTab],
  );

  const previewLevel = useMemo(
    () => getLevelById(selectedPreviewLevelId),
    [selectedPreviewLevelId],
  );

  const openHowToPlay = (source: 'main' | 'pause' | 'settings') => {
    gameAudio.playCrispClick();
    setHowToPlaySource(source);
    setIsHowToPlayOpen(true);
  };

  const closeHowToPlay = () => {
    gameAudio.playCrispClick();
    setIsHowToPlayOpen(false);
    if (howToPlaySource === 'settings') {
      setMenuTab('settings');
    }
  };

  const quitToMainMenu = () => {
    gameAudio.playCrispClick();
    gameAudio.stopEngineSound();
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setMenuTab('main');
    setGameState((prev) => ({...prev, status: 'START'}));
  };

  const updateMix = (patch: Partial<AudioMixSettings>) => {
    setSaveData((prev) => {
      const nextMix = {...(prev.audioMix ?? DEFAULT_AUDIO_MIX), ...patch};
      return {
        ...prev,
        audioMix: nextMix,
        musicVolume: nextMix.musicVolume,
        sfxVolume: nextMix.vehicleFxVolume,
      };
    });
  };

  const activeDmgPct = Math.round(
    getDamageSeverity(activeVehicleCustom.damage) * 100,
  );

  // Automatic lightweight quality scaling watchdog during active gameplay
  useEffect(() => {
    if (gameState.status !== 'PLAYING' || saveData.graphicsQuality === 'low') return;
    let rafId = 0;
    let lastTs = performance.now();
    let slowFrames = 0;
    const tick = (now: number) => {
      const dt = now - lastTs;
      lastTs = now;
      if (dt > 52 && dt < 400) {
        slowFrames += 1;
        if (slowFrames >= 90) {
          setSaveData((prev) => {
            const nextQ: GraphicsQuality =
              prev.graphicsQuality === 'high' ? 'medium' : 'low';
            return {...prev, graphicsQuality: nextQ};
          });
          return;
        }
      } else {
        slowFrames = Math.max(0, slowFrames - 2);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [gameState.status, saveData.graphicsQuality]);

  return (
    <div
      style={{fontFamily: THEME.fontBody}}
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-[#090d14] text-white select-none">
      <BackgroundMusic
        url={getConfig('backgroundMusicUrl')}
        isPlaying={isMusicPlaying && !isAdMuted}
        isMuted={saveData.musicMuted || isAdMuted}
        volume={effectiveMusicVolume}
      />

      {/* R3F 3D Viewport */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden">
        <Game
          key={gameKey}
          gameState={gameState}
          setGameState={setGameState}
          exitChat={exitChat}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          level={activeLevel}
          vehicleId={activeVehicleId}
          vehicleColor={activeVehicleColor}
          vehicleCustom={activeVehicleCustom}
          graphicsQuality={saveData.graphicsQuality}
          cityWeather={cityWeather}
          onCycleCityWeather={handleCycleCityWeather}
          isGarageView={gameState.status === 'START' && menuTab === 'garage'}
          isPausedOverlay={isGameMenuOpen || isHowToPlayOpen}
          cameraMode={saveData.cameraMode}
          onCycleCamera={handleCycleCamera}
          telemetryRef={telemetryRef}
          resetTriggerRef={resetTriggerRef}
          camResetTriggerRef={camResetTriggerRef}
          showcaseOrbitRef={showcaseOrbitRef}
          initialCheckpointIdx={resumeCheckpointIdx}
          initialElapsedSec={resumeElapsedSec}
          onCheckpointHit={handleCheckpointHit}
          onLevelFinish={handleLevelFinish}
          onMissionFailed={handleMissionFailed}
          onVehicleDamaged={handleVehicleDamaged}
          onTogglePause={handleTogglePause}
          onFeedback={handleFeedback}
        />

        {/* ================================================================ */}
        {/* GAMEPLAY HUD                                                     */}
        {/* ================================================================ */}
        {gameState.status === 'PLAYING' && (
          <div className="absolute inset-0 pointer-events-none z-10 flex flex-col justify-between p-2.5">
            {/* Top Row (responsive, zero horizontal overflow) */}
            <div className="flex items-start justify-between gap-2 w-full max-w-full overflow-x-hidden">
              <div className="bg-[#090d14]/82 border-l-4 border-cyan-400 border-y border-r border-white/15 px-2.5 py-1.5 backdrop-blur-md shadow-xl flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-400 truncate">
                    {activeLevel.isFreeDrive
                      ? 'AURELIA BAY METROPOLIS'
                      : gameMode === 'timetrial'
                        ? `TIME TRIAL · W${activeLevel.worldId}-${activeLevel.levelInWorld}`
                        : `WORLD ${activeLevel.worldId} · STAGE ${activeLevel.levelInWorld}`}
                  </div>
                  <div
                    style={{fontFamily: THEME.fontDisplay}}
                    className="text-xs md:text-sm font-bold text-white uppercase tracking-wide truncate">
                    {activeLevel.isFreeDrive
                      ? (hud.districtName ?? activeLevel.name)
                      : activeLevel.name}
                  </div>
                </div>

                {activeLevel.isFreeDrive && (
                  <div className="border-l border-white/15 pl-2 flex items-center gap-1.5 pointer-events-auto">
                    <button
                      type="button"
                      onClick={handleCycleCityWeather}
                      className="min-h-[34px] px-2.5 py-1 bg-[#111827] hover:bg-slate-800 border border-cyan-400/50 text-[10px] font-bold uppercase tracking-wider text-yellow-300">
                      SKY: {CITY_ATMOSPHERES[cityWeather].label}
                    </button>
                  </div>
                )}

                {/* Compact Speed Pill when touch controls occupy bottom corners */}
                {showTouchControls && (
                  <div className="border-l border-white/15 pl-2 flex items-center gap-2 pointer-events-auto">
                    <span
                      style={{fontFamily: THEME.fontDisplay}}
                      className="text-sm font-bold text-white tabular-nums">
                      {hud.speedKmh} <span className="text-[9px] text-slate-400">KM/H</span>
                    </span>
                    <span className="text-[10px] font-bold text-yellow-400">
                      {hud.gear === 0 ? 'R' : `G${hud.gear}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        handleCycleCamera();
                      }}
                      className="px-2 py-1 bg-[#111827] border border-white/20 text-[9px] font-bold text-cyan-300 uppercase">
                      {saveData.cameraMode}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetVehicle}
                      className="px-2 py-1 bg-[#111827] border border-yellow-400/40 text-[9px] font-bold text-yellow-300 uppercase">
                      RST
                    </button>
                  </div>
                )}

                {/* Quick Audio Mute Toggle */}
                <button
                  type="button"
                  aria-label="Toggle Sound"
                  onClick={() => {
                    void gameAudio.unlockAudio();
                    const nextMuted = gameAudio.toggleMute();
                    setSaveData((p) => ({
                      ...p,
                      sfxMuted: nextMuted,
                      musicMuted: nextMuted,
                    }));
                  }}
                  className="pointer-events-auto min-w-[34px] min-h-[34px] px-2 py-1 bg-[#111827] hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center justify-center">
                  {saveData.sfxMuted ? (
                    <VolumeX size={14} className="text-rose-400" />
                  ) : (
                    <Volume2 size={14} className="text-cyan-400" />
                  )}
                </button>

                {!activeLevel.isFreeDrive && (
                  <>
                    <div className="border-l border-white/15 pl-2.5">
                      <div className="text-[9px] uppercase tracking-widest text-slate-400">
                        TIME
                      </div>
                      <div className="text-xs md:text-sm font-mono font-bold text-yellow-300 tabular-nums">
                        {formatRaceTime(hud.elapsedTime)}
                      </div>
                    </div>

                    <div className="hidden sm:block border-l border-white/15 pl-2.5">
                      <div className="text-[9px] uppercase tracking-widest text-slate-400">
                        GOLD
                      </div>
                      <div className="text-xs font-mono font-semibold text-slate-200 tabular-nums">
                        {formatRaceTime(activeLevel.parTime)}
                      </div>
                    </div>

                    <div className="border-l border-white/15 pl-2.5">
                      <div className="text-[9px] uppercase tracking-widest text-slate-400">
                        CP
                      </div>
                      <div className="text-xs font-bold text-emerald-400 tabular-nums">
                        {hud.activeCheckpoint}/{hud.totalCheckpoints}
                      </div>
                    </div>

                    <div className="border-l border-white/15 pl-2.5 min-w-[68px]">
                      <div className="flex items-center justify-between text-[9px] uppercase tracking-widest text-slate-400 mb-0.5">
                        <span>POS</span>
                        <span className="text-cyan-300 font-mono">
                          {hud.progressPct}%
                        </span>
                      </div>
                      <div className="w-16 h-1.5 bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-cyan-400 transition-all duration-100"
                          style={{width: `${hud.progressPct}%`}}
                        />
                      </div>
                    </div>
                  </>
                )}

                {activeDmgPct > 0 && (
                  <div className="border-l border-white/15 pl-2.5">
                    <div className="text-[9px] uppercase tracking-widest text-rose-400">
                      DMG
                    </div>
                    <div className="text-xs font-mono font-bold text-rose-300">
                      {activeDmgPct}%
                    </div>
                  </div>
                )}
              </div>

              {/* Exclusive Top-Right Pause Button */}
              <div className="p-0.5 shrink-0 pointer-events-auto">
                <button
                  type="button"
                  aria-label="Pause Menu"
                  data-testid="pause-menu-button"
                  onClick={handleTogglePause}
                  className="min-w-[48px] min-h-[48px] px-3.5 py-2 bg-[#090d14]/85 hover:bg-slate-800 border border-white/20 text-white text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-1.5 shadow-lg">
                  <Pause size={15} />
                  <span>PAUSE</span>
                </button>
              </div>
            </div>

            {/* Transient Gameplay Feedback Toast */}
            {feedbackToast && (
              <div className="self-center pointer-events-none animate-pulse">
                <div
                  className={`px-5 py-2 bg-[#090d14]/90 border-l-4 border-r-4 backdrop-blur-md text-center shadow-2xl ${
                    feedbackToast.tone === 'emerald'
                      ? 'border-emerald-400 text-emerald-300'
                      : feedbackToast.tone === 'amber'
                        ? 'border-yellow-400 text-yellow-300'
                        : feedbackToast.tone === 'rose'
                          ? 'border-rose-500 text-rose-300'
                          : 'border-cyan-400 text-cyan-300'
                  }`}>
                  <div
                    style={{fontFamily: THEME.fontDisplay}}
                    className="text-base md:text-lg font-bold tracking-widest uppercase">
                    {feedbackToast.label}
                  </div>
                  {feedbackToast.sublabel && (
                    <div className="text-[10px] font-mono text-white/90 tracking-wider">
                      {feedbackToast.sublabel}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Bottom Row: Radial Racing Instrument Speedometer (hidden from bottom-right touch zone while touch controls are active) */}
            {!showTouchControls && (
              <div className="flex items-end justify-end w-full">
                <RacingInstrumentCluster
                  hud={hud}
                  cameraMode={saveData.cameraMode}
                  onCycleCamera={handleCycleCamera}
                  onReset={handleResetVehicle}
                  compact={isMobile}
                />
              </div>
            )}
          </div>
        )}

        {/* Two-Thumb Touch Controls (input-following visibility, zero overlap with HUD) */}
        {gameState.status === 'PLAYING' &&
          showTouchControls &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && <MobileControls inputRef={sharedInputRef} />}

        {/* Desktop Controls Hint */}
        {gameState.status === 'PLAYING' &&
          !showTouchControls &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && (
            <div className="absolute bottom-2 left-3 pointer-events-none z-10 text-[10px] tracking-wider uppercase text-slate-300/85 bg-[#090d14]/70 border border-white/10 px-2.5 py-1">
              WASD/Arrows: Drive · Space: Handbrake · R: Reset · C: Camera · RMB Drag: 360° Look · Scroll: Zoom
              {activeLevel.isFreeDrive ? ' · V: Weather' : ''} · Esc: Pause
            </div>
          )}
      </div>

      {/* ================================================================== */}
      {/* LOADING SCREEN                                                     */}
      {/* ================================================================== */}
      {bootProgress < 100 && (
        <div className="fixed inset-0 z-50 bg-[#090d14] flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-md bg-[#111827] border-l-4 border-cyan-400 p-8 flex flex-col shadow-2xl">
            <div className="text-[10px] font-bold tracking-widest text-yellow-400 uppercase mb-1">
              AERIAL RACING CHAMPIONSHIP
            </div>
            <h1
              style={{fontFamily: THEME.fontDisplay}}
              className="text-4xl font-bold tracking-wider text-white mb-4">
              SKYBOUND RUSH
            </h1>
            <div className="w-full h-2 bg-slate-800 overflow-hidden mb-2">
              <div
                className="h-full bg-cyan-400 transition-all duration-150"
                style={{width: `${bootProgress}%`}}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>INITIALIZING PHYSICS &amp; ENGINE AUDIO</span>
              <span className="text-cyan-300">{bootProgress}%</span>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* REDESIGNED FULL-SCREEN AUTOMOTIVE STUDIO GARAGE                    */}
      {/* ================================================================== */}
      {bootProgress >= 100 &&
        gameState.status === 'START' &&
        !autoStartPending &&
        menuTab === 'garage' && (
          <GarageView
            saveData={saveData}
            setSaveData={setSaveData}
            orbitRef={showcaseOrbitRef}
            isMobile={isMobile}
            onBack={() => setMenuTab('main')}
            onRace={() =>
              startRun(
                Math.min(saveData.unlockedLevel, TOTAL_LEVELS),
                0,
                'career',
                null,
              )
            }
          />
        )}

      {/* ================================================================== */}
      {/* MAIN MENU & SUB-SCREENS (Levels / Challenges / Settings)           */}
      {/* ================================================================== */}
      {bootProgress >= 100 &&
        gameState.status === 'START' &&
        !autoStartPending &&
        menuTab !== 'garage' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Skybound Rush Menu"
            data-overlay-container=""
            data-playground-modal="true"
            className="fixed inset-0 z-40 overflow-y-auto touch-auto pointer-events-auto"
            style={{
              background:
                menuTab === 'main'
                  ? 'linear-gradient(90deg, rgba(9,13,20,0.92) 0%, rgba(9,13,20,0.68) 44%, rgba(9,13,20,0.08) 100%)'
                  : 'rgba(9,13,20,0.86)',
            }}>
            <div className="min-h-full flex flex-col justify-between p-4 md:p-6">
              {/* Top Telemetry Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-8 bg-cyan-400" />
                  <div>
                    <h1
                      style={{fontFamily: THEME.fontDisplay}}
                      className="text-2xl md:text-3xl font-bold tracking-wider text-white leading-none">
                      {getConfig('title').toUpperCase()}
                    </h1>
                    <div className="text-[10px] uppercase tracking-widest text-cyan-300 mt-0.5">
                      SUSPENDED SKYWAY CHAMPIONSHIP
                    </div>
                  </div>
                </div>

                {/* Progress, Credits & Audio Status */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="bg-[#111827]/90 border border-white/15 px-3 py-1.5 flex items-center gap-3 md:gap-4">
                    <div>
                      <span className="text-[9px] text-yellow-400 uppercase block font-bold">
                        CREDITS
                      </span>
                      <span className="font-bold text-white font-mono">
                        {saveData.credits.toLocaleString()} CR
                      </span>
                    </div>
                    <div className="border-l border-white/10 pl-3">
                      <span className="text-[9px] text-slate-400 uppercase block">
                        STARS
                      </span>
                      <span className="font-bold text-yellow-300 font-mono">
                        {totalStarsEarned}/{TOTAL_LEVELS * 3} ★
                      </span>
                    </div>
                    <div className="border-l border-white/10 pl-3">
                      <span className="text-[9px] text-slate-400 uppercase block">
                        CLEARED
                      </span>
                      <span className="font-bold text-white font-mono">
                        {levelsCompletedCount}/{TOTAL_LEVELS}
                      </span>
                    </div>
                    <div className="hidden sm:block border-l border-white/10 pl-3">
                      <span className="text-[9px] text-slate-400 uppercase block">
                        WORLD
                      </span>
                      <span className="font-bold text-cyan-300 font-mono">
                        W{currentWorldNum}
                      </span>
                    </div>
                    <div className="hidden sm:block border-l border-white/10 pl-3">
                      <span className="text-[9px] text-slate-400 uppercase block">
                        GARAGE
                      </span>
                      <span className="font-bold text-white font-mono">
                        {saveData.ownedVehicles.length}/{VEHICLE_ORDER.length}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void gameAudio.unlockAudio();
                      gameAudio.playCrispClick();
                    }}
                    className={`min-h-[42px] px-3 py-2 border text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                      audioStatus === 'active'
                        ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-300'
                        : 'bg-yellow-950/80 border-yellow-400/70 text-yellow-300'
                    }`}>
                    <Volume2 size={14} />
                    {audioStatus === 'active'
                      ? 'AUDIO ACTIVE'
                      : audioStatus === 'loading'
                        ? 'LOADING AUDIO...'
                        : 'ENABLE AUDIO'}
                  </button>
                </div>
              </div>

              {/* MAIN MENU RAIL */}
              {menuTab === 'main' && (
                <div className="my-auto py-4 flex flex-col md:flex-row items-stretch md:items-end justify-between gap-6">
                  <div className="w-full max-w-sm flex flex-col gap-2">
                    <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-1 flex items-center justify-between">
                      <span>
                        RIDE:{' '}
                        <span className="text-white font-bold">
                          {VEHICLES[saveData.selectedVehicle].name}
                        </span>
                      </span>
                      {activeDmgPct > 0 && (
                        <span className="text-rose-400 font-bold">
                          DMG {activeDmgPct}%
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      autoFocus
                      data-testid="start-button"
                      onClick={() =>
                        startRun(
                          Math.min(saveData.unlockedLevel, TOTAL_LEVELS),
                          0,
                          'career',
                          null,
                        )
                      }
                      className="w-full min-h-[50px] bg-cyan-500 hover:bg-cyan-400 text-[#090d14] font-bold text-base tracking-wider uppercase px-5 py-3 flex items-center justify-between shadow-lg transition-colors">
                      <span>CONTINUE · STAGE {saveData.unlockedLevel}</span>
                      <Play size={18} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setLevelSelectMode('career');
                        setSelectedWorldTab(currentWorldNum);
                        setSelectedPreviewLevelId(saveData.unlockedLevel);
                        setMenuTab('levels');
                      }}
                      className="w-full min-h-[48px] bg-[#111827]/90 hover:bg-slate-800 border-l-2 border-cyan-400 border-y border-r border-white/10 text-white font-bold text-sm tracking-wider uppercase px-5 py-2.5 flex items-center justify-between transition-colors">
                      <span>PLAY · LEVEL SELECT</span>
                      <Trophy size={16} className="text-cyan-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setMenuTab('garage');
                      }}
                      className="w-full min-h-[48px] bg-[#111827]/90 hover:bg-slate-800 border-l-2 border-white/20 hover:border-cyan-400 border-y border-r border-white/10 text-white font-bold text-sm tracking-wider uppercase px-5 py-2.5 flex items-center justify-between transition-colors">
                      <span>VEHICLE GARAGE &amp; TUNING</span>
                      <Zap size={16} className="text-yellow-400" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setLevelSelectMode('timetrial');
                        setSelectedWorldTab(1);
                        setSelectedPreviewLevelId(1);
                        setMenuTab('levels');
                      }}
                      className="w-full min-h-[48px] bg-[#111827]/90 hover:bg-slate-800 border-l-2 border-white/20 hover:border-yellow-400 border-y border-r border-white/10 text-white font-bold text-sm tracking-wider uppercase px-5 py-2.5 flex items-center justify-between transition-colors">
                      <span>TIME TRIAL</span>
                      <span className="text-[11px] text-yellow-400 font-mono">
                        BESTS
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => startRun(0, 0, 'freedrive', null)}
                      className="w-full min-h-[48px] bg-[#111827]/90 hover:bg-slate-800 border-l-2 border-emerald-400 border-y border-r border-white/10 text-white font-bold text-sm tracking-wider uppercase px-5 py-2.5 flex items-center justify-between transition-colors">
                      <span>FREE DRIVE · OPEN WORLD</span>
                      <span className="text-[11px] text-emerald-400 font-mono">
                        METROPOLIS
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setMenuTab('challenges');
                        }}
                        className="min-h-[48px] bg-[#111827]/90 hover:bg-slate-800 border border-white/15 text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center justify-center gap-1.5">
                        <Gamepad size={14} className="text-cyan-400" /> Challenges
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setMenuTab('settings');
                        }}
                        className="min-h-[48px] bg-[#111827]/90 hover:bg-slate-800 border border-white/15 text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center justify-center gap-1.5">
                        <Settings size={14} className="text-slate-300" /> Settings
                      </button>
                    </div>
                  </div>

                  {/* Right Side Callout */}
                  <div className="hidden md:flex flex-col items-end text-right pointer-events-none">
                    <div className="bg-[#090d14]/75 border-r-4 border-cyan-400 px-4 py-2 backdrop-blur-sm">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-yellow-400">
                        {VEHICLES[saveData.selectedVehicle].categoryLabel}
                      </div>
                      <div
                        style={{fontFamily: THEME.fontDisplay}}
                        className="text-xl font-bold text-white uppercase">
                        {VEHICLES[saveData.selectedVehicle].name}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* LEVEL SELECTION SCREEN */}
              {menuTab === 'levels' && (
                <div className="my-auto py-3 w-full max-w-5xl mx-auto flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setMenuTab('main');
                      }}
                      className="min-h-[44px] px-3.5 py-2 bg-[#111827] hover:bg-slate-800 border border-white/20 text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                      <Home size={14} /> Main Menu
                    </button>

                    <div className="flex items-center border border-white/15 bg-[#111827]">
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setLevelSelectMode('career');
                        }}
                        className={`min-h-[40px] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider ${
                          levelSelectMode === 'career'
                            ? 'bg-cyan-500 text-[#090d14]'
                            : 'text-slate-300 hover:text-white'
                        }`}>
                        Career Mode
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setLevelSelectMode('timetrial');
                        }}
                        className={`min-h-[40px] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider ${
                          levelSelectMode === 'timetrial'
                            ? 'bg-yellow-400 text-[#090d14]'
                            : 'text-slate-300 hover:text-white'
                        }`}>
                        Time Trial
                      </button>
                    </div>
                  </div>

                  {/* 5 World Tabs */}
                  <div className="grid grid-cols-5 gap-1.5">
                    {([1, 2, 3, 4, 5] as WorldId[]).map((wId) => {
                      const wTheme = WORLD_THEMES[wId];
                      const active = selectedWorldTab === wId;
                      const wLevels = LEVELS.filter((l) => l.worldId === wId);
                      const wStars = wLevels.reduce(
                        (s, l) => s + (saveData.levels[l.id]?.stars ?? 0),
                        0,
                      );
                      return (
                        <button
                          key={wId}
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setSelectedWorldTab(wId);
                            setSelectedPreviewLevelId((wId - 1) * 6 + 1);
                          }}
                          className={`min-h-[54px] p-2 border text-left transition-colors ${
                            active
                              ? 'bg-[#111827] border-cyan-400 border-b-4'
                              : 'bg-[#090d14]/85 border-white/15 hover:border-white/35'
                          }`}>
                          <div className="flex items-center justify-between text-[10px] font-bold">
                            <span className="text-cyan-400">W{wId}</span>
                            <span className="text-yellow-300 font-mono">
                              {wStars}/18★
                            </span>
                          </div>
                          <div className="text-xs font-bold text-white truncate">
                            {wTheme.name}
                          </div>
                          <div className="text-[9px] uppercase tracking-wider text-slate-400 truncate">
                            {wTheme.difficulty}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="bg-[#111827]/95 border border-white/15 shadow-2xl overflow-hidden">
                    <WorldArtworkBanner worldId={selectedWorldTab} />

                    <div className="grid grid-cols-1 md:grid-cols-12">
                      <div className="md:col-span-7 divide-y divide-white/10 border-b md:border-b-0 md:border-r border-white/10">
                        {worldLevels.map((lvl) => {
                          const prog = saveData.levels[lvl.id];
                          const unlocked =
                            levelSelectMode === 'timetrial' ||
                            lvl.id <= saveData.unlockedLevel;
                          const isSelected = selectedPreviewLevelId === lvl.id;
                          return (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => {
                                gameAudio.playCrispClick();
                                setSelectedPreviewLevelId(lvl.id);
                              }}
                              className={`w-full min-h-[50px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                                isSelected
                                  ? 'bg-cyan-950/50 border-l-4 border-cyan-400'
                                  : 'hover:bg-white/5 border-l-4 border-transparent'
                              } ${!unlocked ? 'opacity-50' : ''}`}>
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  style={{fontFamily: THEME.fontDisplay}}
                                  className="text-sm font-bold text-cyan-400 w-9 shrink-0">
                                  {lvl.worldId}-{lvl.levelInWorld}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-white truncate">
                                    {lvl.name}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {prog?.completed
                                      ? 'CLEARED'
                                      : unlocked
                                        ? 'READY'
                                        : 'LOCKED'}
                                    {' · '}
                                    {prog?.bestTime
                                      ? `BEST ${formatRaceTime(prog.bestTime)}`
                                      : `GOLD ${formatRaceTime(lvl.parTime)}`}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <StarsRow stars={prog?.stars ?? 0} size={14} />
                                {!unlocked && (
                                  <span className="text-[9px] px-1.5 py-0.5 bg-slate-800 border border-slate-600 text-slate-300 font-bold uppercase">
                                    LOCKED
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="md:col-span-5 p-3.5 flex flex-col justify-between gap-3 bg-[#090d14]/75">
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
                              3D TRACK PREVIEW · STAGE {previewLevel.worldId}-
                              {previewLevel.levelInWorld}
                            </span>
                            <span className="text-[10px] font-bold uppercase text-yellow-300">
                              {previewLevel.difficultyLabel}
                            </span>
                          </div>

                          <TrackPreview3D level={previewLevel} />

                          <p className="text-xs text-slate-300 leading-snug">
                            {previewLevel.description}
                          </p>

                          <div className="grid grid-cols-3 gap-1.5 text-center bg-[#111827] border border-white/10 p-2">
                            <div>
                              <div className="text-[9px] text-yellow-400 uppercase font-bold">
                                ★★★ GOLD
                              </div>
                              <div className="text-xs font-mono text-white">
                                &lt; {formatRaceTime(previewLevel.parTime)}
                              </div>
                            </div>
                            <div className="border-x border-white/10">
                              <div className="text-[9px] text-slate-300 uppercase font-bold">
                                ★★ SILVER
                              </div>
                              <div className="text-xs font-mono text-white">
                                &lt; {formatRaceTime(previewLevel.silverTime)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9px] text-cyan-400 uppercase font-bold">
                                YOUR BEST
                              </div>
                              <div className="text-xs font-mono text-white">
                                {saveData.levels[previewLevel.id]?.bestTime
                                  ? formatRaceTime(
                                      saveData.levels[previewLevel.id]!.bestTime!,
                                    )
                                  : '--:--.--'}
                              </div>
                            </div>
                          </div>
                        </div>

                        {(() => {
                          const canLaunch =
                            levelSelectMode === 'timetrial' ||
                            previewLevel.id <= saveData.unlockedLevel;
                          return (
                            <button
                              type="button"
                              disabled={!canLaunch}
                              onClick={() =>
                                startRun(
                                  previewLevel.id,
                                  0,
                                  levelSelectMode,
                                  null,
                                )
                              }
                              className={`w-full min-h-[48px] font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 ${
                                canLaunch
                                  ? 'bg-cyan-500 hover:bg-cyan-400 text-[#090d14]'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}>
                              <Play size={16} />
                              {canLaunch
                                ? `LAUNCH STAGE ${previewLevel.worldId}-${previewLevel.levelInWorld}`
                                : 'COMPLETE PREVIOUS STAGE TO UNLOCK'}
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* VEHICLE CHALLENGES VIEW */}
              {menuTab === 'challenges' && (
                <div className="my-auto py-3 w-full max-w-2xl mx-auto bg-[#111827]/95 border border-white/15 p-5 flex flex-col gap-3 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setMenuTab('main');
                      }}
                      className="min-h-[44px] px-3 py-1.5 bg-[#090d14] hover:bg-slate-800 border border-white/20 text-xs font-bold uppercase text-slate-200 flex items-center gap-1.5">
                      <Home size={14} /> Main Menu
                    </button>
                    <span
                      style={{fontFamily: THEME.fontDisplay}}
                      className="text-base font-bold uppercase tracking-wider text-yellow-400">
                      VEHICLE CHALLENGES
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {VEHICLE_CHALLENGES.map((ch) => {
                      const doneTime = saveData.challengesCompleted[ch.id];
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() =>
                            startRun(ch.levelId, 0, 'challenges', ch.id)
                          }
                          className="min-h-[58px] p-3 bg-[#090d14] hover:bg-slate-900 border border-white/15 hover:border-cyan-400 flex items-center justify-between text-left transition-colors">
                          <div>
                            <div className="text-sm font-bold text-white">
                              {ch.title}{' '}
                              <span className="text-xs text-cyan-400 uppercase">
                                [{VEHICLES[ch.requiredVehicle].name}]
                              </span>
                            </div>
                            <div className="text-xs text-slate-400">
                              {ch.description} · Target &lt; {ch.targetTime}s ·{' '}
                              <span className="text-yellow-300 font-bold">
                                +{ch.rewardCredits} CR
                              </span>
                            </div>
                          </div>
                          <span
                            className={`text-xs font-mono font-bold px-2.5 py-1 border ${
                              doneTime !== undefined
                                ? 'border-emerald-400 text-emerald-300 bg-emerald-950/60'
                                : 'border-yellow-400/60 text-yellow-300'
                            }`}>
                            {doneTime !== undefined
                              ? `★ ${formatRaceTime(doneTime)}`
                              : 'RACE'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SETTINGS & GRAPHICS / MULTI-CHANNEL AUDIO MIXER */}
              {menuTab === 'settings' && (
                <div className="my-auto py-3 w-full max-w-xl mx-auto bg-[#111827]/95 border border-white/15 p-5 flex flex-col gap-3 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setMenuTab('main');
                      }}
                      className="min-h-[44px] px-3 py-1.5 bg-[#090d14] hover:bg-slate-800 border border-white/20 text-xs font-bold uppercase text-slate-200 flex items-center gap-1.5">
                      <Home size={14} /> Main Menu
                    </button>
                    <span
                      style={{fontFamily: THEME.fontDisplay}}
                      className="text-base font-bold uppercase tracking-wider text-cyan-400">
                      AUDIO, GRAPHICS &amp; SETTINGS
                    </span>
                  </div>

                  {/* Global Mute Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void gameAudio.unlockAudio();
                        gameAudio.playCrispClick();
                        setSaveData((p) => ({...p, musicMuted: !p.musicMuted}));
                      }}
                      className="min-h-[44px] py-2 px-3 bg-[#090d14] border border-white/15 text-xs font-bold uppercase flex items-center justify-center gap-2">
                      {saveData.musicMuted ? (
                        <VolumeX size={14} className="text-rose-400" />
                      ) : (
                        <Volume2 size={14} className="text-cyan-400" />
                      )}
                      Music: {saveData.musicMuted ? 'Muted' : 'Active'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void gameAudio.unlockAudio();
                        const nextMuted = gameAudio.toggleMute();
                        setSaveData((p) => ({...p, sfxMuted: nextMuted}));
                      }}
                      className="min-h-[44px] py-2 px-3 bg-[#090d14] border border-white/15 text-xs font-bold uppercase flex items-center justify-center gap-2">
                      {saveData.sfxMuted ? (
                        <VolumeX size={14} className="text-rose-400" />
                      ) : (
                        <Volume2 size={14} className="text-yellow-400" />
                      )}
                      Engine &amp; SFX: {saveData.sfxMuted ? 'Muted' : 'Active'}
                    </button>
                  </div>

                  {/* Independent Channel Sliders */}
                  <div className="bg-[#090d14] border border-white/10 p-3.5 space-y-2">
                    {(
                      [
                        ['Master Volume', 'masterVolume', 'accent-white'],
                        ['Engine Volume', 'engineVolume', 'accent-cyan-400'],
                        ['Vehicle Effects', 'vehicleFxVolume', 'accent-yellow-400'],
                        ['Environment', 'environmentVolume', 'accent-emerald-400'],
                        ['Music', 'musicVolume', 'accent-sky-400'],
                        ['UI Sounds', 'uiVolume', 'accent-slate-300'],
                      ] as const
                    ).map(([label, key, accent]) => (
                      <div key={key} className="flex items-center gap-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 w-32 shrink-0">
                          {label}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={mix[key]}
                          onChange={(e) => {
                            void gameAudio.unlockAudio();
                            updateMix({[key]: parseFloat(e.target.value)});
                          }}
                          className={`flex-1 ${accent}`}
                        />
                        <span className="text-xs font-mono text-white w-10 text-right">
                          {Math.round(mix[key] * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Graphics Quality (Low / Medium / High) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Graphics Quality
                    </span>
                    <div className="flex gap-1.5">
                      {(['low', 'medium', 'high'] as GraphicsQuality[]).map(
                        (gq) => (
                          <button
                            key={gq}
                            type="button"
                            onClick={() => {
                              gameAudio.playCrispClick();
                              setSaveData((p) => ({
                                ...p,
                                graphicsQuality: gq,
                              }));
                            }}
                            className={`min-h-[38px] px-3 py-1.5 text-xs font-bold uppercase border ${
                              saveData.graphicsQuality === gq
                                ? 'bg-yellow-400 text-[#090d14] border-yellow-300'
                                : 'bg-[#090d14] text-slate-300 border-white/15'
                            }`}>
                            {gq}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  {/* Default Camera Mode */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Camera Mode
                    </span>
                    <div className="flex gap-1.5">
                      {(['chase', 'hood', 'cockpit', 'cinematic'] as CameraMode[]).map(
                        (cm) => (
                          <button
                            key={cm}
                            type="button"
                            onClick={() => {
                              gameAudio.playCrispClick();
                              setSaveData((p) => ({...p, cameraMode: cm}));
                            }}
                            className={`min-h-[38px] px-3 py-1.5 text-xs font-bold uppercase border ${
                              saveData.cameraMode === cm
                                ? 'bg-cyan-500 text-[#090d14] border-cyan-300'
                                : 'bg-[#090d14] text-slate-300 border-white/15'
                            }`}>
                            {cm}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  {/* How to Play & Reset Save */}
                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5 gap-2">
                    <button
                      type="button"
                      onClick={() => openHowToPlay('settings')}
                      className="min-h-[44px] px-3.5 py-2 bg-[#090d14] hover:bg-slate-800 border border-white/20 text-xs font-bold uppercase text-cyan-300">
                      How to Play
                    </button>
                    {!confirmResetSave ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResetSave(true)}
                        className="min-h-[44px] px-3.5 py-2 bg-rose-950/70 hover:bg-rose-900 border border-rose-700 text-xs font-bold uppercase text-rose-300">
                        Reset Progress
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSaveData(createDefaultSave());
                          setConfirmResetSave(false);
                        }}
                        className="min-h-[44px] px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold uppercase text-white">
                        Confirm Clear Save
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Subtle Bottom Footer Hint */}
              <div className="text-[10px] uppercase tracking-widest text-slate-500 flex items-center justify-between pt-2">
                <span>CONTROLS: WASD / ARROWS · SPACE HANDBRAKE · R RESET · C CAMERA</span>
                <button
                  type="button"
                  onClick={() => openHowToPlay('main')}
                  className="text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-1 min-h-[32px]">
                  <Info size={12} /> HOW TO PLAY
                </button>
              </div>
            </div>
          </div>
        )}

      {/* ================================================================== */}
      {/* PAUSE MENU OVERLAY                                                 */}
      {/* ================================================================== */}
      {isGameMenuOpen && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-sm max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#090d14] border-l-4 border-cyan-400 border-y border-r border-white/20 p-5 shadow-2xl flex flex-col gap-2.5">
            <div className="text-center">
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
                {activeLevel.isFreeDrive
                  ? 'FREE DRIVE'
                  : `WORLD ${activeLevel.worldId} · STAGE ${activeLevel.levelInWorld}`}
              </div>
              <h2
                style={{fontFamily: THEME.fontDisplay}}
                className="text-3xl font-bold text-white tracking-wider uppercase">
                PAUSED
              </h2>
            </div>

            <button
              type="button"
              autoFocus
              onClick={handleTogglePause}
              className="w-full min-h-[48px] bg-cyan-500 hover:bg-cyan-400 text-[#090d14] font-bold text-sm uppercase tracking-wider py-2.5 flex items-center justify-center gap-2">
              <Play size={17} /> RESUME RACE
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setSaveData((p) => ({...p, musicMuted: !p.musicMuted}));
                }}
                className="min-h-[44px] bg-[#111827] hover:bg-slate-800 border border-white/15 px-3 py-2 text-xs font-bold uppercase flex items-center justify-center gap-1.5">
                {saveData.musicMuted ? (
                  <VolumeX size={14} className="text-rose-400" />
                ) : (
                  <Volume2 size={14} className="text-cyan-400" />
                )}
                Music: {saveData.musicMuted ? 'Off' : 'On'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextMuted = gameAudio.toggleMute();
                  setSaveData((p) => ({...p, sfxMuted: nextMuted}));
                }}
                className="min-h-[44px] bg-[#111827] hover:bg-slate-800 border border-white/15 px-3 py-2 text-xs font-bold uppercase flex items-center justify-center gap-1.5">
                {saveData.sfxMuted ? (
                  <VolumeX size={14} className="text-rose-400" />
                ) : (
                  <Volume2 size={14} className="text-yellow-400" />
                )}
                SFX: {saveData.sfxMuted ? 'Off' : 'On'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
                handleResetVehicle();
              }}
              className="w-full min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/15 py-2.5 text-xs font-bold uppercase tracking-wider text-yellow-300">
              Reset to Checkpoint
            </button>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
                startRun(
                  gameStateRef.current.level,
                  levelStartScoreRef.current,
                );
              }}
              className="w-full min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/15 py-2.5 text-xs font-bold uppercase tracking-wider text-white flex items-center justify-center gap-2">
              <RotateCw size={15} /> Try Level Again
            </button>

            <button
              type="button"
              onClick={() => openHowToPlay('pause')}
              className="w-full min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/15 py-2.5 text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center justify-center gap-2">
              <Info size={15} /> How to Play
            </button>

            <button
              type="button"
              onClick={quitToMainMenu}
              className="w-full min-h-[48px] bg-rose-950/80 hover:bg-rose-900 border border-rose-700 py-2.5 text-xs font-bold uppercase tracking-wider text-rose-200 flex items-center justify-center gap-2">
              <Home size={15} /> Quit to Main Menu
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY OVERLAY */}
      {isHowToPlayOpen && (
        <div
          style={{zIndex: 1001, backgroundColor: 'rgba(9, 13, 20, 0.92)'}}
          className="fixed inset-0 overflow-y-auto touch-auto">
          <div className="min-h-full flex flex-col items-center p-4">
            <div className="m-auto w-full max-w-md bg-[#111827] border-l-4 border-cyan-400 border-y border-r border-white/20 p-6 shadow-2xl flex flex-col gap-4">
              <h2
                style={{fontFamily: THEME.fontDisplay}}
                className="text-2xl font-bold text-cyan-400 uppercase tracking-wider">
                HOW TO PLAY
              </h2>
              <div className="text-xs text-slate-200 space-y-2.5 leading-relaxed">
                <p>
                  Master exposed skyways with zero side barriers! Activate every{' '}
                  <strong className="text-yellow-300">Checkpoint</strong>{' '}
                  gantry and cross the checkered{' '}
                  <strong className="text-cyan-300">Finish Gate</strong> to earn
                  credits for garage upgrades and new vehicles.
                </p>
                <div className="bg-[#090d14] border border-white/10 p-3 space-y-1">
                  <div className="font-bold text-yellow-400 uppercase text-[11px]">
                    Controls
                  </div>
                  <div>· W / Up / RT: Accelerate (pitch nose down in air)</div>
                  <div>· S / Down / LT: Brake &amp; Reverse</div>
                  <div>· A / D / Left / Right / Stick: Steer &amp; Air Yaw</div>
                  <div>· Space / B: Handbrake Drift</div>
                  <div>· R / Y: Reset to Active Checkpoint</div>
                  <div>· C: Switch Camera (Chase / Hood / Cockpit / Cinematic)</div>
                  <div>· Right-Click Drag + Scroll: 360° Free-Look Orbit &amp; Cabin Look</div>
                  <div>· V / T: Cycle Weather &amp; Time of Day (Open World)</div>
                  <div>· Esc / Start: Pause Menu</div>
                </div>
                <div className="bg-[#090d14] border border-white/10 p-3 space-y-1">
                  <div className="font-bold text-cyan-400 uppercase text-[11px]">
                    Mission Rewards &amp; Damage
                  </div>
                  <div>· Complete stage: +500 CR · Silver: +200 CR · Gold: +400 CR</div>
                  <div>· Collisions damage panels &amp; headlights; repair in Garage.</div>
                </div>
              </div>
              <button
                type="button"
                autoFocus
                onClick={closeHowToPlay}
                className="w-full min-h-[48px] bg-cyan-500 hover:bg-cyan-400 text-[#090d14] font-bold text-xs uppercase tracking-wider py-2.5">
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MISSION FAILED OVERLAY (Triggered when falling off exposed track)  */}
      {/* ================================================================== */}
      {gameState.status === 'GAME_OVER' && (
        <MenuOverlay tone="danger" zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#090d14] border-l-4 border-rose-500 border-y border-r border-white/20 p-5 shadow-2xl flex flex-col items-center gap-3.5">
            <div className="text-[11px] font-bold uppercase tracking-widest text-rose-400">
              WORLD {activeLevel.worldId} · STAGE {activeLevel.levelInWorld}
            </div>
            <h2
              style={{fontFamily: THEME.fontDisplay}}
              className="text-3xl font-bold text-white uppercase tracking-wider text-center">
              MISSION FAILED
            </h2>
            <p className="text-xs text-slate-300 text-center">
              Your vehicle plunged off the exposed skyway.
              {lastCheckpointRef.current.idx > 0
                ? ` Checkpoint ${lastCheckpointRef.current.idx}/${activeLevel.checkpoints.length} reached.`
                : ''}
            </p>

            <div className="w-full flex flex-col gap-2">
              {lastCheckpointRef.current.idx > 0 && (
                <button
                  type="button"
                  autoFocus
                  onClick={() =>
                    runAfterMidgameAd(() =>
                      startRun(
                        gameState.level,
                        levelStartScoreRef.current,
                        gameMode,
                        activeChallengeId,
                        lastCheckpointRef.current.idx,
                        lastCheckpointRef.current.elapsed,
                      ),
                    )
                  }
                  className="w-full min-h-[48px] bg-cyan-500 hover:bg-cyan-400 text-[#090d14] font-bold text-sm uppercase tracking-wider py-2.5 flex items-center justify-center gap-2">
                  <RotateCw size={16} /> RESTART FROM CHECKPOINT {lastCheckpointRef.current.idx}
                </button>
              )}

              <button
                type="button"
                autoFocus={lastCheckpointRef.current.idx === 0}
                onClick={() =>
                  runAfterMidgameAd(() =>
                    startRun(
                      gameState.level,
                      levelStartScoreRef.current,
                      gameMode,
                      activeChallengeId,
                      0,
                      0,
                    ),
                  )
                }
                className="w-full min-h-[48px] bg-yellow-400 hover:bg-yellow-300 text-[#090d14] font-bold text-sm uppercase tracking-wider py-2.5 flex items-center justify-center gap-2">
                <Play size={16} /> RESTART LEVEL
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    quitToMainMenu();
                    setMenuTab('garage');
                  }}
                  className="min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/20 text-xs font-bold uppercase text-cyan-300">
                  Garage
                </button>
                <button
                  type="button"
                  onClick={quitToMainMenu}
                  className="min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/20 text-xs font-bold uppercase text-slate-200">
                  Main Menu
                </button>
              </div>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ================================================================== */}
      {/* LEVEL COMPLETE SCREEN (Stars + Credits Earned + World Unlocks)     */}
      {/* ================================================================== */}
      {gameState.status === 'LEVEL_COMPLETE' && lastRunSummary && (
        <MenuOverlay tone="victory" zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#090d14] border-l-4 border-cyan-400 border-y border-r border-white/20 p-5 shadow-2xl flex flex-col items-center gap-3">
            <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-400">
              {gameMode === 'challenges'
                ? 'CHALLENGE RUN COMPLETE'
                : `WORLD ${activeLevel.worldId} · STAGE ${activeLevel.levelInWorld} CLEARED`}
            </div>
            <h2
              style={{fontFamily: THEME.fontDisplay}}
              className="text-3xl font-bold text-white uppercase tracking-wider text-center">
              {activeLevel.name}
            </h2>

            <div className="flex items-center gap-2">
              {[1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`text-4xl transition-transform duration-300 ${
                    idx <= lastRunSummary.stars
                      ? 'text-yellow-400 scale-110'
                      : 'text-slate-700'
                  }`}>
                  ★
                </span>
              ))}
            </div>

            {lastRunSummary.unlockedWorld && (
              <div className="w-full py-2 px-3 bg-cyan-500/20 border border-cyan-400 text-cyan-200 text-xs font-bold uppercase tracking-wider text-center animate-pulse">
                NEW WORLD UNLOCKED: WORLD {lastRunSummary.unlockedWorld} —{' '}
                {WORLD_THEMES[lastRunSummary.unlockedWorld].name.toUpperCase()}!
              </div>
            )}

            <div className="w-full bg-[#111827] border border-white/10 p-3.5 grid grid-cols-2 gap-3 text-center">
              <div>
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                  COMPLETION TIME
                </div>
                <div className="text-xl font-mono font-bold text-cyan-300">
                  {formatRaceTime(lastRunSummary.time)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                  PERSONAL BEST
                </div>
                <div className="text-xl font-mono font-bold text-yellow-300">
                  {formatRaceTime(lastRunSummary.bestTime)}
                </div>
              </div>
            </div>

            {/* Credit Reward Breakdown */}
            <div className="w-full bg-[#111827] border border-yellow-400/40 p-3 flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs font-bold text-yellow-300 uppercase">
                <span>MISSION REWARD EARNED</span>
                <span className="font-mono text-sm">
                  +{lastRunSummary.creditsEarned.toLocaleString()} CR
                </span>
              </div>
              {lastRunSummary.creditsBreakdown.map((line, i) => (
                <div key={i} className="text-[11px] text-slate-300">
                  · {line}
                </div>
              ))}
            </div>

            <div className="text-[11px] font-mono text-slate-400">
              GOLD &lt; {formatRaceTime(activeLevel.parTime)} · SILVER &lt;{' '}
              {formatRaceTime(activeLevel.silverTime)}
            </div>

            {gameMode === 'challenges' && activeChallenge && (
              <div
                className={`text-xs font-bold uppercase px-3 py-1.5 border ${
                  lastRunSummary.challengePassed
                    ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300'
                    : 'border-rose-400 bg-rose-950/60 text-rose-300'
                }`}>
                {lastRunSummary.challengePassed
                  ? `Challenge Target Met (< ${activeChallenge.targetTime}s)`
                  : `Target Time: < ${activeChallenge.targetTime}s — Push harder!`}
              </div>
            )}

            <div className="w-full flex flex-col gap-2">
              {gameState.level < TOTAL_LEVELS && gameMode !== 'challenges' && (
                <button
                  type="button"
                  autoFocus
                  onClick={() =>
                    runAfterMidgameAd(() =>
                      startRun(gameState.level + 1, gameState.score),
                    )
                  }
                  className="w-full min-h-[48px] bg-cyan-500 hover:bg-cyan-400 text-[#090d14] font-bold text-sm uppercase tracking-wider py-2.5 flex items-center justify-center gap-2">
                  <Play size={17} /> NEXT STAGE
                </button>
              )}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    runAfterMidgameAd(() =>
                      startRun(gameState.level, levelStartScoreRef.current),
                    )
                  }
                  className="min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/20 py-2.5 text-xs font-bold uppercase text-white flex items-center justify-center gap-1">
                  <RotateCw size={13} /> Retry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    quitToMainMenu();
                    setMenuTab('garage');
                  }}
                  className="min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/20 py-2.5 text-xs font-bold uppercase text-yellow-300">
                  Garage
                </button>
                <button
                  type="button"
                  onClick={quitToMainMenu}
                  className="min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/20 py-2.5 text-xs font-bold uppercase text-slate-200 flex items-center justify-center gap-1">
                  <Home size={13} /> Menu
                </button>
              </div>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* GRAND VICTORY SCREEN */}
      {gameState.status === 'VICTORY' && (
        <MenuOverlay tone="victory" zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto bg-[#090d14] border-l-4 border-yellow-400 border-y border-r border-white/20 p-5 shadow-2xl flex flex-col items-center gap-3.5">
            <Trophy size={44} className="text-yellow-400" />
            <h2
              style={{fontFamily: THEME.fontDisplay}}
              className="text-3xl font-bold text-yellow-300 uppercase tracking-wider text-center">
              SKYBOUND CHAMPION!
            </h2>
            <p className="text-sm text-slate-300 text-center">
              All 5 Worlds Conquered · Final Score:{' '}
              <strong className="text-white">{gameState.score}</strong>
            </p>
            {lastRunSummary && (
              <div className="text-xs font-mono text-cyan-300 text-center">
                Finale Time: {formatRaceTime(lastRunSummary.time)} · Earned +
                {lastRunSummary.creditsEarned} CR · Stars: {totalStarsEarned}/
                {TOTAL_LEVELS * 3} ★
              </div>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => runAfterMidgameAd(resetGame)}
              className="w-full min-h-[48px] bg-yellow-400 hover:bg-yellow-300 text-[#090d14] font-bold text-sm uppercase tracking-wider py-2.5 flex items-center justify-center gap-2">
              <RotateCw size={17} /> PLAY AGAIN
            </button>
            <button
              type="button"
              onClick={quitToMainMenu}
              className="w-full min-h-[48px] bg-[#111827] hover:bg-slate-800 border border-white/20 text-white font-bold text-xs uppercase tracking-wider py-2.5 flex items-center justify-center gap-2">
              <Home size={15} /> Main Menu
            </button>
          </div>
        </MenuOverlay>
      )}
      {isAdPending && (
        <div className="fixed inset-0 z-50 bg-[#090d14]/85 backdrop-blur-sm flex items-center justify-center pointer-events-auto">
          <div className="px-6 py-4 bg-[#111827] border border-cyan-400/40 text-xs font-bold uppercase tracking-widest text-cyan-300">
            Loading Next Run...
          </div>
        </div>
      )}
    </div>
  );
}
