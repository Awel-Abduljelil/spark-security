import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AccountNotification,
} from "../../lib/accountApi";
import { useLanguage } from "../../i18n/useLanguage";

export function AccountNotifications() {
  const { t } = useLanguage();
  const [items, setItems] = useState<AccountNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const result = await listNotifications();
    setItems(result.items);
    setUnreadCount(result.unreadCount);
  }
  useEffect(() => {
    let active = true;
    listNotifications()
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setUnreadCount(result.unreadCount);
      })
      .catch(() => { if (active) setError("Could not load notifications."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function markRead(id: number) {
    setError("");
    try {
      await markNotificationRead(id);
      await refresh();
    } catch {
      setError("Could not update this notification.");
    }
  }
  async function markAllRead() {
    setError("");
    try {
      await markAllNotificationsRead();
      await refresh();
    } catch {
      setError("Could not update your notifications.");
    }
  }

  return (
    <div>
      <div className="account-section-heading">
        <div><h2>{t("Notifications")}</h2><p>{unreadCount} {t("unread")}</p></div>
        <button type="button" className="account-secondary" onClick={() => void markAllRead()} disabled={!unreadCount}>
          {t("Mark all as read")}
        </button>
      </div>
      {error && <p className="account-error" role="alert">{t(error)}</p>}
      {loading ? <p className="account-loading">{t("Loading notifications...")}</p> : (
        <div className="account-notification-list">
          {items.length === 0 && <p className="account-empty">{t("You have no notifications.")}</p>}
          {items.map((item) => (
            <article className={`account-notification${item.readAt ? "" : " account-notification--unread"}`} key={item.id}>
              <div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <time dateTime={new Date(item.createdAt).toISOString()}>
                  {new Date(item.createdAt).toLocaleString()}
                </time>
                {item.link && <p><Link to={item.link}>{t("View details")}</Link></p>}
              </div>
              {!item.readAt && (
                <button type="button" className="account-secondary" onClick={() => void markRead(item.id)}>
                  {t("Mark read")}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
