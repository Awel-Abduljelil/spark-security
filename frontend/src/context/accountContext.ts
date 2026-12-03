import { createContext } from "react";
import type { AccountUser } from "../lib/accountApi";

export interface AccountContextValue {
  status: "loading" | "authenticated" | "guest";
  user: AccountUser | null;
  error: string;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (user: AccountUser) => void;
}

export const AccountContext = createContext<AccountContextValue | null>(null);
