import {Home, Play, RotateCw} from 'lucide-react';
import React, {useMemo, useRef, useState} from 'react';
import {
  AERO_UPGRADES,
  computeEffectiveVehicleStats,
  createDefaultVehicleCustomization,
  EXHAUST_OPTIONS,
  getDamageSeverity,
  getRepairCost,
  PAINT_COLORS,
  PAINT_FINISH_OPTIONS,
  PERFORMANCE_UPGRADES,
  THEME,
  VEHICLE_ORDER,
  VEHICLES,
  WHEEL_COLORS,
  WHEEL_DESIGN_OPTIONS,
  WINDOW_TINT_OPTIONS,
} from '../constants';
import type {ShowcaseOrbitState} from '../Game';
import {
  ExhaustType,
  PaintFinish,
  SaveProgress,
  VehicleCategory,
  VehicleCustomization,
  VehicleId,
  WheelDesign,
  WindowTint,
} from '../types';
import {gameAudio} from '../utils';

type StudioTab =
  | 'paint'
  | 'wheels'
  | 'exhaust'
  | 'engine'
  | 'drivetrain'
  | 'suspension'
  | 'brakes'
  | 'aero';

const STUDIO_TABS: readonly {id: StudioTab; label: string}[] = [
  {id: 'paint', label: 'Paint & Tint'},
  {id: 'wheels', label: 'Wheels'},
  {id: 'exhaust', label: 'Exhaust'},
  {id: 'engine', label: 'Engine & Turbo'},
  {id: 'drivetrain', label: 'Gearbox & Tires'},
  {id: 'suspension', label: 'Suspension'},
  {id: 'brakes', label: 'Brakes'},
  {id: 'aero', label: 'Body & Aero'},
];

const CATEGORY_FILTERS: readonly {
  id: 'all' | VehicleCategory;
  label: string;
}[] = [
  {id: 'all', label: 'All'},
  {id: 'sports', label: 'Sports'},
  {id: 'supercar', label: 'Supercar'},
  {id: 'offroad', label: 'Off-Road'},
  {id: 'motorcycle', label: 'Moto'},
];

interface GarageViewProps {
  saveData: SaveProgress;
  setSaveData: React.Dispatch<React.SetStateAction<SaveProgress>>;
  orbitRef: React.MutableRefObject<ShowcaseOrbitState>;
  isMobile: boolean;
  onBack: () => void;
  onRace: () => void;
}

