"use client";

import { useMemo, useState } from "react";
import { t } from "@/i18n";
import type { Space } from "@/lib/space";
import { LoginDone } from "./login-done";
import { LoginFlow, type LoginOptions } from "./login-flow";
import type { LoginState } from "./login-state";

export function LoginPage({
  initial,
  options,
  space,
  switching,
}: {
  initial: LoginState;
  options: LoginOptions;
  space?: Space;
  /** Déjà connecté dans l'autre espace : on explique pourquoi un code est redemandé. */
  switching?: boolean;
}) {
  const [step, setStep] = useState(initial.step);
  const ready = useMemo(
    () => Object.assign(Promise.resolve(options), { status: "fulfilled", value: options }),
    [options],
  );
  return (
    <div className="flex flex-col gap-3.5">
      <h1 className="font-titre text-xl font-semibold">
        {
          { contact: t.login.title, code: t.login.codeTitle, profile: t.login.profileTitle, done: t.login.doneTitle }[
            step
          ]
        }
      </h1>
      <LoginFlow
        options={ready}
        initial={initial}
        intro={switching && space ? t.login.switchIntro[space] : t.login.intro}
        space={space}
        onStep={setStep}
        done={(state) => <LoginDone state={state} />}
      />
    </div>
  );
}
