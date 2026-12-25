import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export type ResizeDirection = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export interface ModalSize {
  readonly width: number;
  readonly height: number;
}

function computeResizedModalSize(params: {
  readonly direction: ResizeDirection;
  readonly dx: number;
  readonly dy: number;
  readonly startWidth: number;
  readonly startHeight: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}): ModalSize {
  const maxWidth = Math.max(320, params.viewportWidth - 32);
  const maxHeight = Math.max(320, params.viewportHeight - 32);
  const minWidth = Math.min(560, maxWidth);
  const minHeight = Math.min(420, maxHeight);

  let nextWidth = params.startWidth;
  let nextHeight = params.startHeight;

  // El diálogo permanece centrado (-translate-x-1/2 -translate-y-1/2),
  // por lo que expandir un borde dx desplaza ambos lados y requiere 2*dx para seguir el cursor 1:1.
  if (params.direction.includes("e")) {
    nextWidth = params.startWidth + params.dx * 2;
  } else if (params.direction.includes("w")) {
    nextWidth = params.startWidth - params.dx * 2;
  }

  if (params.direction.includes("s")) {
    nextHeight = params.startHeight + params.dy * 2;
  } else if (params.direction.includes("n")) {
    nextHeight = params.startHeight - params.dy * 2;
  }

  return {
    width: Math.round(Math.min(maxWidth, Math.max(minWidth, nextWidth))),
    height: Math.round(Math.min(maxHeight, Math.max(minHeight, nextHeight))),
  };
}

export function useResizableDialog() {
  const dialogContentRef = useRef<HTMLDivElement | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const [modalSize, setModalSize] = useState<ModalSize | null>(null);

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
      resizeCleanupRef.current = null;
    };
  }, []);

  const resetModalSize = useCallback(() => {
    setModalSize(null);
  }, []);

  const handleStartResize = useCallback(
    (direction: ResizeDirection, event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();

      const element = dialogContentRef.current;
      if (element === null) {
        return;
      }

      resizeCleanupRef.current?.();

      const rect = element.getBoundingClientRect();
      const startX = event.clientX;
      const startY = event.clientY;
      const startWidth = rect.width;
      const startHeight = rect.height;

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (
          !Number.isFinite(moveEvent.clientX) ||
          !Number.isFinite(moveEvent.clientY)
        ) {
          return;
        }
        setModalSize(
          computeResizedModalSize({
            direction,
            dx: moveEvent.clientX - startX,
            dy: moveEvent.clientY - startY,
            startWidth,
            startHeight,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          }),
        );
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", cleanup);
        window.removeEventListener("pointercancel", cleanup);
        resizeCleanupRef.current = null;
      };

      resizeCleanupRef.current = cleanup;
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", cleanup);
      window.addEventListener("pointercancel", cleanup);
    },
    [],
  );

  return {
    dialogContentRef,
    modalSize,
    resetModalSize,
    handleStartResize,
  };
}
