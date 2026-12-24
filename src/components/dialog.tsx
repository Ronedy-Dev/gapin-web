"use client";

import { useEffect, useId, useRef } from "react";
import { t } from "@/i18n";

/** Fenêtre native : focus gardé à l'intérieur, touche Échap et clic à côté pour fermer. */
export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="m-auto w-[calc(100%-32px)] max-w-[440px] overscroll-contain rounded-[20px] bg-white p-0 text-bleu"
    >
      <div className="flex flex-col gap-3.5 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id={heading} className="font-titre text-xl font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label={t.close}
            className="size-11 flex-none rounded-full bg-nuage text-xl"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
