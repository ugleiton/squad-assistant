import { createContext, FormEvent, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "./api";
import { Icon } from "./icons";

export function useErrorText() {
  const { t } = useTranslation();
  return useCallback((e: unknown) => {
    if (!(e instanceof ApiError)) return t("errors.generic");
    return e.text ?? t(`errors.${e.code}`, { defaultValue: t("errors.generic") });
  }, [t]);
}

// ---------- toasts ----------
type Toast = { text: string; error?: boolean };
const ToastContext = createContext<(toast: Toast) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.error ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext.Provider value={setToast}>
      {children}
      <div aria-live="polite">
        {toast && <div className={`toast ${toast.error ? "toast-error" : ""}`}>{toast.text}</div>}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);

// ---------- dialogs ----------
export function Modal({ title, onClose, children, wide }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className={wide ? "modal wide" : "modal"} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon-btn" aria-label={t("common.close")} onClick={onClose}><Icon name="close" /></button>
      </header>
      {children}
    </dialog>
  );
}

/** Dialog with a form. Stays open and shows the message when `onSubmit` fails. */
export function FormModal({ title, submit, danger, wide, onSubmit, onClose, children }: {
  title: string; submit?: string; danger?: boolean; wide?: boolean;
  onSubmit: () => Promise<unknown>; onClose: () => void; children: ReactNode;
}) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };
  return (
    <Modal title={title} onClose={onClose} wide={wide}>
      <form onSubmit={send}>
        <div className="modal-body">{children}</div>
        <footer>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="button" className="btn" onClick={onClose}>{t("common.cancel")}</button>
          <button className={`btn ${danger ? "danger" : "primary"}`} disabled={busy}>{submit ?? t("common.save")}</button>
        </footer>
      </form>
    </Modal>
  );
}

export function ConfirmDelete({ name, onConfirm, onClose }: {
  name: string; onConfirm: () => Promise<unknown>; onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FormModal title={t("common.delete_title", { name })} submit={t("common.delete")} danger onSubmit={onConfirm} onClose={onClose}>
      <p>{t("common.delete_help")}</p>
    </FormModal>
  );
}

// ---------- form fields ----------
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function Check({ checked, onChange, children, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      {hint && <p className="hint">{hint}</p>}
      {children}
    </fieldset>
  );
}

// ---------- display ----------
const COLORS = ["#8a3a8c", "#1264a3", "#007a5a", "#b3540c", "#c01343", "#5b3fa6", "#0b6e7f"];

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const words = name.trim().split(/\s+/);
  const initials = (words[0]?.[0] ?? "?") + (words.length > 1 ? words[words.length - 1][0] : "");
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  return (
    <span className="avatar" aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.4, background: COLORS[hash % COLORS.length] }}>
      {initials.toUpperCase()}
    </span>
  );
}

export function Badge({ tone = "gray", children }: { tone?: "gray" | "green" | "blue" | "purple" | "yellow"; children: ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function Page({ title, help, action, children }: {
  title: string; help: string; action?: ReactNode; children: ReactNode;
}) {
  return (
    <>
      <header className="page-header">
        <div><h1>{title}</h1><p>{help}</p></div>
        {action}
      </header>
      <div className="page-body">{children}</div>
    </>
  );
}

export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button className="btn primary" onClick={onClick}><Icon name="plus" size={16} />{label}</button>;
}

/** Rows of a list, or the matching loading, error and empty states. */
export function List<T extends { id: number }>({ list, empty, children }: {
  list: { items: T[]; loading: boolean; error: unknown }; empty: string; children: (item: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  if (list.error) return <p className="error" role="alert">{errorText(list.error)}</p>;
  if (list.loading) return <p className="empty">{t("common.loading")}</p>;
  if (!list.items.length) return <p className="empty">{empty}</p>;
  return <ul className="list">{list.items.map((x) => <li key={x.id}>{children(x)}</li>)}</ul>;
}

export function Row({ icon, title, badges, details, actions }: {
  icon: ReactNode; title: string; badges?: ReactNode; details?: ReactNode; actions?: ReactNode;
}) {
  return (
    <>
      {icon}
      <div className="row-main">
        <div className="row-title"><b>{title}</b>{badges}</div>
        {details && <div className="row-details">{details}</div>}
      </div>
      <div className="row-actions">{actions}</div>
    </>
  );
}

export function useDate() {
  const { i18n } = useTranslation();
  return (value: string) =>
    new Date(value).toLocaleString(i18n.resolvedLanguage, { dateStyle: "short", timeStyle: "short" });
}
