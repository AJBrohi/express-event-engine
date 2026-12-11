import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import jwt, { type SignOptions } from "jsonwebtoken";
import config from "../src/config";
import { appError } from "../src/middleware/errorHandler";
import auth from "../src/middleware/auth";
import { authRepository } from "../src/module/auth/auth.repository";
import { USER_ROLE } from "../src/types";

const testSecret = "auth-middleware-test-secret";
const app = express();

app.get("/protected", auth(), (req, res) => {
  res.status(200).json({ user: req.user });
});
app.get("/organizer", auth(USER_ROLE.organizer), (_req, res) => {
  res.sendStatus(200);
});
app.use(appError);

let server: Server;
let baseUrl: string;
let originalFindUserByID: typeof authRepository.findUserByID;
let originalJwtSecret: string;

const createToken = (
  payload: Record<string, unknown>,
  expiresIn: SignOptions["expiresIn"] = "1h",
) =>
  jwt.sign(payload, testSecret, {
    algorithm: "HS256",
    expiresIn,
  });

const request = (path: string, token?: string) =>
  fetch(`${baseUrl}${path}`, {
    headers: token ? { Authorization: token } : {},
  });

before(async () => {
  originalJwtSecret = config.jwt_secret;
  config.jwt_secret = testSecret;
  originalFindUserByID = authRepository.findUserByID;
  authRepository.findUserByID = async (id) => ({
    command: "SELECT",
    rowCount: 1,
    oid: 0,
    fields: [],
    rows: [
      {
        id,
        role: id === 2 ? USER_ROLE.organizer : USER_ROLE.attendee,
      },
    ],
  });

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  authRepository.findUserByID = originalFindUserByID;
  config.jwt_secret = originalJwtSecret;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("authentication middleware", async (t) => {
  const validToken = createToken({ id: 1, role: USER_ROLE.attendee });

  await t.test("accepts Bearer and raw token headers", async () => {
    for (const authorization of [`Bearer ${validToken}`, validToken]) {
      const response = await request("/protected", authorization);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        user: { id: 1, role: USER_ROLE.attendee },
      });
    }
  });

  await t.test("rejects missing and malformed tokens with 401", async () => {
    for (const authorization of [undefined, "Bearer", "Bearer one two"]) {
      const response = await request("/protected", authorization);
      assert.equal(response.status, 401);
    }
  });

  await t.test("rejects invalid and expired JWTs with 401", async () => {
    const invalidToken = createToken({
      id: "1",
      role: USER_ROLE.attendee,
    });
    const invalidRoleToken = createToken({ id: 1, role: "admin" });
    const expiredToken = createToken(
      { id: 1, role: USER_ROLE.attendee },
      -1,
    );

    for (const token of [invalidToken, invalidRoleToken, expiredToken]) {
      const response = await request("/protected", `Bearer ${token}`);
      assert.equal(response.status, 401);
    }
  });

  await t.test("allows a role passed to the middleware when it matches the user", async () => {
    const organizerToken = createToken({
      id: 2,
      role: USER_ROLE.organizer,
    });
    const response = await request("/organizer", `Bearer ${organizerToken}`);
    assert.equal(response.status, 200);
  });

  await t.test("returns 403 when the current database role is not allowed", async () => {
    const response = await request("/organizer", `Bearer ${validToken}`);
    assert.equal(response.status, 403);
  });
});