export function GarageView({
  saveData,
  setSaveData,
  orbitRef,
  isMobile,
  onBack,
  onRace,
}: GarageViewProps) {
  const [catFilter, setCatFilter] = useState<'all' | VehicleCategory>('all');
  const [studioTab, setStudioTab] = useState<StudioTab>('paint');
  const [autoRotate, setAutoRotate] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedId = saveData.selectedVehicle;
  const isOwned = saveData.ownedVehicles.includes(selectedId);
  const spec = VEHICLES[selectedId];
  const custom: VehicleCustomization =
    saveData.vehicleCustoms[selectedId] ??
    createDefaultVehicleCustomization(selectedId);
  const effective = useMemo(
    () => computeEffectiveVehicleStats(spec, custom),
    [spec, custom],
  );

  const damageSev = getDamageSeverity(custom.damage);
  const damagePct = Math.round(damageSev * 100);
  const repairCost = getRepairCost(custom.damage);

  const filteredVehicles = useMemo(
    () =>
      VEHICLE_ORDER.filter(
        (id) => catFilter === 'all' || VEHICLES[id].category === catFilter,
      ),
    [catFilter],
  );

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 1800);
  };

  // Pointer & Pinch-to-Zoom Handling on the 3D Showroom Viewport
  const activePointersRef = useRef<Map<number, {x: number; y: number}>>(
    new Map(),
  );
  const lastPinchDistRef = useRef<number | null>(null);

  const handleViewerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    orbitRef.current.dragging = true;
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      lastPinchDistRef.current = Math.hypot(
        pts[0].x - pts[1].x,
        pts[0].y - pts[1].y,
      );
    }
  };

  const handleViewerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = activePointersRef.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDistRef.current !== null) {
        const deltaDist = dist - lastPinchDistRef.current;
        orbitRef.current.distance = Math.max(
          3.0,
          Math.min(8.2, orbitRef.current.distance - deltaDist * 0.014),
        );
      }
      lastPinchDistRef.current = dist;
    } else if (activePointersRef.current.size === 1) {
      orbitRef.current.yaw -= dx * 0.009;
      orbitRef.current.pitch = Math.max(
        0.08,
        Math.min(1.12, orbitRef.current.pitch + dy * 0.006),
      );
    }
  };

  const handleViewerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      lastPinchDistRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      orbitRef.current.dragging = false;
    }
  };

  const handleViewerWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    orbitRef.current.distance = Math.max(
      3.0,
      Math.min(8.2, orbitRef.current.distance + e.deltaY * 0.003),
    );
  };

  const resetShowroomCamera = () => {
    gameAudio.playCrispClick();
    orbitRef.current.yaw = 0.68;
    orbitRef.current.pitch = 0.24;
    orbitRef.current.distance = 4.9;
  };

  const toggleAutoRotate = () => {
    gameAudio.playCrispClick();
    setAutoRotate((prev) => {
      const next = !prev;
      orbitRef.current.autoRotate = next;
      return next;
    });
  };

  // Economy mutations
  const updateVehicleCustom = (
    vid: VehicleId,
    updater: (cur: VehicleCustomization) => VehicleCustomization,
  ) => {
    setSaveData((prev) => {
      const cur =
        prev.vehicleCustoms[vid] ?? createDefaultVehicleCustomization(vid);
      const next = updater(cur);
      return {
        ...prev,
        vehicleColors: {...prev.vehicleColors, [vid]: next.paintColor},
        vehicleCustoms: {...prev.vehicleCustoms, [vid]: next},
      };
    });
  };

  const buyVehicle = (vid: VehicleId) => {
    const target = VEHICLES[vid];
    if (saveData.credits < target.price) {
      gameAudio.playErrorBuzz();
      showToast(`Need ${target.price - saveData.credits} more CR`);
      return;
    }
    gameAudio.playPurchaseSuccess();
    setSaveData((prev) => ({
      ...prev,
      credits: prev.credits - target.price,
      ownedVehicles: prev.ownedVehicles.includes(vid)
        ? prev.ownedVehicles
        : [...prev.ownedVehicles, vid],
      selectedVehicle: vid,
    }));
    showToast(`${target.name} Purchased!`);
  };

  const repairVehicle = () => {
    if (repairCost <= 0) return;
    if (saveData.credits < repairCost) {
      gameAudio.playErrorBuzz();
      showToast(`Need ${repairCost - saveData.credits} CR to repair`);
      return;
    }
    gameAudio.playRepairWrench();
    setSaveData((prev) => {
      const cur =
        prev.vehicleCustoms[selectedId] ??
        createDefaultVehicleCustomization(selectedId);
      return {
        ...prev,
        credits: prev.credits - repairCost,
        vehicleCustoms: {
          ...prev.vehicleCustoms,
          [selectedId]: {
            ...cur,
            damage: {front: 0, rear: 0, left: 0, right: 0},
          },
        },
      };
    });
    showToast('Vehicle Restored to 100%');
  };

  const purchasePerfTier = (
    key: keyof typeof PERFORMANCE_UPGRADES,
    nextTier: number,
    price: number,
  ) => {
    if (!isOwned) {
      gameAudio.playErrorBuzz();
      showToast('Unlock this vehicle first');
      return;
    }
    if (saveData.credits < price) {
      gameAudio.playErrorBuzz();
      showToast(`Need ${price - saveData.credits} more CR`);
      return;
    }
    gameAudio.playPurchaseSuccess();
    setSaveData((prev) => {
      const cur =
        prev.vehicleCustoms[selectedId] ??
        createDefaultVehicleCustomization(selectedId);
      return {
        ...prev,
        credits: prev.credits - price,
        vehicleCustoms: {
          ...prev.vehicleCustoms,
          [selectedId]: {...cur, [key]: nextTier},
        },
      };
    });
    showToast(`${PERFORMANCE_UPGRADES[key].label} Upgraded!`);
  };

  const selectOrBuyExhaust = (ex: ExhaustType, price: number) => {
    if (!isOwned) return;
    if (custom.unlockedExhausts.includes(ex)) {
      gameAudio.playConfirmSelect();
      updateVehicleCustom(selectedId, (c) => ({...c, exhaust: ex}));
      if (ex !== 'stock') gameAudio.playExhaustPop(ex);
      return;
    }
    if (saveData.credits < price) {
      gameAudio.playErrorBuzz();
      showToast(`Need ${price - saveData.credits} more CR`);
      return;
    }
    gameAudio.playPurchaseSuccess();
    setSaveData((prev) => {
      const cur =
        prev.vehicleCustoms[selectedId] ??
        createDefaultVehicleCustomization(selectedId);
      return {
        ...prev,
        credits: prev.credits - price,
        vehicleCustoms: {
          ...prev.vehicleCustoms,
          [selectedId]: {
            ...cur,
            exhaust: ex,
            unlockedExhausts: [...cur.unlockedExhausts, ex],
          },
        },
      };
    });
    if (ex !== 'stock') gameAudio.playExhaustPop(ex);
    showToast('Exhaust Installed!');
  };

  const selectOrBuyWheel = (w: WheelDesign, price: number) => {
    if (!isOwned) return;
    if (custom.unlockedWheels.includes(w)) {
      gameAudio.playConfirmSelect();
      updateVehicleCustom(selectedId, (c) => ({...c, wheelDesign: w}));
      return;
    }
    if (saveData.credits < price) {
      gameAudio.playErrorBuzz();
      showToast(`Need ${price - saveData.credits} more CR`);
      return;
    }
    gameAudio.playPurchaseSuccess();
    setSaveData((prev) => {
      const cur =
        prev.vehicleCustoms[selectedId] ??
        createDefaultVehicleCustomization(selectedId);
      return {
        ...prev,
        credits: prev.credits - price,
        vehicleCustoms: {
          ...prev.vehicleCustoms,
          [selectedId]: {
            ...cur,
            wheelDesign: w,
            unlockedWheels: [...cur.unlockedWheels, w],
          },
        },
      };
    });
    showToast('Alloy Wheels Fitted!');
  };

  const selectOrBuyFinish = (fin: PaintFinish, price: number) => {
    if (!isOwned) return;
    if (custom.unlockedFinishes.includes(fin)) {
      gameAudio.playConfirmSelect();
      updateVehicleCustom(selectedId, (c) => ({...c, paintFinish: fin}));
      return;
    }
    if (saveData.credits < price) {
      gameAudio.playErrorBuzz();
      showToast(`Need ${price - saveData.credits} more CR`);
      return;
    }
    gameAudio.playPurchaseSuccess();
    setSaveData((prev) => {
      const cur =
        prev.vehicleCustoms[selectedId] ??
        createDefaultVehicleCustomization(selectedId);
      return {
        ...prev,
        credits: prev.credits - price,
        vehicleCustoms: {
          ...prev.vehicleCustoms,
          [selectedId]: {
            ...cur,
            paintFinish: fin,
            unlockedFinishes: [...cur.unlockedFinishes, fin],
          },
        },
      };
    });
    showToast('Finish Applied!');
  };

  const toggleOrBuyAero = (
    key: keyof VehicleCustomization['aero'],
    price: number,
  ) => {
    if (!isOwned) return;
    if (custom.aero[key]) {
      gameAudio.playCrispClick();
      updateVehicleCustom(selectedId, (c) => ({
        ...c,
        aero: {...c.aero, [key]: false},
      }));
      return;
    }
    if (saveData.credits < price) {
      gameAudio.playErrorBuzz();
      showToast(`Need ${price - saveData.credits} more CR`);
      return;
    }
    gameAudio.playPurchaseSuccess();
    setSaveData((prev) => {
      const cur =
        prev.vehicleCustoms[selectedId] ??
        createDefaultVehicleCustomization(selectedId);
      return {
        ...prev,
        credits: prev.credits - price,
        vehicleCustoms: {
          ...prev.vehicleCustoms,
          [selectedId]: {
            ...cur,
            aero: {...cur.aero, [key]: true},
          },
        },
      };
    });
    showToast('Aero Kit Fitted!');
  };

  const renderCustomizationControls = () => {
    if (studioTab === 'paint') {
      return (
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Automotive Paint
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PAINT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  aria-label={c.name}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    updateVehicleCustom(selectedId, (cur) => ({
                      ...cur,
                      paintColor: c.hex,
                    }));
                  }}
                  style={{backgroundColor: c.hex}}
                  className={`w-8 h-8 min-w-[32px] min-h-[32px] border-2 ${
                    custom.paintColor === c.hex
                      ? 'border-cyan-300 scale-110'
                      : 'border-white/25'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Clearcoat Finish
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PAINT_FINISH_OPTIONS.map((f) => {
                const owned = custom.unlockedFinishes.includes(f.id);
                const active = custom.paintFinish === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => selectOrBuyFinish(f.id, f.price)}
                    className={`min-h-[40px] px-3 py-1.5 border text-xs font-bold uppercase ${
                      active
                        ? 'bg-cyan-500 text-[#090d14] border-cyan-300'
                        : 'bg-[#090d14] text-slate-200 border-white/15 hover:border-white/40'
                    }`}>
                    {f.label} {!owned ? `· ${f.price} CR` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Window Tint
            </span>
            <div className="flex gap-1.5">
              {WINDOW_TINT_OPTIONS.map((wt) => (
                <button
                  key={wt.id}
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    updateVehicleCustom(selectedId, (c) => ({
                      ...c,
                      windowTint: wt.id as WindowTint,
                    }));
                  }}
                  className={`min-h-[40px] px-3 py-1.5 border text-xs font-bold uppercase ${
                    custom.windowTint === wt.id
                      ? 'bg-cyan-500 text-[#090d14] border-cyan-300'
                      : 'bg-[#090d14] text-slate-200 border-white/15'
                  }`}>
                  {wt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (studioTab === 'wheels') {
      return (
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Alloy Rim Design
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WHEEL_DESIGN_OPTIONS.map((w) => {
                const owned = custom.unlockedWheels.includes(w.id);
                const active = custom.wheelDesign === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => selectOrBuyWheel(w.id, w.price)}
                    className={`min-h-[44px] px-3 py-1.5 border text-xs font-bold uppercase ${
                      active
                        ? 'bg-cyan-500 text-[#090d14] border-cyan-300'
                        : 'bg-[#090d14] text-slate-200 border-white/15 hover:border-white/40'
                    }`}>
                    {w.label} {!owned ? `· ${w.price} CR` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Rim Finish
            </span>
            <div className="flex gap-2">
              {WHEEL_COLORS.map((wc) => (
                <button
                  key={wc.hex}
                  type="button"
                  aria-label={wc.name}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    updateVehicleCustom(selectedId, (c) => ({
                      ...c,
                      wheelColor: wc.hex,
                    }));
                  }}
                  style={{backgroundColor: wc.hex}}
                  className={`w-8 h-8 border-2 ${
                    custom.wheelColor === wc.hex
                      ? 'border-cyan-300 scale-110'
                      : 'border-white/25'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (studioTab === 'exhaust') {
      return (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {EXHAUST_OPTIONS.map((ex) => {
            const owned = custom.unlockedExhausts.includes(ex.id);
            const active = custom.exhaust === ex.id;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => selectOrBuyExhaust(ex.id, ex.price)}
                className={`min-h-[54px] p-2.5 border text-left transition-colors ${
                  active
                    ? 'bg-cyan-950/80 border-cyan-400'
                    : 'bg-[#090d14] border-white/15 hover:border-white/40'
                }`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white uppercase">
                    {ex.label}
                  </span>
                  <span className="text-[10px] font-mono text-yellow-300">
                    {active ? 'EQUIPPED' : owned ? 'OWNED' : `${ex.price} CR`}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">{ex.desc}</div>
              </button>
            );
          })}
        </div>
      );
    }

    if (studioTab === 'engine') {
      const keys: Array<keyof typeof PERFORMANCE_UPGRADES> = [
        'engine',
        'turbo',
        'intake',
        'ecu',
        'cooling',
      ];
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {keys.map((k) => {
            const def = PERFORMANCE_UPGRADES[k];
            const cur = custom[k];
            const maxed = cur >= def.max;
            const nextPrice = maxed ? 0 : def.prices[cur + 1];
            return (
              <button
                key={k}
                type="button"
                disabled={maxed}
                onClick={() => purchasePerfTier(k, cur + 1, nextPrice)}
                className={`min-h-[56px] p-2.5 border text-left flex flex-col justify-between ${
                  maxed
                    ? 'bg-emerald-950/40 border-emerald-500/50'
                    : 'bg-[#090d14] border-white/15 hover:border-cyan-400'
                }`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-white uppercase">
                    {def.label}
                  </span>
                  <span className="text-[10px] font-mono text-cyan-300">
                    LV {cur}/{def.max}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {def.tiers[cur]}
                </div>
                <div className="text-[10px] font-bold text-yellow-300 mt-1">
                  {maxed ? 'MAXED' : `UPGRADE · ${nextPrice} CR`}
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    if (studioTab === 'drivetrain') {
      const keys: Array<keyof typeof PERFORMANCE_UPGRADES> = [
        'transmission',
        'tires',
      ];
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {keys.map((k) => {
            const def = PERFORMANCE_UPGRADES[k];
            const cur = custom[k];
            const maxed = cur >= def.max;
            const nextPrice = maxed ? 0 : def.prices[cur + 1];
            return (
              <button
                key={k}
                type="button"
                disabled={maxed}
                onClick={() => purchasePerfTier(k, cur + 1, nextPrice)}
                className={`min-h-[58px] p-3 border text-left flex items-center justify-between gap-2 ${
                  maxed
                    ? 'bg-emerald-950/40 border-emerald-500/50'
                    : 'bg-[#090d14] border-white/15 hover:border-cyan-400'
                }`}>
                <div>
                  <div className="text-xs font-bold text-white uppercase">
                    {def.label} · LV {cur}/{def.max}
                  </div>
                  <div className="text-[11px] text-slate-400">{def.tiers[cur]}</div>
                </div>
                <span className="text-xs font-mono font-bold text-yellow-300">
                  {maxed ? 'MAXED' : `${nextPrice} CR`}
                </span>
              </button>
            );
          })}
        </div>
      );
    }

    if (studioTab === 'suspension') {
      const def = PERFORMANCE_UPGRADES.suspension;
      const cur = custom.suspension;
      const maxed = cur >= def.max;
      const nextPrice = maxed ? 0 : def.prices[cur + 1];
      return (
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            disabled={maxed}
            onClick={() => purchasePerfTier('suspension', cur + 1, nextPrice)}
            className={`min-h-[54px] px-4 py-2 border text-left ${
              maxed
                ? 'bg-emerald-950/40 border-emerald-500/50'
                : 'bg-[#090d14] border-white/15 hover:border-cyan-400'
            }`}>
            <div className="text-xs font-bold text-white uppercase">
              {def.label} · LV {cur}/{def.max} ({def.tiers[cur]})
            </div>
            <div className="text-[11px] text-yellow-300 font-mono">
              {maxed ? 'MAXED' : `UPGRADE · ${nextPrice} CR`}
            </div>
          </button>

          <div className="flex-1 min-w-[200px] bg-[#090d14] border border-white/15 p-2.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-300 mb-1">
              <span>Adjustable Ride Height</span>
              <span className="font-mono text-cyan-300">
                {custom.rideHeight >= 0 ? '+' : ''}
                {Math.round(custom.rideHeight * 1000)} mm
              </span>
            </div>
            <input
              type="range"
              min={-0.04}
              max={0.05}
              step={0.01}
              value={custom.rideHeight}
              onChange={(e) =>
                updateVehicleCustom(selectedId, (c) => ({
                  ...c,
                  rideHeight: parseFloat(e.target.value),
                }))
              }
              className="w-full accent-cyan-400"
            />
          </div>
        </div>
      );
    }

    if (studioTab === 'brakes') {
      const def = PERFORMANCE_UPGRADES.brakes;
      const cur = custom.brakes;
      const maxed = cur >= def.max;
      const nextPrice = maxed ? 0 : def.prices[cur + 1];
      return (
        <button
          type="button"
          disabled={maxed}
          onClick={() => purchasePerfTier('brakes', cur + 1, nextPrice)}
          className={`min-h-[56px] w-full sm:w-auto px-5 py-2.5 border text-left flex items-center justify-between gap-6 ${
            maxed
              ? 'bg-emerald-950/40 border-emerald-500/50'
              : 'bg-[#090d14] border-white/15 hover:border-cyan-400'
          }`}>
          <div>
            <div className="text-xs font-bold text-white uppercase">
              {def.label} · LV {cur}/{def.max}
            </div>
            <div className="text-[11px] text-slate-400">
              {def.tiers[cur]} · Upgrades rotor size &amp; caliper clamp force
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-yellow-300">
            {maxed ? 'MAXED' : `${nextPrice} CR`}
          </span>
        </button>
      );
    }

    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {AERO_UPGRADES.map((a) => {
          const installed = custom.aero[a.key];
          return (
            <button
              key={a.key}
              type="button"
              onClick={() => toggleOrBuyAero(a.key, a.price)}
              className={`min-h-[54px] p-2.5 border text-left flex flex-col justify-between ${
                installed
                  ? 'bg-cyan-950/70 border-cyan-400'
                  : 'bg-[#090d14] border-white/15 hover:border-white/40'
              }`}>
              <span className="text-[11px] font-bold text-white uppercase">
                {a.label}
              </span>
              <span className="text-[10px] text-slate-400">{a.desc}</span>
              <span className="text-[10px] font-mono font-bold text-yellow-300 mt-1">
                {installed ? 'INSTALLED (TOGGLE)' : `INSTALL · ${a.price} CR`}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vehicle Customization Studio"
      data-overlay-container=""
      data-playground-modal="true"
      className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between">
      {/* TOP BAR */}
      <div className="pointer-events-auto bg-[#090d14]/88 border-b border-white/15 px-3 md:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onBack();
            }}
            className="min-h-[44px] px-3 bg-[#111827] hover:bg-slate-800 border border-white/20 text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
            <Home size={14} /> MENU
          </button>
          <div className="hidden sm:block pl-2 border-l border-white/15">
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
              AUTOMOTIVE CUSTOMIZATION STUDIO
            </div>
            <div
              style={{fontFamily: THEME.fontDisplay}}
              className="text-lg font-bold text-white uppercase leading-none">
              {spec.name}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Repair Button */}
          {isOwned && damagePct > 0 && (
            <button
              type="button"
              onClick={repairVehicle}
              className="min-h-[44px] px-3 bg-rose-950/90 hover:bg-rose-900 border border-rose-400 text-xs font-bold uppercase tracking-wider text-rose-200">
              REPAIR ({damagePct}% DMG) · {repairCost} CR
            </button>
          )}

          {/* Camera Reset & Auto-Rotate */}
          <button
            type="button"
            onClick={resetShowroomCamera}
            className="min-h-[44px] px-2.5 bg-[#111827] hover:bg-slate-800 border border-white/15 text-[11px] font-bold uppercase text-slate-200 flex items-center gap-1">
            <RotateCw size={13} /> CAM
          </button>
          <button
            type="button"
            onClick={toggleAutoRotate}
            className={`min-h-[44px] px-2.5 border text-[11px] font-bold uppercase ${
              autoRotate
                ? 'bg-cyan-950/70 border-cyan-400 text-cyan-300'
                : 'bg-[#111827] border-white/15 text-slate-400'
            }`}>
            AUTO-SPIN: {autoRotate ? 'ON' : 'OFF'}
          </button>

          {/* Credit Balance */}
          <div className="min-h-[44px] px-3.5 bg-[#111827] border border-yellow-400/50 flex items-center gap-1.5">
            <span className="text-[10px] text-yellow-400 font-bold uppercase">
              CREDITS
            </span>
            <span className="text-sm font-mono font-bold text-white">
              {saveData.credits.toLocaleString()} CR
            </span>
          </div>
        </div>
      </div>

      {/* MIDDLE ROW: LEFT PANEL + CENTER 360° TOUCH/MOUSE VIEWER + RIGHT SPEC PANEL */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row relative">
        {/* LEFT PANEL (Desktop) */}
        {!isMobile && (
          <div className="w-64 shrink-0 pointer-events-auto bg-[#090d14]/88 border-r border-white/15 backdrop-blur-md p-3 flex flex-col gap-2.5 overflow-y-auto touch-auto">
            <div className="flex flex-wrap gap-1">
              {CATEGORY_FILTERS.map((cf) => (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setCatFilter(cf.id);
                  }}
                  className={`px-2 py-1 text-[10px] font-bold uppercase border ${
                    catFilter === cf.id
                      ? 'bg-cyan-500 text-[#090d14] border-cyan-300'
                      : 'bg-[#111827] text-slate-300 border-white/15'
                  }`}>
                  {cf.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1.5">
              {filteredVehicles.map((vid) => {
                const v = VEHICLES[vid];
                const owned = saveData.ownedVehicles.includes(vid);
                const selected = selectedId === vid;
                const vCustom =
                  saveData.vehicleCustoms[vid] ??
                  createDefaultVehicleCustomization(vid);
                const dmg = Math.round(getDamageSeverity(vCustom.damage) * 100);
                return (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      setSaveData((prev) => ({...prev, selectedVehicle: vid}));
                    }}
                    className={`p-2.5 border text-left transition-colors ${
                      selected
                        ? 'bg-cyan-950/60 border-l-4 border-cyan-400 border-y-cyan-400/50 border-r-cyan-400/50'
                        : 'bg-[#111827]/90 border-white/15 hover:border-white/35'
                    }`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-white truncate">
                        {v.name}
                      </span>
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 border ${
                          owned
                            ? 'border-emerald-500/60 text-emerald-300 bg-emerald-950/50'
                            : 'border-yellow-400/60 text-yellow-300 bg-yellow-950/40'
                        }`}>
                        {owned ? 'OWNED' : `${v.price} CR`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                      <span>{v.categoryLabel}</span>
                      {owned && dmg > 0 && (
                        <span className="text-rose-400 font-bold">
                          DMG {dmg}%
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {!isOwned ? (
              <button
                type="button"
                onClick={() => buyVehicle(selectedId)}
                className="mt-auto min-h-[48px] bg-yellow-400 hover:bg-yellow-300 text-[#090d14] font-bold text-xs uppercase tracking-wider py-2.5">
                UNLOCK · {spec.price.toLocaleString()} CR
              </button>
            ) : (
              <button
                type="button"
                onClick={onRace}
                className="mt-auto min-h-[48px] bg-cyan-500 hover:bg-cyan-400 text-[#090d14] font-bold text-xs uppercase tracking-wider py-2.5 flex items-center justify-center gap-1.5">
                <Play size={15} /> DRIVE THIS VEHICLE
              </button>
            )}
          </div>
        )}

        {/* CENTER 360° INTERACTIVE 3D VIEWER */}
        <div
          className="flex-1 relative touch-none pointer-events-auto cursor-grab active:cursor-grabbing"
          onPointerDown={handleViewerPointerDown}
          onPointerMove={handleViewerPointerMove}
          onPointerUp={handleViewerPointerUp}
          onPointerCancel={handleViewerPointerUp}
          onWheel={handleViewerWheel}>
          {/* Mobile Horizontal Vehicle Switcher Overlay */}
          {isMobile && (
            <div className="absolute top-2 left-2 right-2 flex items-center gap-1.5 overflow-x-auto touch-auto pointer-events-auto">
              {VEHICLE_ORDER.map((vid) => {
                const v = VEHICLES[vid];
                const owned = saveData.ownedVehicles.includes(vid);
                const active = selectedId === vid;
                return (
                  <button
                    key={vid}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      setSaveData((p) => ({...p, selectedVehicle: vid}));
                    }}
                    className={`shrink-0 min-h-[44px] px-3 py-1.5 border text-left ${
                      active
                        ? 'bg-cyan-950/90 border-cyan-400 text-white'
                        : 'bg-[#090d14]/85 border-white/20 text-slate-300'
                    }`}>
                    <div className="text-xs font-bold">{v.name}</div>
                    <div className="text-[9px] text-cyan-300">
                      {owned ? v.categoryLabel : `${v.price} CR`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {notice && (
            <div className="absolute top-14 md:top-4 left-1/2 -translate-x-1/2 bg-[#090d14]/92 border border-cyan-400 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300 shadow-xl pointer-events-none">
              {notice}
            </div>
          )}

          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-[#090d14]/70 border border-white/10 px-3 py-1 text-[10px] uppercase tracking-widest text-slate-300 pointer-events-none whitespace-nowrap">
            {isMobile
              ? 'DRAG TO ROTATE 360° · PINCH TO ZOOM'
              : 'CLICK & DRAG TO ROTATE 360° · SCROLL TO ZOOM'}
          </div>
        </div>

        {/* RIGHT PANEL (Desktop Specifications & Installed Mods) */}
        {!isMobile && (
          <div className="w-72 shrink-0 pointer-events-auto bg-[#090d14]/88 border-l border-white/15 backdrop-blur-md p-3.5 flex flex-col gap-3 overflow-y-auto touch-auto">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-yellow-400">
                {spec.categoryLabel}
              </div>
              <div
                style={{fontFamily: THEME.fontDisplay}}
                className="text-xl font-bold text-white uppercase">
                {spec.name}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                {spec.tagline}
              </p>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
                LIVE PERFORMANCE SPECS
              </div>
              {(
                [
                  ['TOP SPEED', spec.stats.speed, effective.displayStats.speed, 'bg-cyan-400'],
                  ['ACCELERATION', spec.stats.acceleration, effective.displayStats.acceleration, 'bg-emerald-400'],
                  ['HANDLING', spec.stats.handling, effective.displayStats.handling, 'bg-yellow-400'],
                  ['BRAKING', spec.stats.braking, effective.displayStats.braking, 'bg-rose-400'],
                ] as const
              ).map(([label, baseVal, curVal, barColor]) => (
                <div key={label}>
                  <div className="flex justify-between text-[10px] font-bold mb-0.5">
                    <span className="text-slate-300">{label}</span>
                    <span className="font-mono text-white">
                      {curVal}
                      {curVal > baseVal && (
                        <span className="text-emerald-400 ml-1">
                          (+{curVal - baseVal})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 overflow-hidden relative">
                    <div
                      className={`h-full ${barColor} transition-all duration-200`}
                      style={{width: `${curVal}%`}}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-white/10 pt-2.5 space-y-1 text-[11px]">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">
                INSTALLED PACKAGE
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Engine / Turbo</span>
                <span className="font-mono text-cyan-300">
                  STG {custom.engine} / T{custom.turbo}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Exhaust</span>
                <span className="font-mono text-yellow-300 uppercase">
                  {custom.exhaust}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Suspension / Tires</span>
                <span className="font-mono text-cyan-300">
                  S{custom.suspension} / T{custom.tires}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Body Condition</span>
                <span
                  className={`font-mono font-bold ${
                    damagePct === 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}>
                  {100 - damagePct}%
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM STUDIO CUSTOMIZATION DOCK */}
      <div className="pointer-events-auto bg-[#090d14]/94 border-t border-white/15 backdrop-blur-md p-2.5 md:p-3 flex flex-col gap-2 max-h-[42vh] overflow-y-auto touch-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto touch-auto pb-0.5">
            {STUDIO_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setStudioTab(t.id);
                }}
                className={`shrink-0 min-h-[40px] px-3 py-1.5 border text-[11px] font-bold uppercase tracking-wider ${
                  studioTab === t.id
                    ? 'bg-cyan-500 text-[#090d14] border-cyan-300'
                    : 'bg-[#111827] text-slate-300 border-white/15 hover:border-white/40'
                }`}>
                {t.label}
              </button>
            ))}
          </div>

          {isMobile && (
            <button
              type="button"
              onClick={() => (isOwned ? onRace() : buyVehicle(selectedId))}
              className={`shrink-0 min-h-[44px] px-4 font-bold text-xs uppercase ${
                isOwned
                  ? 'bg-cyan-500 text-[#090d14]'
                  : 'bg-yellow-400 text-[#090d14]'
              }`}>
              {isOwned ? 'RACE' : `BUY ${spec.price}`}
            </button>
          )}
        </div>

        {renderCustomizationControls()}
      </div>
    </div>
  );
}
