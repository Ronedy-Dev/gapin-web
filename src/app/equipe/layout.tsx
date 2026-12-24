import type { Metadata } from "next";
import { connection } from "next/server";
import { equipe } from "@/i18n/equipe";

export const metadata: Metadata = { title: equipe.title, robots: { index: false, follow: false } };
/** Rien n'est préparé à l'avance : chaque page porte un jeton de sécurité neuf. */
export const instant = false;

export default async function TeamLayout({ children }: LayoutProps<"/equipe">) {
  await connection();
  return children;
}
