import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, ChatConnection, GitLabConnection, Meta, ReviewAssistant, ReviewThread, Squad } from "../api";
import { AddButton, Badge, Check, Field, FormModal, Group, List, Modal, Page, Row, useDate, useErrorText, useToast } from "../ui";
import { useList } from "../useList";
import { useMeta } from "../useMeta";

// The projects stay as typed text while editing; they are split when saving.
type Form = Omit<ReviewAssistant, "id" | "webhook_url" | "gitlab_projects"> & { id?: number; projects: string };
type Creds = { webhook_url: string; webhook_token: string };

const EMOJI: Record<string, string> = {
  hourglass_flowing_sand: "⏳", mag: "🔍", white_check_mark: "✅", rocket: "🚀", heavy_check_mark: "✔️",
  eyes: "👀", tada: "🎉", x: "❌", thumbsup: "👍", "+1": "👍",
};
const TONE = { awaiting_review: "yellow", in_review: "blue", resolved: "green", merged: "purple" } as const;

const empty = (meta: Meta): Form => ({
  name: "", enabled: true, language: meta.default_language, chat_connection_id: 0, channel_id: "",
  gitlab_connection_id: 0, projects: "", squad_ids: [], scan_interval_minutes: 5, scan_lookback_hours: 72,
  emojis: { ...meta.review_emojis }, features: { ...meta.review_features },
});

function Threads({ assistant, onClose }: { assistant: ReviewAssistant; onClose: () => void }) {
  const { t } = useTranslation();
  const date = useDate();
  const threads = useList<ReviewThread>(`/review-assistants/${assistant.id}/threads`);
  return (
    <Modal wide title={t("review.threads_title", { name: assistant.name })} onClose={onClose}>
      <div className="modal-body">
        <List list={threads} empty={t("review.threads_empty")}>
          {(x) => (
            <Row icon={<span className="emoji" aria-hidden="true">{EMOJI[assistant.emojis[x.state]] ?? "💬"}</span>}
              title={`${x.gitlab_project} !${x.mr_iid}`}
              badges={<Badge tone={TONE[x.state as keyof typeof TONE]}>{t(`review.state.${x.state}`)}</Badge>}
              details={<>
                <span>{t("review.updated", { date: date(x.updated_at) })}</span>
                {x.last_pipeline_status && <span>Pipeline: {x.last_pipeline_status}</span>}
              </>}
              actions={<a className="btn" href={x.mr_url} target="_blank" rel="noreferrer">{t("review.open_mr")}</a>} />
          )}
        </List>
      </div>
    </Modal>
  );
}

