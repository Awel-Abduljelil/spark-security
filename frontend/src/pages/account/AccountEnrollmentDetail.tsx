import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  getAccountEnrollment,
  setWeekProgress,
  type AccountEnrollmentDetail,
} from "../../lib/accountApi";
import { useLanguage } from "../../i18n/useLanguage";

export function AccountEnrollmentDetail() {
  const { t } = useLanguage();
  const { id } = useParams();
  const [enrollment, setEnrollment] = useState<AccountEnrollmentDetail | null>(null);
  const [error, setError] = useState("");
  const [savingWeek, setSavingWeek] = useState("");

  useEffect(() => {
    let active = true;
    getAccountEnrollment(Number(id))
      .then((result) => { if (active) setEnrollment(result); })
      .catch(() => { if (active) setError("Could not load this enrollment."); });
    return () => { active = false; };
  }, [id]);

  async function toggleWeek(weekId: string, completed: boolean) {
    if (!enrollment) return;
    setSavingWeek(weekId);
    setError("");
    try {
      setEnrollment(await setWeekProgress(enrollment.id, weekId, completed));
    } catch {
      setError("Could not update course progress. Please try again.");
    } finally {
      setSavingWeek("");
    }
  }

  if (error && !enrollment) return <p className="account-error" role="alert">{t(error)}</p>;
  if (!enrollment) return <p className="account-loading">{t("Loading enrollment...")}</p>;
  return (
    <div>
      <Link to="/account" className="account-back-link">← {t("Your enrollments")}</Link>
      <div className="account-section-heading">
        <div>
          <p className={`account-status account-status--${enrollment.status}`}>{t(enrollment.status)}</p>
          <h2>{enrollment.course.title}</h2>
          <p>{t("Reference")}: {enrollment.reference}</p>
        </div>
      </div>
      {enrollment.status === "approved" && enrollment.accessNote && (
        <div className="account-note">
          <h3>{t("Course access instructions")}</h3>
          <p>{enrollment.accessNote}</p>
        </div>
      )}
      <h3>{t("Course weeks")}</h3>
      {enrollment.status !== "approved" && (
        <p>{t("Week progress will be available once your enrollment is approved.")}</p>
      )}
      <div className="account-week-list">
        {enrollment.weeks.map((week) => (
          <label className="account-week" key={week.id}>
            <input
              type="checkbox"
              checked={week.completed}
              disabled={enrollment.status !== "approved" || savingWeek === week.id}
              onChange={(event) => void toggleWeek(week.id, event.currentTarget.checked)}
            />
            <span>
              <strong>{week.title}</strong>
              {week.topics.length > 0 && <small>{week.topics.join(" · ")}</small>}
            </span>
          </label>
        ))}
      </div>
      {error && <p className="account-error" role="alert">{t(error)}</p>}
      <p className="account-progress-summary">
        {enrollment.progress.completedWeeks} / {enrollment.progress.totalWeeks} {t("weeks complete")}
      </p>
    </div>
  );
}
