// tslint:disable
/* eslint-disable */
import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from 'react';

/**  --- Overlay component ---
 * A full-screen UI overlay component used to display game states
 * such as Start Menus, Pause Screens, Game Over, and Victory screens.
 * It renders a semi-transparent background with a title, optional description,
 * and a primary action button.
 */

export type OverlayTone = 'neutral' | 'danger' | 'victory';

export interface OverlayProps {
  title: string;
  description?: string;
  actionLabel: string;
  onAction: () => void;
  icon?: React.ReactNode;
  tone?: OverlayTone;
  autoFocus?: boolean;
  children?: React.ReactNode;
}

const TONE_CLASS: Record<OverlayTone, string> = {
  neutral: 'bg-black/70',
  danger: 'bg-red-900/80',
  victory: 'bg-emerald-900/80',
};

const BUTTON_CLASS: Record<OverlayTone, string> = {
  neutral: 'hover:bg-yellow-400',
  danger: 'hover:bg-red-400',
  victory: 'hover:bg-emerald-400',
};

/**
 * @param title - The main, large heading text to display (e.g., "GAME OVER").
 * @param description - Optional subtitle text to display below the title (e.g., "Final Score: 42").
 * @param actionLabel - The text to display inside the primary action button (e.g., "PLAY AGAIN").
 * @param onAction - Callback function executed when the user clicks the primary action button.
 * @param icon - Optional React node (like a Lucide icon) rendered inside the action button next to the label.
 * @param tone - The visual theme of the overlay which dictates background and hover colors. Defaults to 'neutral'. ('neutral' | 'danger' | 'victory')
 */
/** Focuses the referenced element on mount to ensure Enter works. */
export function useAutoFocus<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    // Only focus if enabled is true
    if (enabled && ref.current) {
      ref.current.focus();
    }
  }, [enabled]);
  return ref;
}

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(el);
  return (
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    !el.closest('[inert]')
  );
}

function getActiveTvScope(): HTMLElement | null {
  const scopes = Array.from(
    document.querySelectorAll<HTMLElement>('[data-tv-scope]'),
  ).filter(isVisible);
  return scopes.length ? scopes[scopes.length - 1] : null;
}

/**
 * Auto-focuses the primary action button inside an overlay on mount and enables
 * D-pad arrow key focus navigation across focusable controls while cooperating
 * with `tv.tsx` (`useTvFocusRover`, `useTvModalStack`, and `TvScrollArea`).
 */
export function useOverlayFocusNavigation(
  containerRef: RefObject<HTMLElement>,
  autoFocus = true,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (autoFocus && container) {
      const activeScope = getActiveTvScope();
      const isBlockedByExternalScope =
        activeScope != null &&
        !container.contains(activeScope) &&
        !activeScope.contains(container);
      const active = document.activeElement;
      const alreadyFocusedInside =
        active instanceof HTMLElement &&
        active !== document.body &&
        container.contains(active);
      if (!isBlockedByExternalScope && !alreadyFocusedInside) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [data-tv-focusable]',
          ),
        );
        const target =
          container.querySelector<HTMLElement>(
            '[data-testid="start-button"]',
          ) ??
          focusables.find(isVisible) ??
          focusables[0];
        target?.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const currentContainer = containerRef.current;
      if (!currentContainer) return;
      const isNext =
        e.key === 'ArrowDown' ||
        e.key === 'ArrowRight' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowRight';
      const isPrev =
        e.key === 'ArrowUp' ||
        e.key === 'ArrowLeft' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowLeft';
      if (!isNext && !isPrev) return;

      const activeScope = getActiveTvScope();
      if (
        activeScope != null &&
        !currentContainer.contains(activeScope) &&
        !activeScope.contains(currentContainer)
      ) {
        return;
      }
      const active = document.activeElement;
      if (
        active &&
        active !== document.body &&
        !(active instanceof HTMLCanvasElement) &&
        !currentContainer.contains(active)
      ) {
        return;
      }

      const scopeRoot =
        activeScope != null && currentContainer.contains(activeScope)
          ? activeScope
          : currentContainer;
      const items = Array.from(
        scopeRoot.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [data-tv-focusable]',
        ),
      ).filter(isVisible);
      if (!items.length) return;

      const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
      const step = isNext ? 1 : -1;
      const next =
        index < 0
          ? items[0]
          : items[(index + step + items.length) % items.length];
      e.preventDefault();
      next.focus();
      next.scrollIntoView({block: 'nearest'});
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, autoFocus]);
}

/**
 * Opens the referenced `<dialog>` element as a top-layer modal (`showModal()`)
 * and keeps it open while mounted.
 *
 * Sets `closedby="none"` (Chrome 134+, including Android TV WebView) so the
 * browser's `CloseWatcher` does not consume `Escape` / Android TV Back keys or
 * close the dialog on `START` screens, while keeping `cancel` / `close`
 * fallback listeners for engines without `closedby`.
 */
export function useModalDialog(dialogRef: RefObject<HTMLDialogElement>): void {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let mounted = true;
    dialog.setAttribute('closedby', 'none');
    const openModal = () => {
      if (!mounted || !dialog.isConnected) return;
      if (typeof dialog.showModal === 'function') {
        const isNativeModal =
          typeof dialog.matches === 'function' && dialog.matches(':modal');
        if (dialog.open && !isNativeModal) {
          dialog.removeAttribute('open');
        }
        if (!dialog.open) {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        }
      } else if (!dialog.open) {
        dialog.setAttribute('open', '');
      }
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
    };
    const handleClose = () => {
      if (mounted && dialog.isConnected && !dialog.open) {
        openModal();
      }
    };
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    openModal();
    return () => {
      mounted = false;
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
        }
      }
    };
  }, [dialogRef]);
}

/**
 * Full-screen terminal state modal (Start Menu, Pause Screen, Game Over, Victory).
 *
 * Renders a native `<dialog>` opened via `showModal()` in the browser top layer
 * so background canvas and HUD elements are automatically marked `inert`.
 * Because `showModal()` places `<dialog>` in the top layer above all CSS
 * `z-index` stacking contexts, pass any secondary buttons or panels (such as a
 * "Quit to Menu" or "How to Play" button) as `children` inside `<Overlay>`—or
 * use `MenuOverlay`—rather than rendering sibling `z-index` elements outside it.
 */
