"use client";

import { useState, useTransition } from "react";
import { addPhoto, removePhoto } from "@/app/actions/seller";
import { errorText, t } from "@/i18n";
import { compress } from "./compress";
import { Photo } from "./photo";
import { Alert, btn } from "./ui";

export function PhotoManager({
  productId,
  title,
  images,
}: {
  productId: string;
  title: string;
  images: { id: string; key: string }[];
}) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const p = t.seller.products;

  const add = (files: File[]) =>
    start(async () => {
      setError(undefined);
      // Une par une : chaque envoi reste petit, et un échec n'annule pas les précédents
      for (const file of files.slice(0, 5 - images.length)) {
        const form = new FormData();
        try {
          form.set("photo", await compress(file, 1200), "photo.jpg");
        } catch {
          return setError(errorText("unsupported_image"));
        }
        const result = await addPhoto(productId, form).catch(() => ({ error: t.errors.other }));
        if ("error" in result) return setError(result.error);
      }
    });

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-titre text-lg font-semibold">{p.photos(images.length)}</h2>
      <p className="text-sm text-ardoise">{p.photoHint}</p>
      {images.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
          {images.map((image, i) => (
            <li key={image.id} className="flex flex-col gap-1.5">
              <Photo image={image.key} alt={title} sizes="160px" index={i} className="aspect-square rounded-xl" />
              <button
                type="button"
                disabled={pending}
                aria-label={p.removePhoto(i + 1)}
                onClick={() =>
                  start(async () => {
                    const result = await removePhoto(image.id).catch(() => ({ error: t.errors.other }));
                    setError("error" in result ? result.error : undefined);
                  })
                }
                className={btn.danger}
              >
                {p.remove}
              </button>
            </li>
          ))}
        </ul>
      )}
      {images.length < 5 && (
        <label className={`${btn.outline} cursor-pointer self-start has-focus-visible:outline-3`}>
          {pending ? p.uploading : p.addPhotos}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={pending}
            className="sr-only"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length) add(files);
            }}
          />
        </label>
      )}
      <Alert error={error} />
    </section>
  );
}
