import assert from "node:assert/strict";
import { once } from "node:events";
import { hash } from "bcrypt-ts";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import app from "../src/app";
import config from "../src/config";
import { authRepository } from "../src/module/auth/auth.repository";

const testSecret = "auth-login-test-secret";
const password = "securePassword123";

let server: Server;
let baseUrl: string;
let originalFindUserQuery: typeof authRepository.findUserQuery;
let originalJwtSecret: string;
let originalJwtExpiresIn: string;
let passwordHash: string;
let lastSearchedEmail: string | undefined;

const queryResult = (rows: Record<string, unknown>[]) => ({
  command: "SELECT",
  rowCount: rows.length,
  oid: 0,
  fields: [],
  rows,
});

const postLogin = (body: unknown) =>
  fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

before(async () => {
  originalJwtSecret = config.jwt_secret;
  originalJwtExpiresIn = config.jwt_expires_in;
  config.jwt_secret = testSecret;
  config.jwt_expires_in = "2h";
  passwordHash = await hash(password, 10);

  originalFindUserQuery = authRepository.findUserQuery;
  authRepository.findUserQuery = async (email) => {
    lastSearchedEmail = email;
    return queryResult(
      email === "sarah@example.com"
        ? [
            {
              id: 7,
              name: "Sarah Connor",
              email,
              password: passwordHash,
              role: "organizer",
            },
          ]
        : [],
    );
  };

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  authRepository.findUserQuery = originalFindUserQuery;
  config.jwt_secret = originalJwtSecret;
  config.jwt_expires_in = originalJwtExpiresIn;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("POST /api/v1/auth/login", async (t) => {
  await t.test("returns a JWT and public user fields", async () => {
    const response = await postLogin({
      email: "SARAH@EXAMPLE.COM",
      password,
    });

    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      success: boolean;
      message: string;
      data: {
        token: string;
        user: Record<string, unknown>;
      };
    };

    assert.equal(body.success, true);
    assert.equal(body.message, "Login successful");
    assert.equal(lastSearchedEmail, "sarah@example.com");
    assert.deepEqual(body.data.user, {
      id: 7,
      name: "Sarah Connor",
      email: "sarah@example.com",
      role: "organizer",
    });
    assert.equal("password" in body.data.user, false);

    const decoded = jwt.verify(body.data.token, testSecret, {
      algorithms: ["HS256"],
    });
    assert.notEqual(typeof decoded, "string");
    if (typeof decoded === "string") {
      assert.fail("Expected a JWT object payload");
    }

    assert.equal(decoded.id, 7);
    assert.equal(decoded.role, "organizer");
    assert.equal(typeof decoded.iat, "number");
    assert.equal(typeof decoded.exp, "number");
    assert.equal(decoded.exp! - decoded.iat!, 2 * 60 * 60);
  });

  await t.test("uses the same 401 response for unknown email and wrong password", async () => {
    const unknownEmail = await postLogin({
      email: "unknown@example.com",
      password,
    });
    const wrongPassword = await postLogin({
      email: "sarah@example.com",
      password: "incorrectPassword",
    });

    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPassword.status, 401);
    const unknownBody = await unknownEmail.json();
    assert.deepEqual(await wrongPassword.json(), unknownBody);
    assert.deepEqual(unknownBody, {
      success: false,
      message: "Invalid email or password",
    });
  });

  await t.test("rejects invalid login input with 400", async () => {
    const response = await postLogin({
      email: "not-an-email",
      password: "",
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.message, "Validation Error");
  });
});
