/** Local-only course QA. No migrations, scheduler, production deployment or persistent test switch. */
import "dotenv/config";
import express from "express";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { createServer as createViteServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { router } from "../server/_core/trpc";
import { coursesRouter } from "../server/routers/courses";
import { isAdminRequest } from "../server/_core/adminKey";

// Isolated, temporary credential, never reuse the site's real owner credential.
process.env.ADMIN_KEY = randomBytes(24).toString("base64url");
process.env.COURSES_TEST_ENABLED = "true";
process.env.NODE_ENV = "development";
const app = express();
const server = createServer(app);
app.use(express.json({ limit: "16kb" }));
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: router({ courses: coursesRouter }),
    createContext: ({ req, res }) => ({
      req,
      res,
      user: null,
      isAdmin: isAdminRequest(req.headers),
    }),
  })
);
const root = path.resolve(import.meta.dirname, "../client");
const vite = await createViteServer({
  configFile: false,
  root,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(root, "src"),
      "@shared": path.resolve(root, "../shared"),
    },
  },
  server: {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: ["localhost", "127.0.0.1"],
    fs: { strict: true, deny: ["**/.*", "**/private-courses/**"] },
  },
});
app.use(vite.middlewares);
server.listen(3100, "127.0.0.1", () => {
  console.log("Private course preview: http://127.0.0.1:3100/courses");
  if (process.env.COURSE_AUTH_ENABLED !== "true")
    console.log(
      "Temporary preview credential (expires when process stops): " +
        process.env.ADMIN_KEY
    );
});
