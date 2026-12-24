"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { Photo } from "./photo";

export function Gallery({ images, title }: { images: string[]; title: string }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-2.5">
      <div className="relative">
        <Photo
          key={shown}
          image={images[shown] ?? null}
          alt={title}
          sizes="(max-width: 800px) 100vw, 560px"
          index={shown}
          icon={64}
          eager
          className="apparait aspect-square rounded-[20px]"
        />
        {images.length > 1 && (
          <span className="absolute inset-x-0 bottom-4 text-center text-[13px] text-ardoise">
            <span className="rounded-lg bg-white/85 px-2 py-1">{t.product.photo(shown + 1, images.length)}</span>
          </span>
        )}
      </div>
      {images.length > 1 && (
        <div className="grid grid-cols-4 gap-2.5">
          {images.map((image, i) => (
            <button
              key={image}
              type="button"
              onClick={() => setShown(i)}
              aria-label={t.product.seePhoto(i + 1)}
              aria-current={i === shown}
              className="overflow-hidden rounded-xl border border-brume aria-current:border-3 aria-current:border-bleu"
            >
              <Photo image={image} alt="" sizes="140px" index={i} icon={0} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
