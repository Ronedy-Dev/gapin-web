"use client";

import { useOptimistic, useState, useTransition } from "react";
import { contactSeller, toggle } from "@/app/actions/client";
import { t } from "@/i18n";
import { price } from "@/lib/format";
import { Dialog } from "./dialog";
import { Bubble, Heart, ShareIcon } from "./icons";
import { useApp, useSession } from "./providers";
import { Alert, btn, input, label } from "./ui";

const round = "flex size-14 flex-none items-center justify-center rounded-full border border-brume bg-white";
type P = {
  id: string;
  title: string;
  price: number | null;
  currency: string;
  sizes: string[];
  sizeLabel: string;
  sellerId: string;
  sellerSlug: string;
  url: string;
};

export function ProductActions({ p }: { p: P }) {
  const session = useSession();
  const { openLogin, closeLogin, toast } = useApp();
  const [size, setSize] = useState<string | null>(null);
  const [window_, setWindow] = useState<"contact" | "share" | null>(null);
  const logged = !!session?.has_profile && session.space === "client";
  const own = session?.shop?.slug === p.sellerSlug;

  const ready = (
    <ContactReady
      p={p}
      size={size}
      onDone={() => {
        closeLogin();
        setWindow(null);
        toast(t.contact.saved);
      }}
    />
  );
  return (
    <>
      {p.sizes.length > 0 && (
        <fieldset>
          <legend className={`${label} mb-2`}>{p.sizeLabel}</legend>
          <div className="flex flex-wrap gap-2">
            {p.sizes.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === size}
                onClick={() => setSize(s === size ? null : s)}
                className="h-11 min-w-12 rounded-xl border-2 border-trait bg-white px-2.5 text-[15px] font-semibold transition-colors aria-pressed:border-bleu aria-pressed:bg-bleu aria-pressed:text-white"
              >
                {s}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (own) return toast(t.errors.own_shop);
            if (logged) setWindow("contact");
            else if (session?.has_profile) toast(t.errors.wrong_space);
            else openLogin({ kind: "contact", ready });
          }}
          className={`${btn.contact} flex-[1_1_240px]`}
        >
          <Bubble />
          {t.product.contact}
        </button>
        <FavoriteButton
          id={p.id}
          on={!!session?.favorites.includes(p.id)}
          logged={logged}
          own={own}
          wrongSpace={!!session?.has_profile && !logged}
        />
        <button type="button" onClick={() => setWindow("share")} aria-label={t.product.share} className={round}>
          <ShareIcon />
        </button>
      </div>
      <Dialog open={window_ === "contact"} title={t.login.readyTitle} onClose={() => setWindow(null)}>
        {ready}
      </Dialog>
      <Dialog open={window_ === "share"} title={t.share.title} onClose={() => setWindow(null)}>
        <Share url={p.url} title={p.title} />
      </Dialog>
    </>
  );
}

function FavoriteButton({
  id,
  on,
  logged,
  own,
  wrongSpace,
}: {
  id: string;
  on: boolean;
  logged: boolean;
  own: boolean;
  wrongSpace: boolean;
}) {
  const { openLogin, toast } = useApp();
  const [shown, show] = useOptimistic(on);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={shown}
      aria-label={t.product.favorite}
      onClick={() => {
        if (own) return toast(t.errors.own_shop);
        if (wrongSpace) return toast(t.errors.wrong_space);
        if (!logged) return openLogin();
        start(async () => {
          show(!shown);
          const result = await toggle("favorite", id, !shown);
          if ("error" in result) toast(result.error);
        });
      }}
      className={`${round} transition-colors aria-pressed:text-action`}
    >
      <Heart fill={shown ? "currentColor" : "none"} />
    </button>
  );
}

function ContactReady({ p, size, onDone }: { p: P; size: string | null; onDone: () => void }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const chosen = size && `${p.sizeLabel.toLowerCase()} ${size}`;
  function open() {
    // Onglet ouvert pendant le clic, sinon le navigateur le bloque ; rempli dès que le serveur répond
    // Application installée sur iPhone : un onglet vide y reste bloqué, on ouvre WhatsApp directement
    const tab = "standalone" in navigator && navigator.standalone ? null : window.open("", "_blank");
    start(async () => {
      const result = await contactSeller(p.sellerId, p.id, size).catch(() => ({ error: t.errors.other }));
      if ("error" in result) {
        tab?.close();
        return setError(result.error);
      }
      if (tab) {
        tab.opener = null;
        tab.location.href = result.url;
      } else window.location.href = result.url;
      onDone();
    });
  }
  return (
    <>
      <p className="text-sm text-ardoise">{t.contact.intro}</p>
      <p className="rounded-[14px] rounded-bl bg-bulle p-3.5 text-[15px] leading-normal break-words">
        {t.contact.message(p.title, p.price == null ? null : price(p.price, p.currency), chosen)}
      </p>
      <Alert error={error} />
      <button type="button" onClick={open} disabled={pending} className={btn.contact}>
        {pending ? t.contact.opening : t.contact.open}
      </button>
      <p className="text-xs text-ardoise">{t.contact.notice}</p>
      <p className="text-xs text-ardoise">{t.contact.later}</p>
    </>
  );
}

function Share({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const link = encodeURIComponent(url);
  return (
    <>
      <label htmlFor="share-link" className={label}>
        {t.share.link}
      </label>
      <input id="share-link" readOnly value={url} onFocus={(e) => e.target.select()} className={input} />
      <div className="grid grid-cols-3 gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(title)}%20${link}`}
          target="_blank"
          rel="noopener"
          className={`${btn.green} h-12 px-2`}
        >
          WhatsApp
        </a>
        <a
          href={`https://www.facebook.com/sharer/sharer.php?u=${link}`}
          target="_blank"
          rel="noopener"
          className={`${btn.outline} h-12 px-2`}
        >
          Facebook
        </a>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard.writeText(url).then(
              () => setCopied(true),
              () => {},
            )
          }
          className={`${btn.outline} h-12 px-1 leading-tight`}
        >
          <span aria-live="polite">{copied ? t.share.copied : t.share.copy}</span>
        </button>
      </div>
    </>
  );
}
