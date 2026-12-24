import Image from "next/image";
import { Tag } from "./icons";

const BASE = process.env.NEXT_PUBLIC_IMAGES_URL;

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
      {image && BASE && !/\/demo-\d\.webp$/.test(image) ? (
        <Image src={`${BASE}/${image}`} alt={alt} fill sizes={sizes} preload={eager} className="object-cover" />
      ) : (
        icon > 0 && <Tag size={icon} />
      )}
    </span>
  );
}
