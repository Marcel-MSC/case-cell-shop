import { createApp } from "./app.js";
import { logger } from "./logger.js";

export { createApp } from "./app.js";

export function startServer(port = Number(process.env.PORT ?? 3001)) {
  const { app } = createApp();
  app.listen(port, () => {
    logger.info("Server started", { port });
  });
  return app;
}

startServer();
