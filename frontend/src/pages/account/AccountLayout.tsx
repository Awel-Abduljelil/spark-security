import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAccount } from "../../context/useAccount";
import { useLanguage } from "../../i18n/useLanguage";

export function AccountLayout() {
  const { logout, user } = useAccount();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState("");
  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
      navigate("/", { replace: true });
    } catch (error) {
      setLogoutError(
        error instanceof Error ? error.message : "Could not sign out.",
      );
    }
  }
  return (
    <main className="account-page">
      <header className="account-header">
        <div>
          <p className="account-eyebrow">{t("Student account")}</p>
          <h1>{user?.fullName}</h1>
          <p>{user?.email}</p>
        </div>
        <button type="button" className="account-secondary" onClick={handleLogout}>
          {t("Sign out")}
        </button>
      </header>
      <nav className="account-nav" aria-label={t("Account navigation")}>
        <NavLink end to="/account">{t("Your enrollments")}</NavLink>
        <NavLink to="/account/notifications">{t("Notifications")}</NavLink>
        <NavLink to="/account/profile">{t("Profile")}</NavLink>
      </nav>
      {logoutError && <p className="account-error" role="alert">{t(logoutError)}</p>}
      <section className="account-content"><Outlet /></section>
    </main>
  );
}
