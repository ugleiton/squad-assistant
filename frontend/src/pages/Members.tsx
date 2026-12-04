import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, Member } from "../api";
import { AddButton, Avatar, ConfirmDelete, Field, FormModal, List, Page, Row, useToast } from "../ui";
import { useList } from "../useList";

const FIELDS = ["chat_user_id", "chat_username", "gitlab_username"] as const;
type Form = { id?: number; name: string } & Record<(typeof FIELDS)[number], string>;
const empty: Form = { name: "", chat_user_id: "", chat_username: "", gitlab_username: "" };

export default function Members() {
  const { t } = useTranslation();
  const toast = useToast();
  const members = useList<Member>("/members");
  const [form, setForm] = useState<Form | null>(null);
  const [deleting, setDeleting] = useState<Member | null>(null);

  const edit = (m: Member) => setForm({
    id: m.id, name: m.name, chat_user_id: m.chat_user_id ?? "", chat_username: m.chat_username ?? "", gitlab_username: m.gitlab_username ?? "",
  });
  const save = async (f: Form) => {
    const body = { name: f.name, ...Object.fromEntries(FIELDS.map((k) => [k, f[k].trim() || null])) };
    if (f.id) await api.put(`/members/${f.id}`, body);
    else await api.post("/members", body);
    toast({ text: t("common.saved") });
    members.reload();
  };

  return (
    <Page title={t("nav.members")} help={t("members.help")} action={<AddButton label={t("members.new")} onClick={() => setForm(empty)} />}>
      <List list={members} empty={t("members.empty")}>
        {(m) => (
          <Row icon={<Avatar name={m.name} />} title={m.name}
            details={FIELDS.filter((k) => m[k]).map((k) => <span key={k}>{t(`members.${k}`)}: {m[k]}</span>)}
            actions={<>
              <button className="btn" onClick={() => edit(m)}>{t("common.edit")}</button>
              <button className="btn danger-text" onClick={() => setDeleting(m)}>{t("common.delete")}</button>
            </>} />
        )}
      </List>
      {form && (
        <FormModal title={form.id ? t("members.edit") : t("members.new")} onClose={() => setForm(null)} onSubmit={() => save(form)}>
          <Field label={t("common.name")}>
            <input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          {FIELDS.map((k) => (
            <Field key={k} label={t(`members.${k}`)} hint={t(`members.${k}_hint`)}>
              <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            </Field>
          ))}
        </FormModal>
      )}
      {deleting && (
        <ConfirmDelete name={deleting.name} onClose={() => setDeleting(null)}
          onConfirm={() => api.del(`/members/${deleting.id}`).then(members.reload)} />
      )}
    </Page>
  );
}
