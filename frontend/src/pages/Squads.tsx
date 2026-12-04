import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, Member, Squad } from "../api";
import { AddButton, Check, ConfirmDelete, Field, FormModal, Group, List, Page, Row, useToast } from "../ui";
import { useList } from "../useList";

type Form = { id?: number; name: string; member_ids: number[] };

export default function Squads() {
  const { t } = useTranslation();
  const toast = useToast();
  const members = useList<Member>("/members");
  const squads = useList<Squad>("/squads");
  const [form, setForm] = useState<Form | null>(null);
  const [deleting, setDeleting] = useState<Squad | null>(null);

  const namesOf = (ids: number[]) => members.items.filter((m) => ids.includes(m.id)).map((m) => m.name).join(", ");
  const save = async (f: Form) => {
    if (f.id) await api.put(`/squads/${f.id}`, f);
    else await api.post("/squads", f);
    toast({ text: t("common.saved") });
    squads.reload();
  };

  return (
    <Page title={t("nav.squads")} help={t("squads.help")} action={<AddButton label={t("squads.new")} onClick={() => setForm({ name: "", member_ids: [] })} />}>
      <List list={squads} empty={t("squads.empty")}>
        {(s) => (
          <Row icon={<span className="hash" aria-hidden="true">#</span>} title={s.name}
            details={<>
              <span>{t("squads.count", { count: s.member_ids.length })}</span>
              <span>{namesOf(s.member_ids)}</span>
            </>}
            actions={<>
              <button className="btn" onClick={() => setForm(s)}>{t("common.edit")}</button>
              <button className="btn danger-text" onClick={() => setDeleting(s)}>{t("common.delete")}</button>
            </>} />
        )}
      </List>
      {form && (
        <FormModal title={form.id ? t("squads.edit") : t("squads.new")} onClose={() => setForm(null)} onSubmit={() => save(form)}>
          <Field label={t("common.name")}>
            <input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Group title={t("nav.members")}>
            {!members.items.length && <p className="hint">{t("members.empty")}</p>}
            <div className="checks">
              {members.items.map((m) => (
                <Check key={m.id} checked={form.member_ids.includes(m.id)}
                  onChange={(on) => setForm({ ...form, member_ids: on ? [...form.member_ids, m.id] : form.member_ids.filter((x) => x !== m.id) })}>
                  {m.name}
                </Check>
              ))}
            </div>
          </Group>
        </FormModal>
      )}
      {deleting && (
        <ConfirmDelete name={deleting.name} onClose={() => setDeleting(null)}
          onConfirm={() => api.del(`/squads/${deleting.id}`).then(squads.reload)} />
      )}
    </Page>
  );
}
