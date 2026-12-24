import { DeviceForms } from "@/components/equipe/device-forms";
import { h1, Notice } from "@/components/ui";
import { day, equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

const t = equipe.devices;

export default async function Page() {
  const { supabase } = await requireStaff();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error("devices_unavailable");
  const devices = data.totp.map((f) => ({ id: f.id, name: f.friendly_name || t.unnamed, added: day(f.created_at) }));
  return (
    <div className="flex flex-col gap-4">
      <h1 className={h1}>{t.title}</h1>
      <p className="max-w-[520px] leading-normal text-ardoise">{t.intro}</p>
      {devices.length < 2 && <Notice>{t.single}</Notice>}
      <DeviceForms devices={devices} />
    </div>
  );
}
