import { FormEvent, ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError, User } from "./api";
import { LANGUAGES } from "./i18n";
import { Field, FormModal, useErrorText, useToast } from "./ui";

export const MIN_PASSWORD = 10;

export function LanguageSelect() {
  const { t, i18n } = useTranslation();
  return (
    <select aria-label={t("common.language")} value={i18n.resolvedLanguage} onChange={(e) => i18n.changeLanguage(e.target.value)}>
      {Object.entries(LANGUAGES).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
    </select>
  );
}

function AuthScreen({ title, help, submit, onSubmit, children, footer }: {
  title: string; help: string; submit: string; onSubmit: () => Promise<void>; children: ReactNode; footer?: ReactNode;
}) {
  const errorText = useErrorText();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try { await onSubmit(); } catch (err) { setError(errorText(err)); setBusy(false); }
  };
  return (
    <main className="auth">
      <div className="brand"><span className="brand-mark">SA</span>Squad Assistant</div>
      <h1>{title}</h1>
      <p className="auth-help">{help}</p>
      <form onSubmit={send}>
        {children}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn aubergine" disabled={busy}>{submit}</button>
      </form>
      {footer}
      <LanguageSelect />
    </main>
  );
}

export function Login({ onUser }: { onUser: (u: User) => void }) {
  const { t } = useTranslation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  return (
    <AuthScreen title={t("auth.title")} help={t("auth.help")} submit={t("auth.sign_in")}
      onSubmit={async () => onUser(await api.post<User>("/auth/login", { username, password }))}>
      <Field label={t("users.username")}>
        <input required autoFocus autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
      </Field>
      <Field label={t("auth.password")}>
        <input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
    </AuthScreen>
  );
}

function usePasswordForm() {
  const { t } = useTranslation();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const fields = (
    <>
      <Field label={t("auth.current_password")}>
        <input required autoFocus type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label={t("auth.new_password")} hint={t("auth.password_hint", { count: MIN_PASSWORD })}>
        <input required type="password" minLength={MIN_PASSWORD} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label={t("auth.confirm_password")}>
        <input required type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
    </>
  );
  const save = async () => {
    if (next !== confirm) throw new ApiError(0, "password_mismatch");
    return api.post<User>("/auth/password", { current_password: current, new_password: next });
  };
  return { fields, save };
}

export function ForcedPasswordChange({ onUser, onLogout }: { onUser: (u: User) => void; onLogout: () => void }) {
  const { t } = useTranslation();
  const { fields, save } = usePasswordForm();
  return (
    <AuthScreen title={t("auth.choose_title")} help={t("auth.choose_help")} submit={t("auth.change_password")}
      onSubmit={async () => onUser(await save())}
      footer={<button className="link" onClick={onLogout}>{t("auth.sign_out")}</button>}>
      {fields}
    </AuthScreen>
  );
}

export function PasswordModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { fields, save } = usePasswordForm();
  return (
    <FormModal title={t("auth.change_password")} onClose={onClose}
      onSubmit={async () => { await save(); toast({ text: t("auth.password_changed") }); }}>
      {fields}
    </FormModal>
  );
}
