import { notFound } from "next/navigation";
import { z } from "zod";
import { SettingForm } from "@/components/equipe/admin-forms";
import { h1 } from "@/components/ui";
import { equipe } from "@/i18n/equipe";
import { requireStaff } from "@/server/staff";

const t = equipe.settings;
const settings = z.object({
  code_channels: z.array(z.string()),
  test_accounts: z.array(z.string()).catch([]),
  identity_purge_days: z.number(),
  terms_version: z.string(),
  seller_rules_version: z.string().catch("brouillon"),
  identity_consent_version: z.string().catch("brouillon"),
});

export default async function Page() {
  const { supabase, staff } = await requireStaff();
  if (!staff.is_super) notFound();
  const { data, error } = await supabase.rpc("get_settings");
  if (error) throw new Error("settings_unavailable");
  const value = settings.parse(data);
  return (
    <div className="flex max-w-[620px] flex-col gap-4">
      <h1 className={h1}>{t.title}</h1>
      <p className="text-ardoise">{t.intro}</p>
      <SettingForm name="code_channels" value={value.code_channels} />
      <SettingForm name="test_accounts" value={value.test_accounts} />
      <SettingForm name="identity_purge_days" value={value.identity_purge_days} />
      <SettingForm name="terms_version" value={value.terms_version} />
      <SettingForm name="seller_rules_version" value={value.seller_rules_version} />
      <SettingForm name="identity_consent_version" value={value.identity_consent_version} />
    </div>
  );
}
