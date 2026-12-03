import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AccountApiError } from "../../lib/accountApi";
import { useAccount } from "../../context/useAccount";
import { useLanguage } from "../../i18n/useLanguage";

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/account";
  }
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin || ["/login", "/register"].includes(url.pathname)) {
      return "/account";
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/account";
  }
}

export function AccountAuth({ mode }: { mode: "login" | "register" }) {
  const { t } = useLanguage();
  const isRegister = mode === "register";
  const { login, register, status } = useAccount();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (isRegister) await register({ fullName, email, phone, password });
      else await login(email, password);
      navigate(safeNext(params.get("next")), { replace: true });
    } catch (requestError) {
      setError(
        requestError instanceof AccountApiError
          ? requestError.message
          : "The request could not be completed. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (status === "loading") return <p className="account-loading">{t("Loading account...")}</p>;
  return (
    <main className="account-page account-auth">
      <div className="account-panel">
        <p className="account-eyebrow">{t("Student account")}</p>
        <h1>{isRegister ? t("Create your account") : t("Sign in")}</h1>
        <p>
          {isRegister
            ? t("Create an account to enroll in courses and track your progress.")
            : t("Sign in to manage your enrollments and course progress.")}
        </p>
        <form className="account-form" onSubmit={submit}>
          {isRegister && (
            <>
              <label>
                {t("Full name")}
                <input
                  autoComplete="name"
                  required
                  minLength={3}
                  maxLength={80}
                  value={fullName}
                  onChange={(event) => setFullName(event.currentTarget.value)}
                />
              </label>
              <label>
                {t("Phone")}
                <input
                  type="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(event) => setPhone(event.currentTarget.value)}
                />
              </label>
            </>
          )}
          <label>
            {t("Email")}
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={120}
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
            />
          </label>
          <label>
            {t("Password")}
            <input
              type="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              required
              minLength={isRegister ? 10 : 1}
              maxLength={200}
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
            />
            {isRegister && (
              <small>{t("Use at least 10 characters with lowercase, uppercase, and a number.")}</small>
            )}
          </label>
          {error && <p className="account-error" role="alert">{t(error)}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? t("Please wait...") : isRegister ? t("Create account") : t("Sign in")}
          </button>
        </form>
        <p className="account-auth-switch">
          {isRegister ? t("Already have an account?") : t("New to Spark Security?")}{" "}
          <Link to={isRegister ? "/login" : "/register"}>{isRegister ? t("Sign in") : t("Create an account")}</Link>
        </p>
      </div>
    </main>
  );
}
