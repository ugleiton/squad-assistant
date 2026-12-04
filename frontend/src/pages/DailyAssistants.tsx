import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, ChatConnection, DailyAssistant, Member, Meta } from "../api";
import { AddButton, Avatar, Badge, Check, Field, FormModal, Group, List, Page, Row, useErrorText, useToast } from "../ui";
import { useList } from "../useList";
import { useMeta } from "../useMeta";

type Form = Omit<DailyAssistant, "id"> & { id?: number };
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const DEFAULT_TIME = "09:30";
const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const TIMEZONES = [...new Set(["UTC", browserTz, ...Intl.supportedValuesOf("timeZone")])];

const empty = (meta: Meta): Form => ({
  name: "", enabled: true, language: meta.default_language, timezone: browserTz, delivery: "bot",
  chat_connection_id: null, channel_id: "", webhook_url: "", webhook_platform: "slack", lead_time_minutes: 10,
  rotation_mode: "daily", meeting_url: "", message_template: "", participants: [],
  schedules: [0, 1, 2, 3, 4].map((weekday) => ({ weekday, time: DEFAULT_TIME })),
});

export default function DailyAssistants() {
  const { t } = useTranslation();
  const toast = useToast();
  const errorText = useErrorText();
  const meta = useMeta();
  const list = useList<DailyAssistant>("/daily-assistants");
  const chats = useList<ChatConnection>("/chat-connections");
  const members = useList<Member>("/members");
  const [form, setForm] = useState<Form | null>(null);
  const [testing, setTesting] = useState<DailyAssistant | null>(null);

  const save = async (f: Form) => {
    const body = {
      ...f, webhook_url: f.webhook_url || null, channel_id: f.channel_id || null,
      meeting_url: f.meeting_url || null, message_template: f.message_template || null,
      participants: f.participants.map((p, order) => ({ ...p, order })),
    };
    if (f.id) await api.put(`/daily-assistants/${f.id}`, body);
    else await api.post("/daily-assistants", body);
    toast({ text: t("common.saved") });
    list.reload();
  };
  const nameOf = (id: number) => members.items.find((m) => m.id === id)?.name ?? "—";

  const scheduleFields = (f: Form) => WEEKDAYS.map((d) => {
    const current = f.schedules.find((s) => s.weekday === d);
    const set = (time: string | null) => setForm({
      ...f, schedules: [...f.schedules.filter((s) => s.weekday !== d), ...(time === null ? [] : [{ weekday: d, time }])],
    });
    return (
      <div key={d} className="day">
        <Check checked={!!current} onChange={(on) => set(on ? DEFAULT_TIME : null)}>{t(`weekday.${d}`)}</Check>
        <input type="time" required={!!current} aria-label={t("daily.time_of", { day: t(`weekday.${d}`) })} disabled={!current}
          value={current?.time.slice(0, 5) ?? ""} onChange={(e) => set(e.target.value)} />
      </div>
    );
  });
  const participantFields = (f: Form) => {
    const set = (participants: Form["participants"]) => setForm({ ...f, participants });
    const move = (from: number, to: number) => {
      const next = [...f.participants];
      next.splice(to, 0, ...next.splice(from, 1));
      set(next);
    };
    return (
      <>
        <div className="checks">
          {members.items.map((m) => (
            <Check key={m.id} checked={f.participants.some((p) => p.member_id === m.id)}
              onChange={(on) => set(on
                ? [...f.participants, { member_id: m.id, order: f.participants.length, active: true }]
                : f.participants.filter((p) => p.member_id !== m.id))}>
              {m.name}
            </Check>
          ))}
        </div>
        {f.participants.length > 0 && (
          <ol className="rotation" aria-label={t("daily.order")}>
            {f.participants.map((p, i) => {
              const name = nameOf(p.member_id);
              return (
                <li key={p.member_id}>
                  <span className={p.active ? "" : "muted"}>{i + 1}. {name}</span>
                  <Check checked={!p.active} onChange={(absent) => set(f.participants.map((x) => (x === p ? { ...x, active: !absent } : x)))}>{t("daily.absent")}</Check>
                  <button type="button" className="icon-btn" aria-label={t("daily.move_up", { name })} disabled={i === 0} onClick={() => move(i, i - 1)}>↑</button>
                  <button type="button" className="icon-btn" aria-label={t("daily.move_down", { name })} disabled={i === f.participants.length - 1} onClick={() => move(i, i + 1)}>↓</button>
                </li>
              );
            })}
          </ol>
        )}
      </>
    );
  };
  const toggle = async (a: DailyAssistant) => {
    try {
      await api.put(`/daily-assistants/${a.id}`, { ...a, enabled: !a.enabled, webhook_url: null });
      list.reload();
    } catch (e) { toast({ text: errorText(e), error: true }); }
  };

  return (
    <Page title={t("nav.daily")} help={t("daily.help")}
      action={meta && <AddButton label={t("daily.new")} onClick={() => setForm(empty(meta))} />}>
      <List list={list} empty={t("daily.empty")}>
        {(a) => (
          <Row icon={<Avatar name={a.name} />} title={a.name}
            badges={a.enabled ? <Badge tone="green">{t("common.enabled")}</Badge> : <Badge>{t("common.disabled")}</Badge>}
            details={<>
              <span>{a.schedules.map((s) => `${t(`weekday.${s.weekday}`)} ${s.time.slice(0, 5)}`).join(" · ") || t("daily.no_schedule")}</span>
              <span>{a.timezone}</span>
              {a.current_facilitator_id && <span>{t("daily.facilitator")}: {nameOf(a.current_facilitator_id)}</span>}
            </>}
            actions={<>
              <button className="btn" onClick={() => setTesting(a)}>{t("daily.send_test")}</button>
              <button className="btn" onClick={() => toggle(a)}>{t(a.enabled ? "common.disable" : "common.enable")}</button>
              <button className="btn" onClick={() => setForm({ ...a, webhook_url: "" })}>{t("common.edit")}</button>
            </>} />
        )}
      </List>

      {form && meta && (
        <FormModal wide title={form.id ? t("daily.edit") : t("daily.new")} onClose={() => setForm(null)} onSubmit={() => save(form)}>
          <div className="grid">
            <Field label={t("common.name")}>
              <input required autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label={t("common.bot_language")}>
              <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                {meta.languages.map((l) => <option key={l}>{l}</option>)}
              </select>
            </Field>
            <Field label={t("daily.timezone")}>
              <input required list="timezones" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
            </Field>
            <Field label={t("daily.lead_time")}>
              <input required type="number" min={0} value={form.lead_time_minutes} onChange={(e) => setForm({ ...form, lead_time_minutes: Number(e.target.value) })} />
            </Field>
          </div>
          <datalist id="timezones">{TIMEZONES.map((z) => <option key={z} value={z} />)}</datalist>
          <Group title={t("daily.schedule")}><div className="days">{scheduleFields(form)}</div></Group>
          <Group title={t("daily.participants")} hint={members.items.length ? t("daily.participants_hint") : t("members.empty")}>
            {participantFields(form)}
            <Field label={t("daily.rotation")}>
              <select value={form.rotation_mode} onChange={(e) => setForm({ ...form, rotation_mode: e.target.value as Form["rotation_mode"] })}>
                {(["none", "daily", "weekly"] as const).map((r) => <option key={r} value={r}>{t(`daily.rotation_${r}`)}</option>)}
              </select>
            </Field>
          </Group>
          <Group title={t("daily.delivery")}>
            <div className="grid">
              <Field label={t("daily.delivery_by")}>
                <select value={form.delivery} onChange={(e) => setForm({ ...form, delivery: e.target.value as Form["delivery"] })}>
                  <option value="bot">{t("daily.delivery_bot")}</option>
                  <option value="webhook">{t("daily.delivery_webhook")}</option>
                </select>
              </Field>
              {form.delivery === "bot" ? <>
                <Field label={t("common.chat_connection")} hint={chats.items.length ? undefined : t("common.no_connection")}>
                  <select required value={form.chat_connection_id ?? ""} onChange={(e) => setForm({ ...form, chat_connection_id: Number(e.target.value) || null })}>
                    <option value="" />{chats.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
                <Field label={t("common.channel_id")} hint={t("common.channel_hint")}>
                  <input required value={form.channel_id ?? ""} onChange={(e) => setForm({ ...form, channel_id: e.target.value })} />
                </Field>
              </> : <>
                <Field label={t("daily.webhook_platform")}>
                  <select value={form.webhook_platform ?? "slack"} onChange={(e) => setForm({ ...form, webhook_platform: e.target.value as Form["webhook_platform"] })}>
                    <option value="slack">Slack</option><option value="mattermost">Mattermost</option>
                  </select>
                </Field>
                <Field label={t("daily.webhook_url")} hint={form.has_webhook_url ? t("daily.keep_webhook") : undefined}>
                  <input type="password" autoComplete="off" required={!form.has_webhook_url} value={form.webhook_url ?? ""} onChange={(e) => setForm({ ...form, webhook_url: e.target.value })} />
                </Field>
              </>}
              <Field label={t("daily.meeting_url")}>
                <input type="url" value={form.meeting_url ?? ""} onChange={(e) => setForm({ ...form, meeting_url: e.target.value })} />
              </Field>
            </div>
            <Field label={t("daily.template")} hint={t("daily.template_hint")}>
              <textarea rows={3} value={form.message_template ?? ""} onChange={(e) => setForm({ ...form, message_template: e.target.value })} />
            </Field>
          </Group>
          <Check checked={form.enabled} onChange={(enabled) => setForm({ ...form, enabled })}>{t("common.assistant_enabled")}</Check>
        </FormModal>
      )}
      {testing && (
        <FormModal title={t("daily.test_title", { name: testing.name })} submit={t("daily.send_test")} onClose={() => setTesting(null)}
          onSubmit={async () => {
            await api.post(`/daily-assistants/${testing.id}/send-test`);
            toast({ text: t("daily.test_sent") });
          }}>
          <p>{t("daily.test_help")}</p>
        </FormModal>
      )}
    </Page>
  );
}
