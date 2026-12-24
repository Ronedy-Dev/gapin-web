import { redirect } from "next/navigation";
import { TeamLoginForm } from "@/components/equipe/login-form";
import { staffContextSchema, teamClient } from "@/server/staff";

export default async function Page() {
  const { data } = await (await teamClient()).rpc("staff_context");
  if (staffContextSchema.safeParse(data).data?.state === "ok") redirect("/equipe");
  return (
    <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center px-5 py-10">
      <TeamLoginForm turnstileKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined} />
    </main>
  );
}
