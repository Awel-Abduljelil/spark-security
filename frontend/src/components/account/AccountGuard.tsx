import { Navigate, useLocation } from "react-router-dom";
import { useAccount } from "../../context/useAccount";

export function AccountGuard({ children }: { children: React.ReactNode }) {
  const { status } = useAccount();
  const location = useLocation();
  if (status === "loading") return <p className="account-loading">Loading account...</p>;
  if (status === "guest")
    return (
      <Navigate
        to={`/login?next=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`}
        replace
      />
    );
  return children;
}
