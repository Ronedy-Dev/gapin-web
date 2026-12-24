"use client";

import { useEffect } from "react";
import { markNotificationsRead } from "@/app/actions/client";

/** Les nouveautés restent marquées à cet affichage, et sont lues pour le suivant. */
export function MarkRead() {
  useEffect(() => {
    markNotificationsRead().catch(() => {});
  }, []);
  return null;
}
