import { redirect } from "next/navigation";
import { TeamLoginForm } from "@/components/equipe/login-form";
import { equipe } from "@/i18n/equipe";
import { staffContextSchema, teamClient } from "@/server/staff";

export default async function Page({ searchParams }: PageProps<"/equipe/connexion">) {
  const { data } = await (await teamClient()).rpc("staff_context");
  if (staffContextSchema.safeParse(data).data?.state === "ok") redirect("/equipe");
  const { pret } = await searchParams;
  const ready = pret === "1" ? equipe.invitation.ready : pret === "2" ? equipe.forgot.ready : null;
  return (
    <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center px-5 py-10">
      {ready && <p className="mb-4 text-sapin">{ready}</p>}
      <TeamLoginForm turnstileKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined} />
    </main>
  );
}
