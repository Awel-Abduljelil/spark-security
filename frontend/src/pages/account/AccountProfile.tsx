import { useState, type FormEvent } from "react";
import { AccountApiError, changePassword, updateProfile } from "../../lib/accountApi";
import { useAccount } from "../../context/useAccount";
import { useLanguage } from "../../i18n/useLanguage";

export function AccountProfile() {
  const { t } = useLanguage();
  const { user, setUser } = useAccount();
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [error, setError] = useState("");

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setProfileMessage("");
    try {
      const result = await updateProfile({ fullName, phone });
      setUser(result.user);
      setProfileMessage("Your profile was updated.");
    } catch (requestError) {
      setError(requestError instanceof AccountApiError ? requestError.message : "Could not update your profile.");
    }
  }
  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPasswordMessage("");
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setPasswordMessage("Your password was changed.");
    } catch (requestError) {
      setError(requestError instanceof AccountApiError ? requestError.message : "Could not change your password.");
    }
  }

  return (
    <div>
      <h2>{t("Profile")}</h2>
      {error && <p className="account-error" role="alert">{t(error)}</p>}
      <form className="account-form account-profile-form" onSubmit={saveProfile}>
        <label>{t("Full name")}<input required minLength={3} maxLength={80} value={fullName} onChange={(event) => setFullName(event.currentTarget.value)} /></label>
        <label>{t("Email")}<input type="email" value={user?.email ?? ""} readOnly /></label>
        <label>{t("Phone")}<input type="tel" required value={phone} onChange={(event) => setPhone(event.currentTarget.value)} /></label>
        <button type="submit">{t("Save profile")}</button>
        {profileMessage && <p role="status">{t(profileMessage)}</p>}
      </form>
      <h3>{t("Change password")}</h3>
      <form className="account-form account-profile-form" onSubmit={savePassword}>
        <label>{t("Current password")}<input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.currentTarget.value)} /></label>
        <label>{t("New password")}<input type="password" autoComplete="new-password" minLength={10} maxLength={200} required value={newPassword} onChange={(event) => setNewPassword(event.currentTarget.value)} /></label>
        <button type="submit">{t("Change password")}</button>
        {passwordMessage && <p role="status">{t(passwordMessage)}</p>}
      </form>
    </div>
  );
}
