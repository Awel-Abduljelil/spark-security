import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  listAccountEnrollments,
  listNotifications,
  type AccountEnrollment,
} from "../../lib/accountApi";
import { useLanguage } from "../../i18n/useLanguage";

export function AccountDashboard() {
  const { t } = useLanguage();
  const [items, setItems] = useState<AccountEnrollment[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([listAccountEnrollments(), listNotifications()])
      .then(([enrollments, notifications]) => {
        if (!active) return;
        setItems(enrollments.items);
        setUnread(notifications.unreadCount);
      })
      .catch(() => {
        if (active) setError("Could not load your account. Please try again.");
      });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <div className="account-section-heading">
        <div>
          <h2>{t("Your enrollments")}</h2>
          <p>{t("Track application status and course progress.")}</p>
        </div>
        <Link className="account-secondary" to="/account/notifications">
          {t("Notifications")}{unread > 0 ? ` (${unread})` : ""}
        </Link>
      </div>
      {error && <p className="account-error" role="alert">{error}</p>}
      {items.length === 0 && !error ? (
        <div className="account-empty">
          <p>{t("You do not have any enrollments yet.")}</p>
          <Link to="/enroll">{t("Explore enrollment")}</Link>
        </div>
      ) : (
        <div className="account-enrollment-list">
          {items.map((item) => (
            <article className="account-enrollment-card" key={item.id}>
              <div>
                <p className={`account-status account-status--${item.status}`}>{item.status}</p>
                <h3>{item.course.title}</h3>
                <p>{item.cohort?.label || item.cohort?.startDate || "Cohort to be assigned"}</p>
                <p>
                  Progress: {item.progress.completedWeeks}/{item.progress.totalWeeks} weeks
                </p>
              </div>
              <Link to={`/account/enrollments/${item.id}`}>{t("View details")}</Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
