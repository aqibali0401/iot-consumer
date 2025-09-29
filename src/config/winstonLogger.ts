import winston, { format, transports } from "winston";
import path from "path";
import dotenv from "dotenv";
import "winston-daily-rotate-file";

dotenv.config({ path: path.join("../../.env") });

// Secrets
const retainingPeriod = process.env.LOG_RETAIN_PERIOD || "1d";

const { combine, timestamp, json, errors, prettyPrint } = format;

const baseErrorFolderPath = path.join(__dirname, "../../logs");

// Create a logger instance
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || "info",
  format: format.combine(
    errors({ stack: true }),
    format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
    prettyPrint()
  ),
  transports: [
    new transports.Console({
      format: combine(
        format.colorize({
          all: true,
          colors: {
            error: "red",
            info: "blue",
            warn: "yellow",
            fatal: "orange",
          },
        }),
        format.printf((log) => `${log.timestamp} ${log.level}: ${log.message}`)
      ),
    }),
    new transports.DailyRotateFile({
      filename: path.join(
        baseErrorFolderPath,
        "combined-logs/combined-%DATE%.log"
      ),
      datePattern: "YYYY-MM-DD",
      maxFiles: retainingPeriod,
    }),
    new transports.DailyRotateFile({
      filename: path.join(baseErrorFolderPath, "error-logs/error-%DATE%.log"),
      datePattern: "YYYY-MM-DD",
      maxFiles: retainingPeriod,
      level: "warn",
      format: combine(timestamp(), json()),
    }),
  ],
  exceptionHandlers: [
    new transports.DailyRotateFile({
      filename: path.join(
        baseErrorFolderPath,
        "exceptions/exceptions-%DATE%.log"
      ),
      datePattern: "YYYY-MM-DD",
      maxFiles: retainingPeriod,
    }),
  ],
  rejectionHandlers: [
    new transports.DailyRotateFile({
      filename: path.join(
        baseErrorFolderPath,
        "rejections/rejections-%DATE%.log"
      ),
      datePattern: "YYYY-MM-DD",
      maxFiles: retainingPeriod,
    }),
  ],
});

export default logger;
