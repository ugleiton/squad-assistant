import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, ChatConnection, GitLabConnection } from "../api";
import { AddButton, Avatar, Badge, ConfirmDelete, Field, FormModal, List, Page, Row, useErrorText, useToast } from "../ui";
import { useList } from "../useList";

type Form = {
  kind: "chat" | "gitlab"; id?: number; name: string; provider: ChatConnection["provider"];
  base_url: string; bot_user_id: string | null; token: string;
};
const PATH = { chat: "/chat-connections", gitlab: "/gitlab-connections" };
const PROVIDERS = { slack: "Slack", mattermost: "Mattermost" };

export default function Connections() {
  const { t } = useTranslation();
  const toast = useToast();
  const errorText = useErrorText();
  const chats = useList<ChatConnection>(PATH.chat);
  const gitlabs = useList<GitLabConnection>(PATH.gitlab);
  const [form, setForm] = useState<Form | null>(null);
  const [deleting, setDeleting] = useState<{ kind: Form["kind"]; id: number; name: string } | null>(null);
  const reload = (kind: Form["kind"]) => (kind === "chat" ? chats : gitlabs).reload();

  const open = (kind: Form["kind"], c?: Partial<ChatConnection>) => setForm({
    kind, id: c?.id, name: c?.name ?? "", provider: c?.provider ?? "slack",
    base_url: c?.base_url ?? (kind === "gitlab" ? "https://gitlab.com" : ""), bot_user_id: c?.bot_user_id ?? null, token: "",
  });
  const test = async (kind: Form["kind"], id: number) => {
    try {
      const r = await api.post<{ bot_user_id?: string; username?: string }>(`${PATH[kind]}/${id}/test`);
      toast({ text: t(`connections.test_ok_${kind}`, { user: r.bot_user_id ?? r.username }) });
      reload(kind);
    } catch (e) { toast({ text: errorText(e), error: true }); }
  };
  // A new token may belong to another bot, so its user id is discovered again by the server.
  const save = async (f: Form) => {
    const body = f.kind === "gitlab"
      ? { name: f.name, base_url: f.base_url, access_token: f.token || null }
      : { name: f.name, provider: f.provider, base_url: (f.provider === "mattermost" && f.base_url) || null, bot_user_id: f.token ? null : f.bot_user_id, bot_token: f.token || null };
    if (f.id) await api.put(`${PATH[f.kind]}/${f.id}`, body);
    else await api.post(PATH[f.kind], body);
    toast({ text: t("common.saved") });
    reload(f.kind);
  };
  const row = (kind: Form["kind"], type: string, c: ChatConnection | GitLabConnection) => (
    <Row icon={<Avatar name={type} />} title={c.name}
      badges={c.has_token ? <Badge tone="green">{t("connections.token_saved")}</Badge> : <Badge tone="yellow">{t("connections.no_token")}</Badge>}
      details={<><span>{type}</span>{c.base_url && <span>{c.base_url}</span>}</>}
      actions={<>
        <button className="btn" onClick={() => test(kind, c.id)}>{t("connections.test")}</button>
        <button className="btn" onClick={() => open(kind, c)}>{t("common.edit")}</button>
        <button className="btn danger-text" onClick={() => setDeleting({ kind, id: c.id, name: c.name })}>{t("common.delete")}</button>
      </>} />
  );

  return (
    <Page title={t("nav.connections")} help={t("connections.help")}>
      <div className="section-title"><h2>{t("connections.chat")}</h2><AddButton label={t("connections.new_chat")} onClick={() => open("chat")} /></div>
      <List list={chats} empty={t("connections.empty_chat")}>{(c) => row("chat", PROVIDERS[c.provider], c)}</List>
      <div className="section-title"><h2>GitLab</h2><AddButton label={t("connections.new_gitlab")} onClick={() => open("gitlab")} /></div>
      <List list={gitlabs} empty={t("connections.empty_gitlab")}>{(c) => row("gitlab", "GitLab", c)}</List>

      {form && (
        <FormModal title={form.id ? t("connections.edit") : t(`connections.new_${form.kind}`)} onClose={() => setForm(null)} onSubmit={() => save(form)}>
          <Field label={t("common.name")}>
            <input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          {form.kind === "chat" && (
            <Field label={t("connections.provider")}>
              <select value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value as Form["provider"] })}>
                {Object.entries(PROVIDERS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </Field>
          )}
          {(form.kind === "gitlab" || form.provider === "mattermost") && (
            <Field label={t("connections.server_url")}>
              <input required type="url" value={form.base_url} onChange={(e) => setForm({ ...form, base_url: e.target.value })} />
            </Field>
          )}
          <Field label={t(form.kind === "chat" ? "connections.bot_token" : "connections.access_token")} hint={form.id ? t("connections.keep_token") : undefined}>
            <input type="password" autoComplete="new-password" required={!form.id} value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} />
          </Field>
        </FormModal>
      )}
      {deleting && (
        <ConfirmDelete name={deleting.name} onClose={() => setDeleting(null)}
          onConfirm={() => api.del(`${PATH[deleting.kind]}/${deleting.id}`).then(() => reload(deleting.kind))} />
      )}
    </Page>
  );
}
