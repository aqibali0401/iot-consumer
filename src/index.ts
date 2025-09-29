import express, { Application } from "express";
import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: path.join(__dirname, "../.env") });


import { main } from "./app";
import { ensureRabbitTopology } from "./config/rabbit";

const port = process.env.PORT || 5000;

const app: Application = express();

(async () => {
  try {
    await ensureRabbitTopology();
  } catch (e) {
    console.error("RabbitMQ topology initialization failed", e);
  }
  main(app);
  app.listen(port, () => console.log(`Server is listening on port: ${port}`));
})();
