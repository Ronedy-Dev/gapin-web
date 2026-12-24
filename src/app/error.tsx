"use client";

import { btn, Screen } from "@/components/ui";
import { t } from "@/i18n";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="flex flex-1 flex-col justify-center px-5">
      <Screen title={t.failure.title}>
        <p className="leading-normal text-ardoise">{t.failure.text}</p>
        <button type="button" onClick={() => retry()} className={btn.navy}>
          {t.failure.retry}
        </button>
      </Screen>
    </div>
  );
}
