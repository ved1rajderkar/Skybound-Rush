import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';

// Self-contained in immutable index.tsx so LLM edits to input.ts cannot break
// entrypoint imports or drop protection for @react-three/drei PointerLockControls.
const SAFE_POINTER_LOCK_PATCHED = '__playgroundSafePointerLockPatched__';

function ensureSafePointerLockPatch(): void {
  if (typeof Element === 'undefined' || !Element.prototype) return;
  try {
    if (Reflect.get(Element.prototype, SAFE_POINTER_LOCK_PATCHED)) return;
    const nativeRequestPointerLock = Element.prototype.requestPointerLock;
    if (typeof nativeRequestPointerLock !== 'function') return;
    Object.defineProperty(Element.prototype, SAFE_POINTER_LOCK_PATCHED, {
      value: true,
      configurable: true,
    });
    Element.prototype.requestPointerLock = function patchedRequestPointerLock(
      this: Element,
      ...args: Parameters<Element['requestPointerLock']>
    ): ReturnType<Element['requestPointerLock']> {
      try {
        const result = nativeRequestPointerLock.apply(this, args);
        Promise.resolve(result).catch(() => {});
        return result;
      } catch (err) {
        const rejected = Promise.reject(err);
        rejected.catch(() => {});
        return rejected;
      }
    };
  } catch {
    // Ignore frozen Element.prototype realms.
  }
}

ensureSafePointerLockPatch();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}
const root = createRoot(rootElement);

class RootErrorBoundary extends React.Component<
  {children: React.ReactNode},
  {errorMessage: string | null}
> {
  state: {errorMessage: string | null} = {errorMessage: null};

  static getDerivedStateFromError(error: unknown) {
    return {
      errorMessage:
        error instanceof Error ? error.message : 'Unexpected runtime error.',
    };
  }

  componentDidCatch(error: unknown) {
    console.error('[RootErrorBoundary]', error);
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            padding: '24px',
            backgroundColor: '#090d14',
            color: '#f8fafc',
            fontFamily: 'system-ui, sans-serif',
            textAlign: 'center',
          }}>
          <h1 style={{margin: 0, fontSize: '20px', color: '#22d3ee'}}>
            Skybound Rush failed to start
          </h1>
          <p style={{margin: 0, fontSize: '13px', color: '#cbd5e1', maxWidth: '420px'}}>
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: '10px 18px',
              backgroundColor: '#06b6d4',
              color: '#090d14',
              border: 'none',
              fontWeight: 700,
              cursor: 'pointer',
            }}>
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

root.render(
  <div
    style={{
      position: 'relative',
      width: '100vw',
      height: '100vh',
      overflow: 'hidden',
    }}>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </div>,
);
