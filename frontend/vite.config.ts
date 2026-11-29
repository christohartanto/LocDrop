import basicSsl from "@vitejs/plugin-basic-ssl";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Phone mode serves HTTPS (phones only allow GPS on HTTPS) on the Wi-Fi network and forwards /api
// (HTTP and WebSocket) to the local API, so the phone only needs to reach port 5173.
export default defineConfig(({ mode }) => {
  const phone = mode === "phone";
  return {
    plugins: [react(), ...(phone ? [basicSsl({ name: "locdrop-dev" })] : [])],
    server: {
      port: 5173,
      host: phone ? true : undefined,
      proxy: {
        "/api": {
          target: "http://localhost:3000",
          changeOrigin: true,
          ws: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
  };
});