export default function ReviewAssistants() {
  const { t } = useTranslation();
  const toast = useToast();
  const errorText = useErrorText();
  const meta = useMeta();
  const list = useList<ReviewAssistant>("/review-assistants");
  const chats = useList<ChatConnection>("/chat-connections");
  const gitlabs = useList<GitLabConnection>("/gitlab-connections");
  const squads = useList<Squad>("/squads");
  const [form, setForm] = useState<Form | null>(null);
  const [creds, setCreds] = useState<Creds | null>(null);
  const [threads, setThreads] = useState<ReviewAssistant | null>(null);
  const [regenerating, setRegenerating] = useState<ReviewAssistant | null>(null);
  const [scanning, setScanning] = useState<number | null>(null);

  const edit = ({ gitlab_projects, webhook_url: _, ...a }: ReviewAssistant) => setForm({ ...a, projects: gitlab_projects.join(", ") });
  const save = async ({ id, projects, ...f }: Form) => {
    const body = { ...f, gitlab_projects: projects.split(",").map((s) => s.trim()).filter(Boolean) };
    if (id) {
      await api.put(`/review-assistants/${id}`, body);
      toast({ text: t("common.saved") });
    } else setCreds(await api.post<Creds>("/review-assistants", body));
    list.reload();
  };
  const toggle = async (a: ReviewAssistant) => {
    try {
      await api.put(`/review-assistants/${a.id}`, { ...a, enabled: !a.enabled });
      list.reload();
    } catch (e) { toast({ text: errorText(e), error: true }); }
  };
  const scan = async (id: number) => {
    setScanning(id);
    try {
      const r = await api.post<{ new_threads: number }>(`/review-assistants/${id}/scan`);
      toast({ text: t("review.scan_result", { count: r.new_threads }) });
    } catch (e) {
      toast({ text: errorText(e), error: true });
    } finally { setScanning(null); }
  };

  return (
    <Page title={t("nav.review")} help={t("review.help")}
      action={meta && <AddButton label={t("review.new")} onClick={() => setForm(empty(meta))} />}>
      <List list={list} empty={t("review.empty")}>
        {(a) => (
          <Row icon={<span className="hash" aria-hidden="true">#</span>} title={a.name}
            badges={a.enabled ? <Badge tone="green">{t("common.enabled")}</Badge> : <Badge>{t("common.disabled")}</Badge>}
            details={<>
              <span>{t("common.channel")}: {a.channel_id}</span>
              <span>{a.gitlab_projects.join(", ") || t("review.any_project")}</span>
              <span>{t("review.every", { count: a.scan_interval_minutes })}</span>
            </>}
            actions={<>
              <button className="btn" onClick={() => setThreads(a)}>{t("review.threads")}</button>
              <button className="btn" disabled={scanning === a.id} onClick={() => scan(a.id)}>{t("review.scan_now")}</button>
              <button className="btn" onClick={() => setRegenerating(a)}>{t("review.regenerate")}</button>
              <button className="btn" onClick={() => toggle(a)}>{t(a.enabled ? "common.disable" : "common.enable")}</button>
              <button className="btn" onClick={() => edit(a)}>{t("common.edit")}</button>
            </>} />
        )}
      </List>

      {form && meta && (
        <FormModal wide title={form.id ? t("review.edit") : t("review.new")} onClose={() => setForm(null)} onSubmit={() => save(form)}>
          <div className="grid">
            <Field label={t("common.name")}>
              <input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label={t("common.bot_language")}>
              <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                {meta.languages.map((l) => <option key={l}>{l}</option>)}
              </select>
            </Field>
            <Field label={t("common.chat_connection")} hint={chats.items.length ? undefined : t("common.no_connection")}>
              <select required value={form.chat_connection_id || ""} onChange={(e) => setForm({ ...form, chat_connection_id: Number(e.target.value) })}>
                <option value="" />{chats.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label={t("common.channel_id")} hint={t("common.channel_hint")}>
              <input required value={form.channel_id} onChange={(e) => setForm({ ...form, channel_id: e.target.value })} />
            </Field>
            <Field label={t("review.gitlab_connection")} hint={gitlabs.items.length ? undefined : t("common.no_connection")}>
              <select required value={form.gitlab_connection_id || ""} onChange={(e) => setForm({ ...form, gitlab_connection_id: Number(e.target.value) })}>
                <option value="" />{gitlabs.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label={t("review.projects")} hint={t("review.projects_hint")}>
              <input placeholder="group/project, group/other" value={form.projects} onChange={(e) => setForm({ ...form, projects: e.target.value })} />
            </Field>
            <Field label={t("review.scan_interval")}>
              <input required type="number" min={1} value={form.scan_interval_minutes || ""} onChange={(e) => setForm({ ...form, scan_interval_minutes: Number(e.target.value) })} />
            </Field>
            <Field label={t("review.scan_lookback")}>
              <input required type="number" min={1} value={form.scan_lookback_hours || ""} onChange={(e) => setForm({ ...form, scan_lookback_hours: Number(e.target.value) })} />
            </Field>
          </div>
          <Group title={t("nav.squads")} hint={squads.items.length ? t("review.squads_hint") : t("squads.empty")}>
            <div className="checks">
              {squads.items.map((s) => (
                <Check key={s.id} checked={form.squad_ids.includes(s.id)}
                  onChange={(on) => setForm({ ...form, squad_ids: on ? [...form.squad_ids, s.id] : form.squad_ids.filter((x) => x !== s.id) })}>
                  {s.name}
                </Check>
              ))}
            </div>
          </Group>
          <Group title={t("review.status_emojis")} hint={t("review.emojis_hint")}>
            <div className="grid">
              {Object.keys(meta.review_emojis).map((k) => (
                <Field key={k} label={`${EMOJI[form.emojis[k]] ?? ""} ${t(`review.state.${k}`)}`.trim()}>
                  <input value={form.emojis[k] ?? ""} onChange={(e) => setForm({ ...form, emojis: { ...form.emojis, [k]: e.target.value.replaceAll(":", "") } })} />
                </Field>
              ))}
            </div>
          </Group>
          <Group title={t("review.features_title")}>
            {Object.keys(meta.review_features).map((k) => (
              <Check key={k} checked={form.features[k] ?? true} onChange={(on) => setForm({ ...form, features: { ...form.features, [k]: on } })}>
                {t(`review.features.${k}`)}
              </Check>
            ))}
          </Group>
          <Check checked={form.enabled} onChange={(enabled) => setForm({ ...form, enabled })}>{t("common.assistant_enabled")}</Check>
        </FormModal>
      )}
      {regenerating && (
        <FormModal title={t("review.regenerate_title", { name: regenerating.name })} submit={t("review.regenerate")} danger onClose={() => setRegenerating(null)}
          onSubmit={async () => setCreds(await api.post<Creds>(`/review-assistants/${regenerating.id}/regenerate-token`))}>
          <p>{t("review.regenerate_help")}</p>
        </FormModal>
      )}
      {creds && (
        <Modal title={t("review.webhook_title")} onClose={() => setCreds(null)}>
          <div className="modal-body">
            <p>{t("review.webhook_help")}</p>
            <Field label="URL"><input readOnly value={creds.webhook_url} onFocus={(e) => e.target.select()} /></Field>
            <Field label="Secret token" hint={t("review.webhook_once")}><input readOnly value={creds.webhook_token} onFocus={(e) => e.target.select()} /></Field>
          </div>
          <footer><button className="btn primary" onClick={() => setCreds(null)}>{t("common.close")}</button></footer>
        </Modal>
      )}
      {threads && <Threads assistant={threads} onClose={() => setThreads(null)} />}
    </Page>
  );
}
