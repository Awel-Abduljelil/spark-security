// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AccountGuard } from "../src/components/account/AccountGuard";
import { AccountContext } from "../src/context/accountContext";
import { AccountAuth } from "../src/pages/account/AccountAuth";
import { LanguageProvider } from "../src/i18n/LanguageContext";

function LocationText() {
  const location = useLocation();
  return <p>{location.pathname}{location.search}</p>;
}

function renderWithAccount(
  status: "loading" | "guest" | "authenticated",
  initialEntry: string,
  content: React.ReactNode,
  login = vi.fn(async () => {}),
) {
  return render(
    <AccountContext.Provider
      value={{
        status,
        user: null,
        error: "",
        login,
        register: vi.fn(async () => {}),
        logout: vi.fn(async () => {}),
        refresh: vi.fn(async () => {}),
        setUser: vi.fn(),
      }}
    >
      <LanguageProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          {content}
        </MemoryRouter>
      </LanguageProvider>
    </AccountContext.Provider>,
  );
}

describe("student account routing", () => {
  it("shows loading state before protecting account pages", () => {
    renderWithAccount(
      "loading",
      "/account",
      <AccountGuard><p>Private account</p></AccountGuard>,
    );
    expect(screen.getByText("Loading account...")).toBeTruthy();
    expect(screen.queryByText("Private account")).toBeNull();
  });

  it("sends guests to login with the current path", () => {
    renderWithAccount(
      "guest",
      "/account/enrollments/17?view=progress",
      <Routes>
        <Route
          path="/account/enrollments/:id"
          element={<AccountGuard><p>Private account</p></AccountGuard>}
        />
        <Route path="/login" element={<LocationText />} />
      </Routes>,
    );
    expect(screen.getByText("/login?next=%2Faccount%2Fenrollments%2F17%3Fview%3Dprogress")).toBeTruthy();
    expect(screen.queryByText("Private account")).toBeNull();
  });

  it("rejects an external next URL after login", async () => {
    const login = vi.fn(async () => {});
    renderWithAccount(
      "guest",
      "/login?next=https%3A%2F%2Fevil.example%2F",
      <Routes>
        <Route path="/login" element={<AccountAuth mode="login" />} />
        <Route path="*" element={<LocationText />} />
      </Routes>,
      login,
    );
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "student@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StudentPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.getByText("/account")).toBeTruthy());
    expect(login).toHaveBeenCalledWith("student@example.test", "StudentPass123");
  });

  it("allows only same-origin paths in next redirects", async () => {
    renderWithAccount(
      "guest",
      "/login?next=%2Faccount%2Fprofile%3Ftab%3Dsecurity",
      <Routes>
        <Route path="/login" element={<AccountAuth mode="login" />} />
        <Route path="*" element={<LocationText />} />
      </Routes>,
    );
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "student@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StudentPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() =>
      expect(screen.getByText("/account/profile?tab=security")).toBeTruthy(),
    );
  });
});
