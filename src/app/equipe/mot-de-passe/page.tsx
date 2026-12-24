import { connection } from "next/server";
import { ForgotForm } from "@/components/equipe/forgot-form";

export default async function Page() {
  await connection(); // la règle de sécurité change à chaque affichage
  return (
    <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center px-5 py-10">
      <ForgotForm turnstileKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined} />
    </main>
  );
}
