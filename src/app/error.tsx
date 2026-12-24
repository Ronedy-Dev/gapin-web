"use client";

import { btn, Screen } from "@/components/ui";
import { t } from "@/i18n";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <Screen title={t.failure.title}>
      <p className="leading-normal text-ardoise">{t.failure.text}</p>
      <button type="button" onClick={() => retry()} className={btn.navy}>
        {t.failure.retry}
      </button>
    </Screen>
  );
}
