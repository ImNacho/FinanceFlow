'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface AccessibleModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Permite ocultar el encabezado integrado si el modal renderiza uno propio. */
  hideHeader?: boolean;
  /** Bloquea el cierre por Escape o clic en el fondo (p. ej. mientras procesa un pago). */
  disableClose?: boolean;
  maxWidthClass?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

/**
 * Modal accesible construido sobre `<dialog>` nativo (`showModal()`):
 * - Top-layer nativo, foco contenido, retorno automático del foco al disparador y cierre por `Esc` / gesto atrás.
 * - Light-dismiss declarativo con `closedby="any"` + fallback con coordenadas de puntero para Safari.
 * - Contención de scroll mediante `dialog:modal` y `dialog::backdrop` en `globals.css` (sin mutar `body.overflow`).
 * - Superficie `.bg-rose-card`, borde `.border-rose-subtle` y botón de cierre táctil de 44×44 px (`h-11 w-11`).
 */
export function AccessibleModal({
  isOpen,
  onClose,
  title,
  subtitle,
  hideHeader = false,
  disableClose = false,
  maxWidthClass = 'max-w-xl',
  panelClassName = '',
  children,
}: AccessibleModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const disableCloseRef = useRef(disableClose);

  onCloseRef.current = onClose;
  disableCloseRef.current = disableClose;

  // Sincronizar apertura/cierre con showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Escuchar `cancel`, `close` y el fallback de light-dismiss para navegadores sin `closedby`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      if (disableCloseRef.current) {
        event.preventDefault();
      }
    };

    const handleClose = () => {
      dialog.returnValue = '';
      onCloseRef.current();
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    // Fallback obligatorio para navegadores sin `closedBy` (p. ej. Safari)
    let cleanupFallback: (() => void) | undefined;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && !disableCloseRef.current && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: disableClose ? 'none' : 'any' } as Record<string, string>)}
      className={`m-auto w-[calc(100%-1.5rem)] ${maxWidthClass} max-h-[86vh] overflow-y-auto rounded-2xl bg-rose-card border border-rose-subtle shadow-2xl p-5 sm:p-7 text-zinc-950 dark:text-zinc-100 focus:outline-none ${panelClassName}`}
    >
      {isOpen && (
        <>
          {hideHeader ? (
            <h1 id={titleId} className="sr-only">
              {title}
            </h1>
          ) : (
            <div className="flex items-start justify-between gap-3 pr-12 mb-4">
              <div>
                <h1 id={titleId} className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-100">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">{subtitle}</p>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (!disableClose) onClose();
            }}
            disabled={disableClose}
            aria-label={`Cerrar ${title}`}
            className="absolute top-3 right-3 h-11 w-11 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white flex items-center justify-center transition-colors disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>

          {children}
        </>
      )}
    </dialog>
  );
}
