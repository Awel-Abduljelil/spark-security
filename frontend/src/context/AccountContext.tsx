import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  getMe,
  loginAccount,
  logoutAccount,
  registerAccount,
  type AccountUser,
} from "../lib/accountApi";
import { AccountApiError } from "../lib/accountApi";
import { AccountContext, type AccountContextValue } from "./accountContext";

export function AccountProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] =
    useState<AccountContextValue["status"]>("loading");
  const [user, setUserState] = useState<AccountUser | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const refresh = useCallback(async () => {
    try {
      const result = await getMe();
      setUserState(result.user);
      setStatus("authenticated");
      setErrorMessage("");
    } catch (error) {
      setUserState(null);
      setStatus("guest");
      setErrorMessage(
        error instanceof AccountApiError && error.status === 401
          ? ""
          : error instanceof Error
            ? error.message
            : "Could not load your account.",
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    getMe()
      .then((result) => {
        if (!active) return;
        setUserState(result.user);
        setStatus("authenticated");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setUserState(null);
        setStatus("guest");
        setErrorMessage(
          error instanceof AccountApiError && error.status === 401
            ? ""
            : error instanceof Error
              ? error.message
              : "Could not load your account.",
        );
      });
    return () => { active = false; };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await loginAccount(email, password);
    setUserState(result.user);
    setStatus("authenticated");
    setErrorMessage("");
  }, []);

  const register = useCallback(
    async (input: {
      fullName: string;
      email: string;
      phone: string;
      password: string;
    }) => {
      const result = await registerAccount(input);
      setUserState(result.user);
      setStatus("authenticated");
      setErrorMessage("");
    },
    [],
  );

  const logout = useCallback(async () => {
    await logoutAccount();
    setUserState(null);
    setStatus("guest");
    setErrorMessage("");
  }, []);

  const setUser = useCallback((nextUser: AccountUser) => {
    setUserState(nextUser);
    setStatus("authenticated");
    setErrorMessage("");
  }, []);

  const value = useMemo(
    () => ({
      status,
      user,
      error: errorMessage,
      login,
      register,
      logout,
      refresh,
      setUser,
    }),
    [status, user, errorMessage, login, register, logout, refresh, setUser],
  );
  return (
    <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
  );
}
