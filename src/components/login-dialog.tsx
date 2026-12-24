"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { Dialog } from "./dialog";
import { LoginDone } from "./login-done";
import { LoginFlow, type LoginOptions } from "./login-flow";
import type { LoginState } from "./login-state";
import { useSession, type Purpose } from "./providers";

export default function LoginDialog({
  purpose,
  options,
  onClose,
}: {
  purpose: Purpose | null;
  options: Promise<LoginOptions>;
  onClose: () => void;
}) {
  const [last, setLast] = useState<Purpose>(purpose ?? { kind: "login" });
  const [step, setStep] = useState<LoginState["step"]>("contact");
  const session = useSession();
  const [round, setRound] = useState(0);
  // Garde le contenu pendant le fondu de fermeture
  if (purpose && purpose !== last) {
    setLast(purpose);
    if (step === "done") {
      setStep("contact");
      setRound(round + 1);
    }
  }
  const contact = last.kind === "contact";
  const title = {
    contact: contact ? t.login.contactTitle : t.login.title,
    code: t.login.codeTitle,
    profile: t.login.profileTitle,
    done: contact ? t.login.readyTitle : t.login.doneTitle,
  }[step];
  return (
    <Dialog open={purpose !== null} title={title} onClose={onClose}>
      <LoginFlow
        key={round}
        options={options}
        initial={{ step: session && !session.has_profile ? "profile" : "contact" }}
        intro={contact ? t.login.contactIntro : t.login.intro}
        onStep={setStep}
        space={last.kind === "login" ? last.space : "client"}
        done={(state) => (contact ? last.ready : <LoginDone state={state} onLeave={onClose} />)}
      />
    </Dialog>
  );
}