export function Overlay({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  tone = 'neutral',
  autoFocus = true,
  children,
}: OverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(dialogRef);
  useOverlayFocusNavigation(dialogRef, autoFocus);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      data-overlay-container=""
      data-playground-modal="true"
      className={`fixed inset-0 z-50 m-0 p-0 max-w-none max-h-none w-full h-full border-0 text-inherit backdrop:bg-transparent ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto flex flex-col items-center w-full max-w-md">
          <h1
            id={titleId}
            className="text-3xl md:text-5xl font-black mb-4 text-yellow-400 text-center">
            {title}
          </h1>
          {description && (
            <p className="text-lg md:text-2xl mb-8 text-center">
              {description}
            </p>
          )}
          <button
            autoFocus={autoFocus}
            onClick={onAction}
            data-testid="start-button"
            className={`bg-white text-black px-6 md:px-8 py-2 md:py-3 rounded-full font-bold text-lg md:text-xl transition-colors flex items-center gap-2 ${BUTTON_CLASS[tone]}`}>
            {icon}
            {actionLabel}
          </button>
          {children}
        </div>
      </div>
    </dialog>
  );
}

export interface MenuOverlayProps {
  children: React.ReactNode;
  tone?: OverlayTone;
  zIndex?: number;
  autoFocus?: boolean;
}

/**
 * A highly resilient menu wrapper that statically decouples scrolling from flexbox alignment.
 * It strictly avoids the clipping bug on mobile by preventing flex justify-center from being assigned
 * to the overflow-y-auto boundary. Plugs seamlessly into the AI's generation workflows.
 * The inner children should provide their own box styling (e.g., w-full max-w-md bg-slate-900 rounded).
 *
 * Kept as a `zIndex`-positioned `<div role="dialog" aria-modal="true" data-playground-modal="true">`
 * (backed by the host modal containment runtime) rather than a top-layer `showModal()` `<dialog>`,
 * so custom settings panels, confirmation `div`s, or toasts with a higher `zIndex` can still stack
 * above `MenuOverlay` without being trapped underneath the browser top layer.
 */
export function MenuOverlay({
  children,
  tone = 'neutral',
  zIndex = 40,
  autoFocus = true,
}: MenuOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fallbackTitleId = useId();
  const [titleId, setTitleId] = useState<string | undefined>(undefined);
  useOverlayFocusNavigation(containerRef, autoFocus);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const heading = container.querySelector<HTMLElement>(
      'h1, h2, h3, [role="heading"]',
    );
    if (heading && heading.textContent?.trim()) {
      if (!heading.id) {
        heading.id = fallbackTitleId;
      }
      setTitleId(heading.id);
    } else {
      setTitleId(undefined);
    }
  }, [children, fallbackTitleId]);

  useLayoutEffect(() => {
    const previousActive =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    return () => {
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label={titleId ? undefined : 'Game menu'}
      data-overlay-container=""
      data-playground-modal="true"
      className={`absolute inset-0 ${TONE_CLASS[tone]} overflow-y-auto touch-auto`}
      style={{zIndex}}>
      <div className="min-h-full flex flex-col items-center p-4">
        <div className="m-auto w-full max-w-md flex flex-col items-center">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'confirm'
  | 'cancel'
  | 'tap';

/** Represents the state of the pointer (mouse or touch). */
export interface PointerState {
  /** The X coordinate of the pointer. */
  x: number;
  /** The Y coordinate of the pointer. */
  y: number;
  /** Whether the pointer is currently pressed down. */
  down: boolean;
}

/** A snapshot of the input state at a specific frame. */
export interface InputSnapshot {
  /** Map of actions to their active state. */
  actions: Record<InputAction, boolean>;
  /** The current state of the pointer. */
  pointer: PointerState;
}

interface LogicalSize {
  width: number;
  height: number;
}

interface AndroidTvWindow extends Window {
  /** Injected by Android TV WebView when the host handles the Back key. */
  canHandleBackKey?: boolean;
}

const ACTION_KEYS: Record<string, InputAction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  A: 'left',
  KeyA: 'left',
  d: 'right',
  D: 'right',
  KeyD: 'right',
  w: 'up',
  W: 'up',
  KeyW: 'up',
  s: 'down',
  S: 'down',
  KeyS: 'down',
  Enter: 'confirm',
  ' ': 'confirm',
  Space: 'confirm',
  Escape: 'cancel',
};

/**
 * Initializes all input actions to a default 'false' state.
 */
const createEmptyActions = (): Record<InputAction, boolean> => ({
  left: false,
  right: false,
  up: false,
  down: false,
  confirm: false,
  cancel: false,
  tap: false,
});

/**
 * Calculates the pointer's logical X/Y coordinates on the canvas.
 */
const getPointerPosition = (
  event: PointerEvent,
  canvas: HTMLCanvasElement,
  logicalSize?: LogicalSize,
): {x: number; y: number} => {
  const rect = canvas.getBoundingClientRect();
  const width = logicalSize?.width ?? rect.width;
  const height = logicalSize?.height ?? rect.height;
  const x = (event.clientX - rect.left) * (width / rect.width);
  const y = (event.clientY - rect.top) * (height / rect.height);
  return {x, y};
};

/**
 * Hook to capture and manage user input (keyboard and pointer).
 * @param canvasRef Reference to the game canvas element.
 * @param enabled Whether input capture is enabled.
 * @param logicalSize Optional logical size of the canvas for coordinate scaling.
 * @returns A mutable ref containing the current input snapshot.
 */
export const useInput = (
  canvasRef: RefObject<HTMLCanvasElement>,
  enabled = true,
  logicalSize?: LogicalSize,
): MutableRefObject<InputSnapshot> => {
  const inputRef = useRef<InputSnapshot>({
    actions: createEmptyActions(),
    pointer: {x: 0, y: 0, down: false},
  });

  useEffect(() => {
    if (!enabled) {
      inputRef.current.actions = createEmptyActions();
      inputRef.current.pointer = {x: 0, y: 0, down: false};
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      const isArrowOrSpace =
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(
          event.key,
        ) ||
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          event.code,
        );
      const isEscapeWithHandshake =
        (event.key === 'Escape' || event.code === 'Escape') &&
        Boolean((window as AndroidTvWindow).canHandleBackKey);
      if (isEscapeWithHandshake) {
        event.preventDefault();
      } else if (isArrowOrSpace) {
        const active = document.activeElement;
        const isUiControlFocused =
          active instanceof HTMLElement &&
          active.matches(
            'button:not([disabled]), [data-tv-focusable], input, select, textarea',
          );
        const hasVisibleOverlayOrModal = Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-overlay-container], [data-tv-scope]',
          ),
        ).some(isVisible);
        if (!isUiControlFocused && !hasVisibleOverlayOrModal) {
          event.preventDefault();
        }
      }
      inputRef.current.actions[action] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = false;
    };

    const canvas = canvasRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      if (!canvas) return;
      if (typeof canvas.setPointerCapture === 'function') {
        canvas.setPointerCapture(event.pointerId);
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: true,
      };
      inputRef.current.actions.tap = true;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!canvas) return;
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: inputRef.current.pointer.down,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!canvas) return;
      if (
        typeof canvas.releasePointerCapture === 'function' &&
        canvas.hasPointerCapture(event.pointerId)
      ) {
        canvas.releasePointerCapture(event.pointerId);
      }
      inputRef.current.pointer = {
        ...getPointerPosition(event, canvas, logicalSize),
        down: false,
      };
      inputRef.current.actions.tap = false;
    };

    const handleBlur = () => {
      inputRef.current.actions = createEmptyActions();
      if (inputRef.current.pointer) {
        inputRef.current.pointer.down = false;
      }
      inputRef.current.actions.tap = false;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (canvas) {
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (canvas) {
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [canvasRef, enabled]);

  return inputRef;
};

/**
 * audio.ts — procedural sound effects via the Web Audio API.
 *
 * No asset files, no network: every sound is synthesized on the fly. Import the
 * shared `gameAudio` singleton, insert required SFX methods, and call them:
 *
 *   import { gameAudio } from './utils/helper';
 *
 *   // After inserting playArcadeLaser:
 *   gameAudio.playArcadeLaser();         // on shoot
 *
 * Autoplay: browsers block audio until the first user gesture. This module
 * unlocks itself on the first pointer/key/touch event, and every play call also
 * resumes the context — so it is safe to call any method at any time; calls made
 * before the first interaction simply no-op instead of throwing.
 *
 * Volume & mute are global (master): gameAudio.setVolume(0.4),
 * gameAudio.toggleMute().
 */

interface Beat {
  ctx: AudioContext;
  out: GainNode;
  now: number;
}

export type AudioStatusState =
  | 'uninitialized'
  | 'loading'
  | 'suspended'
  | 'active'
  | 'unavailable';

export type EngineSoundProfile = 'sports' | 'supercar' | 'offroad' | 'motorcycle';
export type ExhaustSoundProfile = 'stock' | 'sport' | 'performance' | 'titanium';

function createWarmExhaustCurve(): Float32Array<ArrayBuffer> {
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Gentle warm tube-style soft clipping (no harsh odd-harmonic fuzz)
    curve[i] = Math.tanh(x * 1.45);
  }
  return curve;
}

/**
 * Generates a warm, band-limited 4-stroke combustion PeriodicWave using Fourier harmonics.
 * Completely avoids the harsh upper aliasing buzz of raw sawtooth/square waves.
 */
function createCombustionWave(
  ctx: AudioContext,
  variant: 'warm' | 'silky' | 'deep',
): PeriodicWave {
  const real = new Float32Array(9);
  const imag = new Float32Array(9);
  if (variant === 'deep') {
    // Deep V8 chesty fundamental + 2nd + 3rd
    imag[1] = 1.0;
    imag[2] = 0.62;
    imag[3] = 0.34;
    imag[4] = 0.16;
    imag[5] = 0.06;
  } else if (variant === 'silky') {
    // Smooth sportbike / V12 harmonic blend (clean & musical, zero buzz)
    imag[1] = 1.0;
    imag[2] = 0.48;
    imag[3] = 0.24;
    imag[4] = 0.09;
    imag[5] = 0.03;
  } else {
    // Rich inline-6 / sports exhaust pulse
    imag[1] = 1.0;
    imag[2] = 0.58;
    imag[3] = 0.32;
    imag[4] = 0.14;
    imag[5] = 0.05;
    imag[6] = 0.02;
  }
  return ctx.createPeriodicWave(real, imag, {disableNormalization: false});
}

class GameAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private master: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private vehicleFxBus: GainNode | null = null;
  private envBus: GainNode | null = null;
  private uiBus: GainNode | null = null;

  private muted = false; // Master SFX/Engine muted
  private masterVol = 0.9;
  private engineVol = 0.85;
  private vehicleFxVol = 0.75;
  private envVol = 0.55;
  private uiVol = 0.65;

  private status: AudioStatusState = 'uninitialized';
  private statusListeners = new Set<(s: AudioStatusState) => void>();
  private unlockAttached = false;

  // Warm band-limited multi-layer engine nodes (zero harsh square waves)
  private engineOscSub: OscillatorNode | null = null;
  private engineOscPrimary: OscillatorNode | null = null;
  private engineOscHarmonic: OscillatorNode | null = null;
  private engineOscUpper: OscillatorNode | null = null;
  private engineLfo: OscillatorNode | null = null;
  private engineLfoGain: GainNode | null = null;

  private engineMixSub: GainNode | null = null;
  private engineMixPrimary: GainNode | null = null;
  private engineMixHarmonic: GainNode | null = null;
  private engineMixUpper: GainNode | null = null;
  private exhaustAirNode: AudioBufferSourceNode | null = null;
  private exhaustAirFilter: BiquadFilterNode | null = null;
  private exhaustAirGain: GainNode | null = null;

  private engineShaper: WaveShaperNode | null = null;
  private enginePeak: BiquadFilterNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineHighCut: BiquadFilterNode | null = null;
  private engineMasterGain: GainNode | null = null;

  private waveWarm: PeriodicWave | null = null;
  private waveSilky: PeriodicWave | null = null;
  private waveDeep: PeriodicWave | null = null;
  private activeWaveProfile: EngineSoundProfile | null = null;

  // Turbo spool oscillator
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  // Tire friction, road roll rumble, brake & wind
  private roadRumbleNode: AudioBufferSourceNode | null = null;
  private roadRumbleFilter: BiquadFilterNode | null = null;
  private roadRumbleGain: GainNode | null = null;

  private tireNoiseNode: AudioBufferSourceNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private tireSquealOsc1: OscillatorNode | null = null;
  private tireSquealGain: GainNode | null = null;

  private brakeNoiseNode: AudioBufferSourceNode | null = null;
  private brakeFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;

  private windNoiseNode: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private rainNoiseNode: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private currentRpm = 0.2;
  private prevThrottle = 0;
  private shiftDipTimer = 0;
  private exhaustPopCooldown = 0;
  private bovCooldown = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('playground-mute', (e: Event) => {
        const customEvent = e as CustomEvent<{muted: boolean}>;
        this.setMuted(customEvent.detail.muted);
      });
    }
  }

  private setStatus(next: AudioStatusState) {
    if (this.status === next) return;
    this.status = next;
    this.statusListeners.forEach((cb) => cb(next));
  }

  getAudioStatus(): AudioStatusState {
    if (this.ctx) {
      if (this.ctx.state === 'running') return 'active';
      if (this.ctx.state === 'suspended') return 'suspended';
    }
    return this.status;
  }

  subscribeStatus(cb: (s: AudioStatusState) => void): () => void {
    this.statusListeners.add(cb);
    cb(this.getAudioStatus());
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  // --- Context lifecycle -----------------------------------------------------

  private ensure(): AudioContext | null {
    if (this.ctx && this.ctx.state !== 'closed') {
      this.syncStatusFromContext();
      return this.ctx;
    }
    if (typeof window === 'undefined') return null;

    const Ctor =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!Ctor) {
      this.setStatus('unavailable');
      console.warn('[audio] Web Audio API not supported');
      return null;
    }

    try {
      this.setStatus('loading');
      const ctx = new Ctor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.15, ctx.currentTime);

      const master = ctx.createGain();
      const engineBus = ctx.createGain();
      const vehicleFxBus = ctx.createGain();
      const envBus = ctx.createGain();
      const uiBus = ctx.createGain();

      master.gain.setValueAtTime(this.muted ? 0 : this.masterVol, ctx.currentTime);
      engineBus.gain.setValueAtTime(this.engineVol, ctx.currentTime);
      vehicleFxBus.gain.setValueAtTime(this.vehicleFxVol, ctx.currentTime);
      envBus.gain.setValueAtTime(this.envVol, ctx.currentTime);
      uiBus.gain.setValueAtTime(this.uiVol, ctx.currentTime);

      engineBus.connect(master);
      vehicleFxBus.connect(master);
      envBus.connect(master);
      uiBus.connect(master);
      master.connect(compressor);
      compressor.connect(ctx.destination);

      ctx.onstatechange = () => {
        this.syncStatusFromContext();
      };

      this.ctx = ctx;
      this.compressor = compressor;
      this.master = master;
      this.engineBus = engineBus;
      this.vehicleFxBus = vehicleFxBus;
      this.envBus = envBus;
      this.uiBus = uiBus;

      this.syncStatusFromContext();
      this.attachUnlock();
      return ctx;
    } catch {
      this.setStatus('unavailable');
      return null;
    }
  }

  private syncStatusFromContext() {
    if (!this.ctx) return;
    if (this.ctx.state === 'running') {
      this.setStatus('active');
    } else if (this.ctx.state === 'suspended') {
      this.setStatus('suspended');
    } else {
      this.setStatus('unavailable');
    }
  }

  /** Resume the context on the first user gesture. */
  private attachUnlock() {
    if (typeof window === 'undefined' || this.unlockAttached) return;
    this.unlockAttached = true;
    const unlock = () => {
      void this.unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, {passive: true});
    window.addEventListener('keydown', unlock, {passive: true});
    window.addEventListener('touchstart', unlock, {passive: true});
  }

  /** Explicit user-gesture audio unlock & warm-up. */
  async unlockAudio(): Promise<boolean> {
    const ctx = this.ensure();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        // Silent 1-sample kickstart for strict WebKit browsers
        try {
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
        } catch {
          // ignore
        }
        this.ensureEngineNodes();
        this.syncStatusFromContext();
        return true;
      }
    } catch {
      this.syncStatusFromContext();
    }
    return false;
  }

  /** Manually resume the context. */
  resume() {
    void this.unlockAudio();
  }

  private begin(channel: 'ui' | 'vehicleFx' | 'env' = 'ui'): Beat | null {
    const ctx = this.ensure();
    const out =
      channel === 'vehicleFx'
        ? this.vehicleFxBus
        : channel === 'env'
          ? this.envBus
          : this.uiBus;
    if (!ctx || !out || this.muted) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return {ctx, out, now: ctx.currentTime};
  }

  // --- Channel Volume & Mute Controls ---------------------------------------

  setVolume(v: number) {
    this.setChannelVolumes({vehicleFxVolume: v, uiVolume: v});
  }

  setChannelVolumes(opts: {
    masterVolume?: number;
    engineVolume?: number;
    vehicleFxVolume?: number;
    environmentVolume?: number;
    uiVolume?: number;
  }) {
    if (opts.masterVolume !== undefined) {
      this.masterVol = Math.max(0, Math.min(1, opts.masterVolume));
    }
    if (opts.engineVolume !== undefined) {
      this.engineVol = Math.max(0, Math.min(1, opts.engineVolume));
    }
    if (opts.vehicleFxVolume !== undefined) {
      this.vehicleFxVol = Math.max(0, Math.min(1, opts.vehicleFxVolume));
    }
    if (opts.environmentVolume !== undefined) {
      this.envVol = Math.max(0, Math.min(1, opts.environmentVolume));
    }
    if (opts.uiVolume !== undefined) {
      this.uiVol = Math.max(0, Math.min(1, opts.uiVolume));
    }

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.02);
    }
    if (this.engineBus) {
      this.engineBus.gain.setTargetAtTime(this.engineVol, now, 0.02);
    }
    if (this.vehicleFxBus) {
      this.vehicleFxBus.gain.setTargetAtTime(this.vehicleFxVol, now, 0.02);
    }
    if (this.envBus) {
      this.envBus.gain.setTargetAtTime(this.envVol, now, 0.02);
    }
    if (this.uiBus) {
      this.uiBus.gain.setTargetAtTime(this.uiVol, now, 0.02);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(
        muted ? 0 : this.masterVol,
        this.ctx.currentTime,
        0.02,
      );
    }
    if (muted) {
      this.stopEngineSound();
    }
  }

  getMuteState(): boolean {
    return this.muted;
  }

  // --- Synthesis helpers -----------------------------------------------------

  private blip(
    b: Beat,
    at: number,
    o: {
      freq: number;
      freqTo?: number;
      dur: number;
      type?: OscillatorType;
      gain?: number;
      glide?: 'exp' | 'lin';
    },
  ) {
    const {ctx, out} = b;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(o.freq, at);
    if (o.freqTo !== undefined) {
      if ((o.glide ?? 'exp') === 'lin') {
        osc.frequency.linearRampToValueAtTime(o.freqTo, at + o.dur);
      } else {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(1, o.freqTo),
          at + o.dur,
        );
      }
    }

    const peak = o.gain ?? 0.15;
    g.gain.setValueAtTime(peak, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + o.dur);

    osc.connect(g);
    g.connect(out);
    osc.start(at);
    osc.stop(at + o.dur + 0.02);
  }

  private noiseBurst(
    b: Beat,
    at: number,
    o: {dur: number; gain?: number; from?: number; to?: number; type?: BiquadFilterType},
  ) {
    const {ctx, out} = b;
    const len = Math.max(1, Math.floor(ctx.sampleRate * o.dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = o.type ?? 'lowpass';
    filter.frequency.setValueAtTime(o.from ?? 1000, at);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(1, o.to ?? 80),
      at + o.dur,
    );

    const g = ctx.createGain();
    g.gain.setValueAtTime(o.gain ?? 0.18, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + o.dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(at);
    src.stop(at + o.dur);
  }

  private vary(amount = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  playTone(o: {
    type?: OscillatorType;
    freq: number;
    freqTo?: number;
    dur?: number;
    gain?: number;
  }) {
    const b = this.begin('ui');
    if (!b) return;
    this.blip(b, b.now, {
      type: o.type,
      freq: o.freq,
      freqTo: o.freqTo,
      dur: o.dur ?? 0.15,
      gain: o.gain,
    });
  }

  // ===========================================================================
  // IMMERSIVE MULTI-HARMONIC RPM ENGINE, TIRE, BRAKE & WIND AUDIO SYSTEM
  // ===========================================================================

  private ensureEngineNodes(): boolean {
    const ctx = this.ensure();
    if (!ctx || !this.engineBus || !this.vehicleFxBus || !this.envBus) return false;
    if (ctx.state !== 'running') return false;
    if (this.engineOscPrimary && this.engineMasterGain) return true;

    try {
      const now = ctx.currentTime;

      this.waveWarm = createCombustionWave(ctx, 'warm');
      this.waveSilky = createCombustionWave(ctx, 'silky');
      this.waveDeep = createCombustionWave(ctx, 'deep');

      // 1. Warm Band-Limited Combustion Engine Chain -> engineBus
      const oscSub = ctx.createOscillator();
      oscSub.type = 'sine';
      oscSub.frequency.setValueAtTime(30, now);

      const oscPrimary = ctx.createOscillator();
      oscPrimary.setPeriodicWave(this.waveWarm);
      oscPrimary.frequency.setValueAtTime(52, now);

      const oscHarmonic = ctx.createOscillator();
      oscHarmonic.setPeriodicWave(this.waveSilky);
      oscHarmonic.frequency.setValueAtTime(78, now);

      const oscUpper = ctx.createOscillator();
      oscUpper.type = 'triangle';
      oscUpper.frequency.setValueAtTime(104, now);

      // Subtle organic mechanical flutter LFO on pitch (prevents robotic synth drone)
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(14, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(1.1, now);
      lfo.connect(lfoGain);
      lfoGain.connect(oscPrimary.frequency);
      lfoGain.connect(oscHarmonic.frequency);

      const mixSub = ctx.createGain();
      mixSub.gain.setValueAtTime(0.55, now);

      const mixPrimary = ctx.createGain();
      mixPrimary.gain.setValueAtTime(0.65, now);

      const mixHarmonic = ctx.createGain();
      mixHarmonic.gain.setValueAtTime(0.32, now);

      const mixUpper = ctx.createGain();
      mixUpper.gain.setValueAtTime(0.14, now);

      // Shared seamless warm brown/pink noise buffer (3 seconds so zero audible loop)
      const bufLen = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.92 * b0 + 0.08 * white;
        b1 = 0.72 * b1 + 0.28 * b0;
        data[i] = b1 * 0.75 + white * 0.25;
      }

      // Warm exhaust airflow breath layered softly into the engine core
      const exAirSrc = ctx.createBufferSource();
      exAirSrc.buffer = noiseBuf;
      exAirSrc.loop = true;
      const exAirFilter = ctx.createBiquadFilter();
      exAirFilter.type = 'bandpass';
      exAirFilter.frequency.setValueAtTime(240, now);
      exAirFilter.Q.setValueAtTime(1.1, now);
      const exAirGain = ctx.createGain();
      exAirGain.gain.setValueAtTime(0.12, now);
      exAirSrc.connect(exAirFilter);
      exAirFilter.connect(exAirGain);

      const shaper = ctx.createWaveShaper();
      shaper.curve = createWarmExhaustCurve();
      shaper.oversample = '2x';

      // Exhaust chamber body resonance
      const peakFilter = ctx.createBiquadFilter();
      peakFilter.type = 'peaking';
      peakFilter.frequency.setValueAtTime(145, now);
      peakFilter.Q.setValueAtTime(1.4, now);
      peakFilter.gain.setValueAtTime(4.5, now);

      // Dynamic throttle-responsive warm lowpass
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(340, now);
      lowpass.Q.setValueAtTime(0.85, now);

      // Gentle high-shelf attenuation so high RPM is silky & never harsh or fatiguing
      const highCut = ctx.createBiquadFilter();
      highCut.type = 'highshelf';
      highCut.frequency.setValueAtTime(1450, now);
      highCut.gain.setValueAtTime(-10, now);

      const engineGain = ctx.createGain();
      engineGain.gain.setValueAtTime(0, now);

      oscSub.connect(mixSub);
      oscPrimary.connect(mixPrimary);
      oscHarmonic.connect(mixHarmonic);
      oscUpper.connect(mixUpper);

      mixSub.connect(shaper);
      mixPrimary.connect(shaper);
      mixHarmonic.connect(shaper);
      mixUpper.connect(shaper);
      exAirGain.connect(shaper);

      shaper.connect(peakFilter);
      peakFilter.connect(lowpass);
      lowpass.connect(highCut);
      highCut.connect(engineGain);
      engineGain.connect(this.engineBus);

      oscSub.start();
      oscPrimary.start();
      oscHarmonic.start();
      oscUpper.start();
      lfo.start();
      exAirSrc.start();

      // 2. Subtle Turbocharger Spool -> vehicleFxBus
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.setValueAtTime(1200, now);
      const turboGain = ctx.createGain();
      turboGain.gain.setValueAtTime(0, now);
      turboOsc.connect(turboGain);
      turboGain.connect(this.vehicleFxBus);
      turboOsc.start();

      // 3. Subtle Road & Suspension Tire Roll Rumble -> vehicleFxBus
      const roadSrc = ctx.createBufferSource();
      roadSrc.buffer = noiseBuf;
      roadSrc.loop = true;
      const roadFilter = ctx.createBiquadFilter();
      roadFilter.type = 'lowpass';
      roadFilter.frequency.setValueAtTime(135, now);
      const roadGain = ctx.createGain();
      roadGain.gain.setValueAtTime(0, now);
      roadSrc.connect(roadFilter);
      roadFilter.connect(roadGain);
      roadGain.connect(this.vehicleFxBus);
      roadSrc.start();

      // 4. Tire Friction & Controlled Cornering Scrub -> vehicleFxBus
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = noiseBuf;
      tireSrc.loop = true;
      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.setValueAtTime(1050, now);
      tireFilter.Q.setValueAtTime(2.6, now);
      const tireGain = ctx.createGain();
      tireGain.gain.setValueAtTime(0, now);
      tireSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(this.vehicleFxBus);
      tireSrc.start();

      const squeal1 = ctx.createOscillator();
      squeal1.type = 'sine';
      squeal1.frequency.setValueAtTime(980, now);
      const squealGain = ctx.createGain();
      squealGain.gain.setValueAtTime(0, now);
      squeal1.connect(squealGain);
      squealGain.connect(this.vehicleFxBus);
      squeal1.start();

      // 5. Brake Pad Friction -> vehicleFxBus
      const brakeSrc = ctx.createBufferSource();
      brakeSrc.buffer = noiseBuf;
      brakeSrc.loop = true;
      const brakeFilter = ctx.createBiquadFilter();
      brakeFilter.type = 'bandpass';
      brakeFilter.frequency.setValueAtTime(1550, now);
      brakeFilter.Q.setValueAtTime(3.2, now);
      const brakeGain = ctx.createGain();
      brakeGain.gain.setValueAtTime(0, now);
      brakeSrc.connect(brakeFilter);
      brakeFilter.connect(brakeGain);
      brakeGain.connect(this.vehicleFxBus);
      brakeSrc.start();

      // 6. High-Altitude Wind Rush -> envBus
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(360, now);
      windFilter.Q.setValueAtTime(0.75, now);
      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0, now);
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(this.envBus);
      windSrc.start();

      this.engineOscSub = oscSub;
      this.engineOscPrimary = oscPrimary;
      this.engineOscHarmonic = oscHarmonic;
      this.engineOscUpper = oscUpper;
      this.engineLfo = lfo;
      this.engineLfoGain = lfoGain;

      this.engineMixSub = mixSub;
      this.engineMixPrimary = mixPrimary;
      this.engineMixHarmonic = mixHarmonic;
      this.engineMixUpper = mixUpper;
      this.exhaustAirNode = exAirSrc;
      this.exhaustAirFilter = exAirFilter;
      this.exhaustAirGain = exAirGain;

      this.engineShaper = shaper;
      this.enginePeak = peakFilter;
      this.engineFilter = lowpass;
      this.engineHighCut = highCut;
      this.engineMasterGain = engineGain;

      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      this.roadRumbleNode = roadSrc;
      this.roadRumbleFilter = roadFilter;
      this.roadRumbleGain = roadGain;

      this.tireNoiseNode = tireSrc;
      this.tireFilter = tireFilter;
      this.tireGain = tireGain;
      this.tireSquealOsc1 = squeal1;
      this.tireSquealGain = squealGain;

      this.brakeNoiseNode = brakeSrc;
      this.brakeFilter = brakeFilter;
      this.brakeGain = brakeGain;

      // 7. Dynamic City Rain & Urban Ambience -> envBus
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.setValueAtTime(1400, now);
      rainFilter.Q.setValueAtTime(0.65, now);
      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(0, now);
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(this.envBus);
      rainSrc.start();

      this.windNoiseNode = windSrc;
      this.windFilter = windFilter;
      this.windGain = windGain;
      this.rainNoiseNode = rainSrc;
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;

      return true;
    } catch {
      return false;
    }
  }

  /** Plays realistic soft exhaust overrun burble/pops on deceleration. */
  playExhaustPop(exhaust: ExhaustSoundProfile = 'performance') {
    const b = this.begin('vehicleFx');
    if (!b) return;
    const count = exhaust === 'titanium' ? 3 : exhaust === 'performance' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const t = b.now + i * (0.055 + Math.random() * 0.04);
      const v = this.vary(0.12);
      this.blip(b, t, {
        type: 'sine',
        freq: 118 * v,
        freqTo: 42 * v,
        dur: 0.075,
        gain: exhaust === 'titanium' ? 0.13 : 0.095,
      });
      this.noiseBurst(b, t, {
        dur: 0.06,
        gain: exhaust === 'titanium' ? 0.09 : 0.065,
        from: 650,
        to: 140,
      });
    }
  }

  /** Subtle turbo blow-off valve flutter when lifting off boost. */
  playTurboBlowOff() {
    const b = this.begin('vehicleFx');
    if (!b) return;
    this.noiseBurst(b, b.now, {
      dur: 0.2,
      gain: 0.075,
      from: 2400,
      to: 750,
      type: 'bandpass',
    });
  }

  /**
   * Synchronizes warm, non-fatiguing RPM engine layers, turbo spool, road roll rumble,
   * tire friction, braking, wind rush, and interior/exterior acoustic filtering.
   */
  updateEngineSound(
    speedRatio: number,
    throttle: number,
    braking: boolean,
    drifting: boolean,
    grounded: boolean,
    pitchScale = 1.0,
    profile: EngineSoundProfile = 'sports',
    rpmNormInput?: number,
    slipIntensity = 0,
    dt = 0.016,
    exhaustProfile: ExhaustSoundProfile = 'stock',
    isInterior = false,
    turboLevel = 0,
    surfaceRoughness = 0,
    rainIntensity = 0,
    isCity = false,
  ) {
    if (this.muted) {
      this.stopEngineSound();
      return;
    }
    if (!this.ensureEngineNodes()) return;
    const ctx = this.ctx;
    if (
      !ctx ||
      !this.engineOscSub ||
      !this.engineOscPrimary ||
      !this.engineOscHarmonic ||
      !this.engineOscUpper ||
      !this.engineLfo ||
      !this.engineLfoGain ||
      !this.engineMixSub ||
      !this.engineMixPrimary ||
      !this.engineMixHarmonic ||
      !this.engineMixUpper ||
      !this.exhaustAirFilter ||
      !this.exhaustAirGain ||
      !this.engineFilter ||
      !this.enginePeak ||
      !this.engineHighCut ||
      !this.engineMasterGain ||
      !this.turboOsc ||
      !this.turboGain ||
      !this.roadRumbleFilter ||
      !this.roadRumbleGain ||
      !this.tireGain ||
      !this.tireFilter ||
      !this.tireSquealGain ||
      !this.tireSquealOsc1 ||
      !this.brakeGain ||
      !this.windGain ||
      !this.windFilter
    ) {
      return;
    }

    // Switch PeriodicWave gently when player switches vehicle class
    if (this.activeWaveProfile !== profile && this.waveWarm && this.waveSilky && this.waveDeep) {
      this.activeWaveProfile = profile;
      if (profile === 'offroad') {
        this.engineOscPrimary.setPeriodicWave(this.waveDeep);
        this.engineOscHarmonic.setPeriodicWave(this.waveDeep);
      } else if (profile === 'motorcycle' || profile === 'supercar') {
        this.engineOscPrimary.setPeriodicWave(this.waveSilky);
        this.engineOscHarmonic.setPeriodicWave(this.waveSilky);
      } else {
        this.engineOscPrimary.setPeriodicWave(this.waveWarm);
        this.engineOscHarmonic.setPeriodicWave(this.waveSilky);
      }
    }

    if (this.shiftDipTimer > 0) this.shiftDipTimer = Math.max(0, this.shiftDipTimer - dt);
    if (this.exhaustPopCooldown > 0) this.exhaustPopCooldown = Math.max(0, this.exhaustPopCooldown - dt);
    if (this.bovCooldown > 0) this.bovCooldown = Math.max(0, this.bovCooldown - dt);

    const now = ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(1.4, speedRatio));
    const targetRpm =
      rpmNormInput !== undefined
        ? Math.max(0.16, Math.min(1.04, rpmNormInput))
        : Math.max(
            0.18,
            Math.min(
              1.0,
              0.18 + ((clampedSpeed * 4.2) % 1) * 0.38 + clampedSpeed * 0.44,
            ),
          );

    const lerpRate = throttle > 0.1 ? 13 : 8.5;
    this.currentRpm += (targetRpm - this.currentRpm) * Math.min(1, lerpRate * dt);
    const rpm = this.currentRpm;

    // Lift-off exhaust pops (upgraded exhaust) & Turbo Blow-Off Valve
    if (this.prevThrottle > 0.4 && throttle <= 0.1 && rpm > 0.58) {
      if (exhaustProfile !== 'stock' && this.exhaustPopCooldown <= 0) {
        this.playExhaustPop(exhaustProfile);
        this.exhaustPopCooldown = 0.85;
      }
      if ((turboLevel > 0 || profile === 'supercar') && this.bovCooldown <= 0) {
        this.playTurboBlowOff();
        this.bovCooldown = 1.25;
      }
    }
    this.prevThrottle = throttle;

    // Musical, realistic, non-fatiguing RPM pitch ranges per vehicle class
    let baseMin = 38;
    let baseMax = 126;
    let subRatio = 0.5;
    let harmRatio = 1.5;
    let upperRatio = 2.0;
    let filterMin = 240;
    let filterMax = 1280;
    let peakFreq = 135;

    if (profile === 'supercar') {
      baseMin = 48;
      baseMax = 162;
      subRatio = 0.5;
      harmRatio = 1.5;
      upperRatio = 2.5;
      filterMin = 300;
      filterMax = 1650;
      peakFreq = 215;
    } else if (profile === 'offroad') {
      baseMin = 29;
      baseMax = 92;
      subRatio = 0.5;
      harmRatio = 1.03; // Authentic V8 cross-plane dual-bank burble
      upperRatio = 1.5;
      filterMin = 200;
      filterMax = 960;
      peakFreq = 102;
    } else if (profile === 'motorcycle') {
      // Smooth thrilling inline-4 sportbike (zero buzzing or piercing highs!)
      baseMin = 54;
      baseMax = 178;
      subRatio = 0.5;
      harmRatio = 1.5;
      upperRatio = 2.0;
      filterMin = 280;
      filterMax = 1480;
      peakFreq = 240;
    }

    const exSubBoost =
      exhaustProfile === 'titanium'
        ? 0.16
        : exhaustProfile === 'performance'
          ? 0.13
          : exhaustProfile === 'sport'
            ? 0.08
            : 0;
    const exFilterBoost =
      exhaustProfile === 'titanium'
        ? 1.18
        : exhaustProfile === 'performance'
          ? 1.12
          : exhaustProfile === 'sport'
            ? 1.06
            : 1.0;

    // Normalize pitch scale mildly so motorcycle stays velvety & musical
    const gentlePitchScale = 0.72 + pitchScale * 0.28;
    const baseFreq = (baseMin + rpm * (baseMax - baseMin)) * gentlePitchScale;

    this.engineOscSub.frequency.setTargetAtTime(baseFreq * subRatio, now, 0.03);
    this.engineOscPrimary.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.engineOscHarmonic.frequency.setTargetAtTime(baseFreq * harmRatio, now, 0.03);
    this.engineOscUpper.frequency.setTargetAtTime(baseFreq * upperRatio, now, 0.03);

    // Organic combustion idle pulse rate rises smoothly with RPM
    this.engineLfo.frequency.setTargetAtTime(9 + rpm * 22, now, 0.05);
    this.engineLfoGain.gain.setTargetAtTime(
      profile === 'offroad' ? 1.8 : 0.75 + (1 - rpm) * 0.6,
      now,
      0.05,
    );

    const wLow = Math.max(0.25, 1 - Math.max(0, rpm - 0.35) * 0.7);
    const wMid = Math.max(0.15, 1 - Math.abs(rpm - 0.6) * 1.4);
    const wHigh = Math.max(0.05, Math.min(0.45, (rpm - 0.45) * 0.7));

    this.engineMixSub.gain.setTargetAtTime(0.54 + exSubBoost + throttle * 0.12, now, 0.045);
    this.engineMixPrimary.gain.setTargetAtTime(0.42 + wLow * 0.28 + throttle * 0.08, now, 0.045);
    this.engineMixHarmonic.gain.setTargetAtTime(0.14 + wMid * 0.32 + throttle * 0.08, now, 0.045);
    this.engineMixUpper.gain.setTargetAtTime(0.04 + wHigh * 0.22, now, 0.045);

    // Soft filtered exhaust breath noise
    this.exhaustAirFilter.frequency.setTargetAtTime(180 + rpm * 420, now, 0.05);
    this.exhaustAirGain.gain.setTargetAtTime(
      0.07 + throttle * 0.1 + rpm * 0.06,
      now,
      0.05,
    );

    // Interior / Hood camera applies warm cabin induction acoustics vs open-air chase camera
    const cabinFilterScale = isInterior ? 0.76 : 1.0;
    const throttleOpen = throttle > 0.08 ? 1.0 : braking ? 0.35 : 0.48;
    const cutoff =
      (filterMin + (filterMax - filterMin) * (rpm * 0.68 + throttleOpen * 0.32)) *
      exFilterBoost *
      cabinFilterScale;
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.045);
    this.enginePeak.frequency.setTargetAtTime(peakFreq + rpm * 95, now, 0.05);
    this.engineHighCut.gain.setTargetAtTime(isInterior ? -13 : -9.5, now, 0.06);

    const shiftCut = this.shiftDipTimer > 0 ? 0.52 : 1.0;
    const targetGain =
      (throttle > 0.08
        ? 0.28 + rpm * 0.14
        : braking && clampedSpeed > 0.12
          ? 0.20 + rpm * 0.07
          : 0.16 + rpm * 0.07) * shiftCut;
    this.engineMasterGain.gain.setTargetAtTime(
      Math.min(0.46, targetGain),
      now,
      0.045,
    );

    // Subtle Turbocharger Spool (active when turbo upgraded or supercar under throttle)
    const hasTurbo = turboLevel > 0 || profile === 'supercar';
    const turboLevelGain =
      hasTurbo && throttle > 0.25 && rpm > 0.38
        ? Math.min(0.022, (rpm - 0.35) * 0.026 * (0.65 + turboLevel * 0.2))
        : 0;
    this.turboOsc.frequency.setTargetAtTime(1150 + rpm * 1650, now, 0.06);
    this.turboGain.gain.setTargetAtTime(turboLevelGain, now, 0.07);

    // Subtle Road & Suspension Tire Roll Rumble
    const rumbleLevel = grounded
      ? Math.min(0.18, clampedSpeed * 0.11 + surfaceRoughness * 0.08)
      : 0;
    this.roadRumbleFilter.frequency.setTargetAtTime(
      115 + clampedSpeed * 95 + surfaceRoughness * 60,
      now,
      0.06,
    );
    this.roadRumbleGain.gain.setTargetAtTime(rumbleLevel, now, 0.05);

    // Tire friction, wet-asphalt splash hiss & controlled cornering scrub
    const effectiveSlip = grounded ? Math.max(drifting ? 0.7 : 0, slipIntensity) : 0;
    const wetTireBoost = rainIntensity > 0 && grounded ? clampedSpeed * 0.095 : 0;
    const tireNoiseLevel =
      grounded && clampedSpeed > 0.1
        ? Math.min(0.24, clampedSpeed * 0.04 + effectiveSlip * 0.13 + wetTireBoost)
        : 0;
    const squealLevel =
      grounded && effectiveSlip > 0.28 && clampedSpeed > 0.2
        ? Math.min(0.042, (effectiveSlip - 0.25) * 0.065 * Math.min(1, clampedSpeed)) *
          (rainIntensity > 0 ? 0.55 : 1.0)
        : 0;

    this.tireFilter.frequency.setTargetAtTime(
      (rainIntensity > 0 ? 1280 : 840) + clampedSpeed * 480,
      now,
      0.05,
    );
    this.tireGain.gain.setTargetAtTime(tireNoiseLevel, now, 0.045);
    this.tireSquealOsc1.frequency.setTargetAtTime(920 + effectiveSlip * 180, now, 0.06);
    this.tireSquealGain.gain.setTargetAtTime(squealLevel, now, 0.05);

    // Braking friction sound
    const brakeLevel =
      grounded && braking && clampedSpeed > 0.1
        ? Math.min(0.095, clampedSpeed * 0.085)
        : 0;
    this.brakeGain.gain.setTargetAtTime(brakeLevel, now, 0.05);

    // High-altitude wind rush (softer in interior/hood camera)
    const windScale = isInterior ? 0.45 : 1.0;
    const windLevel =
      Math.min(0.16, clampedSpeed * 0.085 + (!grounded ? 0.06 : 0)) * windScale;
    this.windFilter.frequency.setTargetAtTime(
      300 + clampedSpeed * 520 + (!grounded ? 200 : 0),
      now,
      0.07,
    );
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.07);

    // Dynamic City Rain & Urban Ambience
    if (this.rainGain && this.rainFilter) {
      const targetRain =
        rainIntensity > 0
          ? (isInterior ? 0.085 : 0.145) * rainIntensity
          : isCity
            ? 0.022
            : 0;
      this.rainFilter.frequency.setTargetAtTime(
        rainIntensity > 0 ? (isInterior ? 900 : 1450) : 260,
        now,
        0.1,
      );
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.12);
    }
  }

  /** Plays a smooth mechanical gear-shift transition and brief RPM dip. */
  playGearShift(up: boolean) {
    this.shiftDipTimer = 0.065;
    const b = this.begin('vehicleFx');
    if (!b) return;
    const v = this.vary(0.04);
    if (up) {
      this.blip(b, b.now, {type: 'sine', freq: 165 * v, freqTo: 95 * v, dur: 0.075, gain: 0.12});
      this.noiseBurst(b, b.now, {dur: 0.06, gain: 0.085, from: 680, to: 180});
    } else {
      this.blip(b, b.now, {type: 'triangle', freq: 118 * v, freqTo: 185 * v, dur: 0.085, gain: 0.1});
      this.noiseBurst(b, b.now, {dur: 0.05, gain: 0.065, from: 540, to: 180});
    }
  }

  /** Silences all continuous engine, turbo, road, tire, brake, and wind audio immediately. */
  stopEngineSound() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.engineMasterGain) this.engineMasterGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.turboGain) this.turboGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.roadRumbleGain) this.roadRumbleGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.tireGain) this.tireGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.tireSquealGain) this.tireSquealGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.brakeGain) this.brakeGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.windGain) this.windGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(0, now, 0.04);
  }

  playPurchaseSuccess() {
    const b = this.begin('ui');
    if (!b) return;
    this.blip(b, b.now, {type: 'triangle', freq: 587.33, dur: 0.08, gain: 0.12});
    this.blip(b, b.now + 0.06, {type: 'sine', freq: 880, dur: 0.12, gain: 0.14});
    this.blip(b, b.now + 0.12, {type: 'sine', freq: 1174.66, dur: 0.18, gain: 0.12});
  }

  playRepairWrench() {
    const b = this.begin('ui');
    if (!b) return;
    this.blip(b, b.now, {type: 'square', freq: 340, freqTo: 520, dur: 0.09, gain: 0.1});
    this.blip(b, b.now + 0.1, {type: 'sine', freq: 660, freqTo: 990, dur: 0.14, gain: 0.12});
  }

  /** Realistic dual-tone urban car horn (triggered on traffic impacts or tight near-misses). */
  playCarHorn(heavyTruck = false) {
    const b = this.begin('vehicleFx');
    if (!b) return;
    const v = this.vary(0.03);
    const dur = heavyTruck ? 0.52 : 0.34;
    if (heavyTruck) {
      // Deep air-horn chord for industrial trucks
      this.blip(b, b.now, {type: 'sawtooth', freq: 185 * v, dur, gain: 0.085});
      this.blip(b, b.now, {type: 'triangle', freq: 233 * v, dur, gain: 0.095});
    } else {
      // Authentic F4 + A4 automotive dual-tone horn
      this.blip(b, b.now, {type: 'sawtooth', freq: 349.2 * v, dur, gain: 0.06});
      this.blip(b, b.now, {type: 'triangle', freq: 440.0 * v, dur, gain: 0.075});
    }
  }

  /** Heavy metallic crunch, low chassis thud, and glass clink scaled by impact velocity. */
  playCollisionImpact(severity = 0.5) {
    const b = this.begin('vehicleFx');
    if (!b) return;
    const v = this.vary(0.08);
    const s = Math.max(0.35, Math.min(1.45, severity * 2.2));
    // Deep structural body thud
    this.blip(b, b.now, {
      type: 'sine',
      freq: 120 * v,
      freqTo: 26 * v,
      dur: 0.22,
      gain: 0.28 * s,
    });
    // Metallic sheet-metal crunch burst
    this.noiseBurst(b, b.now, {
      dur: 0.2,
      gain: 0.22 * s,
      from: 1350,
      to: 140,
      type: 'lowpass',
    });
    this.blip(b, b.now + 0.015, {
      type: 'triangle',
      freq: 310 * v,
      freqTo: 78 * v,
      dur: 0.14,
      gain: 0.14 * s,
    });
    // Crisp glass clink / shatter fragments on moderate-to-heavy impacts
    if (severity > 0.18) {
      this.noiseBurst(b, b.now + 0.025, {
        dur: 0.18,
        gain: Math.min(0.16, 0.08 + severity * 0.22),
        from: 4600,
        to: 2100,
        type: 'bandpass',
      });
      this.blip(b, b.now + 0.04, {
        type: 'sine',
        freq: 3150 * this.vary(0.12),
        freqTo: 1850,
        dur: 0.08,
        gain: 0.055 * s,
      });
      this.blip(b, b.now + 0.075, {
        type: 'sine',
        freq: 3820 * this.vary(0.12),
        freqTo: 2400,
        dur: 0.07,
        gain: 0.045 * s,
      });
    }
  }

  // --- Event SFX routed to appropriate channels -----------------------------

  playCrispClick() {
    const b = this.begin('ui');
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'sine', freq: 1200 * v, dur: 0.018, gain: 0.12});
  }

  playConfirmSelect() {
    const b = this.begin('ui');
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'sine', freq: 523.25 * v, dur: 0.1, gain: 0.1});
    this.blip(b, b.now + 0.08, {type: 'sine', freq: 783.99 * v, dur: 0.15, gain: 0.12});
  }

  playCheckpointActivate() {
    const b = this.begin('env');
    if (!b) return;
    const v = this.vary(0.02);
    this.blip(b, b.now, {type: 'triangle', freq: 587.33 * v, dur: 0.1, gain: 0.14});
    this.blip(b, b.now + 0.07, {type: 'sine', freq: 880 * v, dur: 0.16, gain: 0.14});
    this.blip(b, b.now + 0.14, {type: 'sine', freq: 1174.66 * v, dur: 0.22, gain: 0.12});
  }

  playPerfectLanding() {
    const b = this.begin('env');
    if (!b) return;
    const notes = [659.25, 880, 1318.51];
    notes.forEach((f, i) => {
      this.blip(b, b.now + i * 0.05, {type: 'sine', freq: f, dur: 0.16, gain: 0.11});
    });
  }

  playNearMiss() {
    const b = this.begin('vehicleFx');
    if (!b) return;
    this.blip(b, b.now, {type: 'sine', freq: 920, freqTo: 420, dur: 0.18, gain: 0.12});
    this.noiseBurst(b, b.now, {dur: 0.14, gain: 0.11, from: 2600, to: 500, type: 'bandpass'});
  }

  playJumpTakeoff() {
    const b = this.begin('vehicleFx');
    if (!b) return;
    this.blip(b, b.now, {type: 'sine', freq: 190, freqTo: 420, dur: 0.18, gain: 0.11});
    this.noiseBurst(b, b.now, {dur: 0.2, gain: 0.12, from: 500, to: 1800, type: 'bandpass'});
  }

  playHoverMicroTone() {
    const b = this.begin('ui');
    if (!b) return;
    const v = this.vary(0.02);
    this.blip(b, b.now, {type: 'sine', freq: 880 * v, dur: 0.03, gain: 0.06});
  }

  playErrorBuzz() {
    const b = this.begin('ui');
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'sawtooth', freq: 150 * v, dur: 0.2, gain: 0.1});
    this.blip(b, b.now, {type: 'sawtooth', freq: 159 * v, dur: 0.2, gain: 0.1});
  }

  playJumpLandingThud(impactStrength = 1.0) {
    const b = this.begin('vehicleFx');
    if (!b) return;
    const v = this.vary();
    const s = Math.max(0.6, Math.min(1.5, impactStrength));
    this.blip(b, b.now, {type: 'sine', freq: 135 * v, freqTo: 32 * v, dur: 0.18, gain: 0.22 * s});
    this.noiseBurst(b, b.now, {dur: 0.14, gain: 0.14 * s, from: 380, to: 65});
  }

  playMeleePunch() {
    const b = this.begin('vehicleFx');
    if (!b) return;
    const v = this.vary();
    this.blip(b, b.now, {type: 'triangle', freq: 150 * v, freqTo: 30 * v, dur: 0.16, gain: 0.24});
    this.noiseBurst(b, b.now, {dur: 0.11, gain: 0.18, from: 750, to: 90});
  }

  playPowerupChime() {
    const b = this.begin('env');
    if (!b) return;
    const v = this.vary();
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.055, {type: 'sine', freq: freq * v, dur: 0.16, gain: 0.09});
    });
  }

  playVictoryFanfare() {
    const b = this.begin('ui');
    if (!b) return;
    const v = this.vary();
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.1, {type: 'sawtooth', freq: freq * v, dur: 0.4, gain: 0.07});
      this.blip(b, b.now + i * 0.1, {type: 'sine', freq: freq * v, dur: 0.4, gain: 0.06});
    });
    const chordTime = notes.length * 0.1;
    notes.forEach((freq) => {
      this.blip(b, b.now + chordTime, {type: 'triangle', freq: freq * v, dur: 0.8, gain: 0.08});
    });
  }

  playDefeatMotif() {
    const b = this.begin('ui');
    if (!b) return;
    const v = this.vary();
    const notes = [311.13, 261.63, 246.94, 196.0];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.15, {type: 'sawtooth', freq: freq * v, dur: 0.3, gain: 0.09});
      this.blip(b, b.now + i * 0.15, {type: 'sine', freq: freq * 0.5 * v, dur: 0.35, gain: 0.07});
    });
  }

  playLevelUpStinger() {
    const b = this.begin('ui');
    if (!b) return;
    const v = this.vary();
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.blip(b, b.now + i * 0.065, {type: 'sine', freq: freq * v, dur: 0.25, gain: 0.08});
    });
    const tailTime = notes.length * 0.065;
    this.noiseBurst(b, b.now + tailTime, {dur: 0.65, gain: 0.06, from: 3000, to: 6000});
  }
}

/** Shared singleton — import and use anywhere. */
export const gameAudio = new GameAudio();

// ============================================================================
// GENERAL UTILITIES & MATH HELPERS
// ============================================================================

export const clamp = (value: number, min: number, max: number): number => {
  return Math.max(min, Math.min(max, value));
};

export const shuffle = <T,>(items: T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const formatTime = (seconds: number): string => {
  const clamped = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(clamped / 60);
  const remaining = clamped % 60;
  return `${minutes}:${remaining.toString().padStart(2, '0')}`;
};

export const prepareCanvas = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void => {
  const scale = window.devicePixelRatio || 1;
  const displayWidth = Math.floor(width * scale);
  const displayHeight = Math.floor(height * scale);

  if (
    ctx.canvas.width !== displayWidth ||
    ctx.canvas.height !== displayHeight
  ) {
    ctx.canvas.width = displayWidth;
    ctx.canvas.height = displayHeight;
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
};

export const createFixedStepper = (stepMs: number, maxSubSteps = 5) => {
  let lastTime = 0;
  let accumulator = 0;

  return (time: number, onStep: (deltaSeconds: number) => void): void => {
    if (lastTime === 0) {
      lastTime = time;
      return;
    }

    const frameMs = Math.min(time - lastTime, stepMs * maxSubSteps);
    lastTime = time;
    accumulator += frameMs;

    let steps = 0;
    while (accumulator >= stepMs && steps < maxSubSteps) {
      onStep(stepMs / 1000);
      accumulator -= stepMs;
      steps += 1;
    }
  };
};

/**
 * A 2D coordinate representing a position in the game world.
 */
export interface Position {
  x: number;
  y: number;
}

/**
 * An entity within the game.
 */
export interface Entity extends Position {
  id: string;
  type: string;
  width: number;
  height: number;
  vx: number;
  vy: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The current phase of the game.
 */
export type GamePhase =
  | 'START'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER'
  | 'VICTORY'
  | 'LEVEL_COMPLETE';

/**
 * The overall state of the game.
 */
export interface GameState {
  status: GamePhase;
  score: number;
  level: number;
  timer?: number;
  moves?: number;
  lives?: number;
  [key: string]: any; // Allow flexible properties
}

/**
 * The music track to be used in the game.
 */
export interface MusicTrack {
  name: string;
  url: string;
  description: string;
}

declare global {
  interface Window {
    PlaygroundSDK: any;
  }
}

/**
 * Configuration for a sprite sheet.
 */
export interface SpriteConfig {
  url: string;
  frameWidth?: number;
  frameHeight?: number;
  frameCount?: number;
}

/**
 * Preloads all assets defined in the manifest.
 * Returns a dictionary of loaded images (keyed by manifest ID) and a loading state.
 *
 * WARNING: Generated sprites already have transparent backgrounds removed server-side.
 * Do not run client-side `ctx.getImageData()` loops to strip backgrounds. If you ever
 * call `ctx.getImageData()`, wrap it in `try / catch` and fall back to raw `ctx.drawImage()`
 * in case an external asset fell back to `no-cors` loading.
 */
export function useAssets(manifest: Record<string, string>) {
  const [assets, setAssets] = useState<Record<string, HTMLImageElement | null>>(
    {},
  );
  const [isReady, setIsReady] = useState(false);

  // Stringify the manifest to prevent infinite re-renders if an inline object is passed
  const manifestStr = JSON.stringify(manifest);

  useEffect(() => {
    const currentManifest = JSON.parse(manifestStr) as Record<string, string>;
    const urls = Object.entries(currentManifest);
    if (urls.length === 0) {
      setIsReady(true);
      return;
    }

    let loadedCount = 0;
    const loadedAssets: Record<string, HTMLImageElement | null> = {};

    urls.forEach(([id, url]) => {
      const img = new Image();
      let retriedWithoutCors = false;
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedAssets[id] = img; // Keyed by manifest ID for easy lookup
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.onerror = () => {
        if (!retriedWithoutCors) {
          retriedWithoutCors = true;
          img.removeAttribute('crossorigin');
          img.src = url;
          return;
        }
        console.warn(`[AssetPreloader] Failed to load asset: ${id} at ${url}`);
        loadedAssets[id] = null;
        loadedCount++;
        if (loadedCount === urls.length) {
          setAssets(loadedAssets);
          setIsReady(true);
        }
      };
      img.src = url;
    });
  }, [manifestStr]);

  return {assets, isReady};
}

/**
 * Safely draws an entire image asset on the canvas. If the asset failed to load,
 * falls back to rendering a primitive geometric shape to prevent crashing.
 *
 * Note: Draws from top-left (consistent with standard Canvas drawImage).
 *
 * WARNING: This draws the WHOLE source image (5-arg drawImage) and does not support
 * frame extraction. For animated spritesheets, use the `html-sprite-renderer` skill
 * (`SpriteRenderer` class) instead.
 */
export function drawAsset(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  fallbackDraw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    fallbackDraw(ctx);
  }
}

/**
 * Robust background drawing function.
 * If a background image is provided, it draws it covering the full canvas width and height.
 * If camera coordinates are provided, it can optionally do parallax scrolling.
 * If the image fails to load, it falls back to a solid color.
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null | undefined,
  canvasWidth: number,
  canvasHeight: number,
  fallbackColor = '#222222',
  camX = 0,
  camY = 0,
) {
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    // Parallax logic: scroll the background slightly slower than the camera
    const parallaxFactor = 0.5;
    const bgX = (camX * parallaxFactor) % canvasWidth;
    const bgY = (camY * parallaxFactor) % canvasHeight;

    // Draw a 2x2 grid of the background image to ensure the whole screen is covered during scrolling
    ctx.drawImage(bgImg, -bgX, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX + canvasWidth, -bgY, canvasWidth, canvasHeight);
    ctx.drawImage(bgImg, -bgX, -bgY + canvasHeight, canvasWidth, canvasHeight);
    ctx.drawImage(
      bgImg,
      -bgX + canvasWidth,
      -bgY + canvasHeight,
      canvasWidth,
      canvasHeight,
    );
  } else {
    // Fallback to solid color
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }
}

const MOBILE_MAX_WIDTH_PX = 768;
const MOBILE_LANDSCAPE_MAX_WIDTH_PX = 960;
const MOBILE_LANDSCAPE_MAX_HEIGHT_PX = 540;

function computeIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const ua =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );
  const isIpadOs =
    /Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
  const touchPhoneLandscape =
    hasTouch &&
    window.innerWidth <= MOBILE_LANDSCAPE_MAX_WIDTH_PX &&
    window.innerHeight <= MOBILE_LANDSCAPE_MAX_HEIGHT_PX;
  const small = window.innerWidth < MOBILE_MAX_WIDTH_PX;
  return ua || isIpadOs || coarsePointer || touchPhoneLandscape || small;
}

/**
 * Detects mobile/touch devices, including landscape phone viewports in
 * Chrome DevTools touch emulation without activating on full-size touch
 * laptops. Reacts to viewport resize, orientation changes, and DevTools
 * touch-emulation media query changes.
 */
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(computeIsMobile);

  useEffect(() => {
    const update = () => {
      setIsMobile(computeIsMobile());
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    mql?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mql?.removeEventListener?.('change', update);
    };
  }, []);

  return isMobile;
}
