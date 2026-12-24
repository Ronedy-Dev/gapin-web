import type { Metadata } from "next";
import { NotificationList } from "@/components/notification-list";
import { SellerPage } from "@/components/seller-pages";
import { t } from "@/i18n";
import { SELLER_KINDS } from "@/lib/space";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications – Gapin", robots: { index: false } };

async function List() {
  const { data, error } = await (
    await createClient()
  )
    .from("notifications")
    .select("id, kind, title, body, link, read_at, created_at")
    .in("kind", [...SELLER_KINDS, "message"])
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("notifications_unavailable");
  return <NotificationList list={data} />;
}

export default function Page() {
  return <SellerPage title={t.seller.tabs.notifications} tab="notifications" render={() => <List />} />;
}
