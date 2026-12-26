"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { markNotificationsRead } from "@/app/actions/client";

/** Les nouveautés restent marquées à cet affichage, et sont lues pour le suivant. */
export function MarkRead() {
  const router = useRouter();
  useEffect(() => {
    let marked = false;
    markNotificationsRead()
      .then(() => (marked = true))
      .catch(() => {});
    // En quittant la liste : la pastille de l'en-tête se met à jour
    return () => {
      if (marked) router.refresh();
    };
  }, [router]);
  return null;
}
