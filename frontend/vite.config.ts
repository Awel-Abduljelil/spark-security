import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const { VITE_BACKEND_URL } = loadEnv(mode, process.cwd(), "");
  const backendUrl = VITE_BACKEND_URL ?? "http://localhost:3000";
  return {
    plugins: [react()],
    server: {
      proxy: {
        "/api": backendUrl,
        "/media": backendUrl,
        "/legacy-admin": backendUrl,
      },
    },
  };
});
