import Fastify, { type FastifyInstance, type FastifyError } from "fastify";
import fastifyCookie from "@fastify/cookie";
import fastifyCors from "@fastify/cors";
import fastifyHelmet from "@fastify/helmet";
import fastifyMultipart from "@fastify/multipart";
import fastifyRateLimit from "@fastify/rate-limit";
import { env } from "./config/env.js";
import { healthRoutes } from "./routes/health.js";
import { testRoutes } from "./routes/api/v1/test/index.js";
import { chatRoutes } from "./routes/api/v1/chat/index.js";
import { codeSpaceRoutes } from "./routes/api/v1/chat/code.js";
import { TestController } from "./features/test/test.controller.js";

export async function buildApp(): Promise<FastifyInstance> {
  const isDev = env.NODE_ENV === "development";

  const app = Fastify({
    logger: isDev
      ? {
          transport: {
            target: "pino-pretty",
            options: {
              colorize: true,
              translateTime: "HH:MM:ss Z",
              ignore: "pid,hostname",
            },
          },
        }
      : true,
  });

  // Security headers (allow cross-origin media loading from frontend)
  await app.register(fastifyHelmet, {
    crossOriginResourcePolicy: { policy: "cross-origin" },
  });

  // CORS configuration (supports comma-separated origins)
  const allowedOrigins = env.CORS_ORIGIN.split(",").map((o) => o.trim());
  await app.register(fastifyCors, {
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
  });

  // Cookie plugin
  await app.register(fastifyCookie, {
    secret: env.COOKIE_SECRET,
  });

  // Multipart file upload (25 MB limit)
  await app.register(fastifyMultipart, {
    limits: { fileSize: 25 * 1024 * 1024 },
  });

  // Generous global rate limiting (e.g. 100 requests per minute)
  await app.register(fastifyRateLimit, {
    max: 100,
    timeWindow: "1 minute",
  });

  // Global error handler
  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    const statusCode = "statusCode" in error && typeof error.statusCode === "number"
      ? error.statusCode
      : 500;

    request.log.error(error);

    const response = {
      error: {
        statusCode,
        message:
          statusCode === 500 && env.NODE_ENV === "production"
            ? "Internal Server Error"
            : error.message || "An unexpected error occurred",
      },
    };

    reply.status(statusCode).send(response);
  });

  // Register routes
  await app.register(healthRoutes);
  await app.register(testRoutes, { prefix: "/api/v1/test" });
  await app.register(chatRoutes, { prefix: "/api/v1/chat" });
  await app.register(codeSpaceRoutes, { prefix: "/api/v1/chat/code" });

  // Backward compatibility route for /test
  app.get("/test", TestController.getTest);

  return app;
}
