import { ComponentType, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, ApiError, AUTH_EVENT, User } from "./api";
import { ForcedPasswordChange, LanguageSelect, Login, PasswordModal } from "./auth";
import { Icon, IconName } from "./icons";
import Connections from "./pages/Connections";
import DailyAssistants from "./pages/DailyAssistants";
import Members from "./pages/Members";
import ReviewAssistants from "./pages/ReviewAssistants";
import Squads from "./pages/Squads";
import Users from "./pages/Users";
import { Avatar, ToastProvider, useErrorText } from "./ui";

export type PageProps = { user: User; onUser: (u: User) => void };
type Route = { page: ComponentType<PageProps>; section: "assistants" | "people" | "admin" };

const ROUTES: Partial<Record<IconName, Route>> = {
  review: { page: ReviewAssistants, section: "assistants" },
  daily: { page: DailyAssistants, section: "assistants" },
  squads: { page: Squads, section: "people" },
  members: { page: Members, section: "people" },
  connections: { page: Connections, section: "admin" },
  users: { page: Users, section: "admin" },
};
const SECTIONS = ["assistants", "people", "admin"] as const;

function useHash() {
  const read = () => window.location.hash.replace(/^#\/?/, "");
  const [hash, setHash] = useState(read);
  useEffect(() => {
    const update = () => setHash(read());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return hash;
}

function Workspace({ user, onUser, onLogout }: PageProps & { onLogout: () => void }) {
  const { t } = useTranslation();
  const hash = useHash();
  const [menuOpen, setMenuOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const routes = (Object.entries(ROUTES) as [IconName, Route][])
    .filter(([, r]) => r.section !== "admin" || user.role === "admin");
  const [current, { page: PageComponent }] = routes.find(([name]) => name === hash) ?? routes[0];
  useEffect(() => setMenuOpen(false), [hash]);

  return (
    <div className="workspace">
      <button className="icon-btn menu-btn" aria-label={t("common.menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" /></button>
      <aside className={menuOpen ? "sidebar open" : "sidebar"}>
        <div className="brand"><span className="brand-mark">SA</span>Squad Assistant</div>
        <nav>
          {SECTIONS.map((section) => {
            const items = routes.filter(([, r]) => r.section === section);
            return items.length > 0 && (
              <div key={section}>
                <h2>{t(`nav.section.${section}`)}</h2>
                {items.map(([name]) => (
                  <a key={name} href={`#/${name}`} aria-current={name === current ? "page" : undefined}>
                    <Icon name={name} />{t(`nav.${name}`)}
                  </a>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="account">
          <div className="account-user">
            <span className="presence"><Avatar name={user.name} /></span>
            <div><b>{user.name}</b><span>{t(`users.role_${user.role}`)}</span></div>
          </div>
          <LanguageSelect />
          <button onClick={() => setChangingPassword(true)}><Icon name="key" />{t("auth.change_password")}</button>
          <button onClick={onLogout}><Icon name="logout" />{t("auth.sign_out")}</button>
        </div>
      </aside>
      <main className="panel"><PageComponent key={current} user={user} onUser={onUser} /></main>
      {changingPassword && <PasswordModal onClose={() => setChangingPassword(false)} />}
    </div>
  );
}

export default function App() {
  const { t, i18n } = useTranslation();
  const errorText = useErrorText();
  // undefined = still checking the session; null = signed out
  const [user, setUser] = useState<User | null>();
  const [error, setError] = useState<unknown>(null);
  const check = useCallback(() => {
    api.get<User>("/auth/me").then((u) => { setUser(u); setError(null); }).catch((e) => {
      if (e instanceof ApiError && e.status === 401) setUser(null);
      else setError(e);
    });
  }, []);

  useEffect(check, [check]);
  useEffect(() => {
    window.addEventListener(AUTH_EVENT, check);
    return () => window.removeEventListener(AUTH_EVENT, check);
  }, [check]);
  useEffect(() => { document.documentElement.lang = i18n.resolvedLanguage ?? "en"; }, [i18n.resolvedLanguage]);

  const logout = () => api.post("/auth/logout").then(() => setUser(null), setError);

  if (error) {
    return (
      <main className="auth">
        <p className="error" role="alert">{errorText(error)}</p>
        <button className="btn" onClick={() => { setError(null); check(); }}>{t("common.retry")}</button>
      </main>
    );
  }
  if (user === undefined) return null;
  if (user === null) return <Login onUser={setUser} />;
  if (user.must_change_password) return <ForcedPasswordChange onUser={setUser} onLogout={logout} />;
  return <ToastProvider><Workspace user={user} onUser={setUser} onLogout={logout} /></ToastProvider>;
}
