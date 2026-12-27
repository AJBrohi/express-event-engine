import { app, initDB } from "../dist/vercel.mjs";

let databaseReady;

export default async function handler(req, res) {
  const path = req.url?.split("?")[0] ?? "/";

  if (path !== "/") {
    databaseReady ??= initDB();

    try {
      await databaseReady;
    } catch (error) {
      databaseReady = undefined; // retry on the next request
      console.error(error);
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          success: false,
          message: "Internal Server Error",
        }),
      );
      return;
    }
  }

  app(req, res);
}
