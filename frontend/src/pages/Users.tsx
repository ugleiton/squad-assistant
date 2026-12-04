import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, Role, User } from "../api";
import type { PageProps } from "../App";
import { MIN_PASSWORD } from "../auth";
import { AddButton, Avatar, Badge, Check, ConfirmDelete, Field, FormModal, List, Page, Row, useDate, useToast } from "../ui";
import { useList } from "../useList";

type Form = { id?: number; name: string; username: string; role: Role; active: boolean; password: string };
const empty: Form = { name: "", username: "", role: "editor", active: true, password: "" };

function PasswordField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  return (
    <Field label={t("users.temporary_password")} hint={`${t("auth.password_hint", { count: MIN_PASSWORD })} ${t("users.temporary_hint")}`}>
      <input required minLength={MIN_PASSWORD} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export default function Users({ user: me, onUser }: PageProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const date = useDate();
  const users = useList<User>("/users");
  const [form, setForm] = useState<Form | null>(null);
  const [resetting, setResetting] = useState<{ user: User; password: string } | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);

  const save = async (f: Form) => {
    const { id, password, ...data } = f;
    if (id) {
      const saved = await api.put<User>(`/users/${id}`, data);
      if (id === me.id) onUser(saved);
    } else await api.post("/users", { ...data, password });
    toast({ text: t("common.saved") });
    users.reload();
  };
  const isMe = form?.id === me.id;

  return (
    <Page title={t("nav.users")} help={t("users.help")} action={<AddButton label={t("users.new")} onClick={() => setForm(empty)} />}>
      <List list={users} empty="">
        {(u) => (
          <Row icon={<Avatar name={u.name} />} title={u.name}
            badges={<>
              {u.id === me.id && <span className="muted">{t("users.you")}</span>}
              <Badge tone={u.role === "admin" ? "purple" : "gray"}>{t(`users.role_${u.role}`)}</Badge>
              {!u.active && <Badge>{t("common.disabled")}</Badge>}
              {u.active && u.must_change_password && <Badge tone="yellow">{t("users.pending")}</Badge>}
            </>}
            details={<>
              <span>@{u.username}</span>
              <span>{u.last_login_at ? t("users.last_login", { date: date(u.last_login_at) }) : t("users.never")}</span>
            </>}
            actions={<>
              <button className="btn" onClick={() => setForm({ ...u, password: "" })}>{t("common.edit")}</button>
              {u.id !== me.id && <>
                <button className="btn" onClick={() => setResetting({ user: u, password: "" })}>{t("users.reset")}</button>
                <button className="btn danger-text" onClick={() => setDeleting(u)}>{t("common.delete")}</button>
              </>}
            </>} />
        )}
      </List>

      {form && (
        <FormModal title={form.id ? t("users.edit") : t("users.new")} onClose={() => setForm(null)} onSubmit={() => save(form)}>
          <Field label={t("common.name")}>
            <input required autoFocus maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t("users.username")} hint={t("users.username_hint")}>
            <input required autoComplete="off" autoCapitalize="none" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </Field>
          <Field label={t("users.role")} hint={isMe ? t("users.own_access") : t(`users.role_${form.role}_help`)}>
            <select disabled={isMe} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="editor">{t("users.role_editor")}</option>
              <option value="admin">{t("users.role_admin")}</option>
            </select>
          </Field>
          {form.id
            ? <Check checked={form.active} disabled={isMe} onChange={(active) => setForm({ ...form, active })}>{t("users.active")}</Check>
            : <PasswordField value={form.password} onChange={(password) => setForm({ ...form, password })} />}
        </FormModal>
      )}
      {resetting && (
        <FormModal title={t("users.reset_title", { name: resetting.user.name })} submit={t("users.reset")} onClose={() => setResetting(null)}
          onSubmit={async () => {
            await api.post(`/users/${resetting.user.id}/reset-password`, { password: resetting.password });
            toast({ text: t("users.reset_done") });
            users.reload();
          }}>
          <PasswordField value={resetting.password} onChange={(password) => setResetting({ ...resetting, password })} />
        </FormModal>
      )}
      {deleting && (
        <ConfirmDelete name={deleting.name} onClose={() => setDeleting(null)}
          onConfirm={() => api.del(`/users/${deleting.id}`).then(users.reload)} />
      )}
    </Page>
  );
}
