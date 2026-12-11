import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { chatStore } from "../src/features/chat/chat.store.js";

describe("guest credentials", () => {
  let app: FastifyInstance;
  let userId: string;

  beforeAll(async () => {
    const { buildApp } = await import("../src/app.js");
    app = await buildApp();
  });

  afterAll(async () => {
    if (userId) {
      delete chatStore.users[userId];
      delete chatStore.rooms[`self_${userId}`];
      delete chatStore.messages[`self_${userId}`];
    }
    await app.close();
  });

  it("keeps the recovery code separate from the public contact code", async () => {
    const created = await app.inject({ method: "POST", url: "/api/v1/chat/auth/guest", payload: { name: "Test Guest" } });
    expect(created.statusCode).toBe(200);
    const { user, token } = created.json().data;
    userId = user.id;
    expect(user.guestCode).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(user.guestRecoveryCode).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(user.guestRecoveryCode).not.toBe(user.guestCode);

    const rooms = await app.inject({ method: "GET", url: "/api/v1/chat/rooms", headers: { authorization: `Bearer ${token}` } });
    expect(rooms.statusCode).toBe(200);
    expect(rooms.json().data[0].members[0].guestRecoveryCode).toBeUndefined();

    const recovered = await app.inject({ method: "POST", url: "/api/v1/chat/auth/guest", payload: { recoveryCode: user.guestRecoveryCode } });
    expect(recovered.statusCode).toBe(200);
    expect(recovered.json().data.user.id).toBe(user.id);
  });
});
