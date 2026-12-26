import { photoUrl, THUMB } from "@/lib/photos";
import { Tag } from "./icons";

/** Photo d'un produit, ou le visuel d'attente des maquettes quand il n'y en a pas. */
export function Photo({
  image,
  alt,
  sizes,
  index = 0,
  icon = 40,
  className = "aspect-square",
  eager,
}: {
  image: string | null;
  alt: string;
  sizes: string;
  index?: number;
  icon?: number;
  className?: string;
  eager?: boolean;
}) {
  return (
    <span
      className={`relative flex w-full items-center justify-center overflow-hidden text-gris ${index % 2 ? "bg-brume" : "bg-photo"} ${className}`}
    >
      {/* Les clés « demo-N » des données fictives n'ont pas de fichier */}
      {image && !/\/demo-\d\.webp$/.test(image) ? (
        // eslint-disable-next-line @next/next/no-img-element -- l'optimiseur garderait une copie après la fermeture
        <img
          src={photoUrl(image, THUMB)}
          srcSet={`${photoUrl(image, THUMB)} ${THUMB}w, ${photoUrl(image)} 1200w`}
          sizes={sizes}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : undefined}
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        icon > 0 && <Tag size={icon} />
      )}
    </span>
  );
}
