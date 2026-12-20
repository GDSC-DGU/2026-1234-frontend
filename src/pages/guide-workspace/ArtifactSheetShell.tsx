import React, { useCallback, useEffect, useRef, useState } from 'react';

const MOBILE_MEDIA_QUERY = '(max-width: 760px)';
const CLOSE_ANIMATION_MS = 220;
const DISMISS_DISTANCE_PX = 96;
const DISMISS_VELOCITY_PX_PER_MS = 0.45;
const DISMISS_FLICK_MIN_PX = 36;

interface ArtifactSheetShellProps {
  artifactKey: string;
  onClose: () => void;
  children: (requestClose: () => void) => React.ReactNode;
}

function isMobileViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function isInteractiveElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('button, a, input, select, textarea, [role="button"]')
  );
}

function isDragHandleArea(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('.artifact-sheet-handle')) return true;
  if (target.closest('.artifact-header') && !isInteractiveElement(target)) {
    return true;
  }
  return false;
}

export const ArtifactSheetShell: React.FC<ArtifactSheetShellProps> = ({
  artifactKey,
  onClose,
  children,
}) => {
  const [isClosing, setIsClosing] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    startTime: number;
    lastY: number;
  } | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearCloseTimer();
    setIsClosing(false);
    setDragY(0);
    setIsDragging(false);
    dragStateRef.current = null;
  }, [artifactKey, clearCloseTimer]);

  useEffect(() => {
    return () => {
      clearCloseTimer();
    };
  }, [clearCloseTimer]);

  const requestClose = useCallback(() => {
    if (isClosing) return;
    if (!isMobileViewport()) {
      onCloseRef.current();
      return;
    }
    setIsDragging(false);
    setIsClosing(true);
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, CLOSE_ANIMATION_MS);
  }, [clearCloseTimer, isClosing]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isClosing || !isMobileViewport()) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!isDragHandleArea(e.target)) return;

    dragStateRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: performance.now(),
      lastY: e.clientY,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // jsdom or unsupported pointer capture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const deltaY = Math.max(0, e.clientY - state.startY);
    state.lastY = e.clientY;
    setDragY(deltaY);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const deltaY = Math.max(0, state.lastY - state.startY);
    const elapsedMs = Math.max(1, performance.now() - state.startTime);
    const velocity = deltaY / elapsedMs;

    setIsDragging(false);

    if (
      !cancelled &&
      (deltaY >= DISMISS_DISTANCE_PX ||
        (deltaY >= DISMISS_FLICK_MIN_PX &&
          velocity >= DISMISS_VELOCITY_PX_PER_MS))
    ) {
      requestClose();
      return;
    }
    setDragY(0);
  };

  const backdropProgress = isClosing
    ? 0
    : Math.max(0, 1 - dragY / 280);

  const panelClassName = [
    'artifact-sheet-panel',
    isDragging ? 'is-dragging' : '',
    isClosing ? 'is-closing' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const panelStyle =
    !isClosing && dragY > 0
      ? ({ transform: `translateY(${dragY}px)` } as React.CSSProperties)
      : undefined;

  return (
    <div className="artifact-sheet-host">
      <div
        className={
          isClosing
            ? 'artifact-sheet-backdrop is-closing'
            : 'artifact-sheet-backdrop'
        }
        style={{ opacity: backdropProgress }}
        aria-hidden="true"
        onClick={requestClose}
      />
      <div
        className={panelClassName}
        data-artifact={artifactKey}
        style={panelStyle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
      >
        <div className="artifact-sheet-handle" aria-hidden="true">
          <span className="artifact-sheet-handle-bar" />
        </div>
        {children(requestClose)}
      </div>
    </div>
  );
};
