import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import { compare, hash } from "bcrypt-ts";
import jwt, { type SignOptions } from "jsonwebtoken";
import app from "../src/app";
import config from "../src/config";
import { appError } from "../src/middleware/errorHandler";
import auth from "../src/middleware/auth";
import { authRepository } from "../src/module/auth/auth.repository";
import { USER_ROLE } from "../src/types";

const testSecret = "auth-test-secret";
const password = "securePassword123";

const queryResult = (
  command: string,
  rows: Record<string, unknown>[],
) => ({
  command,
  rowCount: rows.length,
  oid: 0,
  fields: [],
  rows,
});

const startServer = async (application: express.Express) => {
  const server = application.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");

  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
};

const closeServer = (server: Server) =>
  new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });

test("POST /api/v1/auth/signup", async (t) => {
  let server: Server;
  let baseUrl: string;

  t.before(async () => {
    ({ server, baseUrl } = await startServer(app));
  });
  t.after(async () => {
    await closeServer(server);
  });

  const postSignup = (body: unknown) =>
    fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const withRepositoryStub = async (
    stub: typeof authRepository.signUpQueries,
    run: () => Promise<void>,
  ) => {
    const original = authRepository.signUpQueries;
    authRepository.signUpQueries = stub;

    try {
      await run();
    } finally {
      authRepository.signUpQueries = original;
    }
  };

  await t.test("creates an organizer and never returns the password", async () => {
    let passwordHash = "";
    await withRepositoryStub(
      async (name, email, hashedPassword, role) => {
        passwordHash = hashedPassword;
        return queryResult("INSERT", [{
          id: 1,
          name,
          email,
          role,
          created_at: "2026-11-15T09:00:00.000Z",
          updated_at: "2026-11-15T09:00:00.000Z",
        }]);
      },
      async () => {
        const response = await postSignup({
          name: "Sarah Connor",
          email: "SARAH@EVENTHIVE.COM",
          password,
          role: "organizer",
        });

        assert.equal(response.status, 201);
        assert.deepEqual(await response.json(), {
          success: true,
          message: "User registered successfully",
          data: {
            id: 1,
            name: "Sarah Connor",
            email: "sarah@eventhive.com",
            role: "organizer",
            created_at: "2026-11-15T09:00:00.000Z",
            updated_at: "2026-11-15T09:00:00.000Z",
          },
        });
        assert.notEqual(passwordHash, password);
        assert.equal(await compare(password, passwordHash), true);
      },
    );
  });

  await t.test("defaults an omitted role to attendee", async () => {
    await withRepositoryStub(
      async (name, email, _hashedPassword, role) =>
        queryResult("INSERT", [{
          id: 2,
          name,
          email,
          role,
          created_at: "2026-11-15T09:00:00.000Z",
          updated_at: "2026-11-15T09:00:00.000Z",
        }]),
      async () => {
        const response = await postSignup({
          name: "Sarah Connor",
          email: "sarah@example.com",
          password,
        });

        assert.equal(response.status, 201);
        assert.equal((await response.json()).data.role, "attendee");
      },
    );
  });

  await t.test("rejects invalid signup input with 400", async () => {
    const response = await postSignup({
      name: "",
      email: "not-an-email",
      password: "",
      role: "admin",
    });

    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.message, "Validation Error");
    assert.ok(Array.isArray(body.errors));
    assert.ok(body.errors.some((issue: { field: string }) => issue.field === "email"));
    assert.ok(body.errors.some((issue: { field: string }) => issue.field === "role"));
  });

  await t.test("returns 409 when the email is already registered", async () => {
    await withRepositoryStub(
      async () => {
        throw Object.assign(new Error("unique violation"), { code: "23505" });
      },
      async () => {
        const response = await postSignup({
          name: "Sarah Connor",
          email: "sarah@example.com",
          password,
        });

        assert.equal(response.status, 409);
        assert.deepEqual(await response.json(), {
          success: false,
          message: "Email already registered",
        });
      },
    );
  });

  await t.test("hides unexpected database errors", async () => {
    const originalConsoleError = console.error;
    console.error = () => {};

    try {
      await withRepositoryStub(
        async () => {
          throw new Error("database detail");
        },
        async () => {
          const response = await postSignup({
            name: "Sarah Connor",
            email: "sarah@example.com",
            password,
          });

          assert.equal(response.status, 500);
          assert.deepEqual(await response.json(), {
            success: false,
            message: "Internal Server Error",
          });
        },
      );
    } finally {
      console.error = originalConsoleError;
    }
  });
});

test("POST /api/v1/auth/login", async (t) => {
  let server: Server;
  let baseUrl: string;
  let passwordHash: string;
  let lastSearchedEmail: string | undefined;
  const originalFindUserQuery = authRepository.findUserQuery;
  const originalJwtSecret = config.jwt_secret;
  const originalJwtExpiresIn = config.jwt_expires_in;

  t.before(async () => {
    config.jwt_secret = testSecret;
    config.jwt_expires_in = "2h";
    passwordHash = await hash(password, 10);
    authRepository.findUserQuery = async (email) => {
      lastSearchedEmail = email;
      return queryResult(
        "SELECT",
        email === "sarah@example.com"
          ? [{
              id: 7,
              name: "Sarah Connor",
              email,
              password: passwordHash,
              role: "organizer",
            }]
          : [],
      );
    };
    ({ server, baseUrl } = await startServer(app));
  });
  t.after(async () => {
    authRepository.findUserQuery = originalFindUserQuery;
    config.jwt_secret = originalJwtSecret;
    config.jwt_expires_in = originalJwtExpiresIn;
    await closeServer(server);
  });

  const postLogin = (body: unknown) =>
    fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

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

test("authentication middleware", async (t) => {
  const middlewareApp = express();
  middlewareApp.get("/protected", auth(), (req, res) => {
    res.status(200).json({ user: req.user });
  });
  middlewareApp.get("/organizer", auth(USER_ROLE.organizer), (_req, res) => {
    res.sendStatus(200);
  });
  middlewareApp.use(appError);

  let server: Server;
  let baseUrl: string;
  const originalFindUserByID = authRepository.findUserByID;
  const originalJwtSecret = config.jwt_secret;

  t.before(async () => {
    config.jwt_secret = testSecret;
    authRepository.findUserByID = async (id) =>
      queryResult("SELECT", [{
        id,
        role: id === 2 ? USER_ROLE.organizer : USER_ROLE.attendee,
      }]);
    ({ server, baseUrl } = await startServer(middlewareApp));
  });
  t.after(async () => {
    authRepository.findUserByID = originalFindUserByID;
    config.jwt_secret = originalJwtSecret;
    await closeServer(server);
  });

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

  await t.test("accepts Bearer and raw token headers", async () => {
    const validToken = createToken({ id: 1, role: USER_ROLE.attendee });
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

  await t.test("allows an authenticated user with the required role", async () => {
    const organizerToken = createToken({
      id: 2,
      role: USER_ROLE.organizer,
    });
    const response = await request("/organizer", `Bearer ${organizerToken}`);
    assert.equal(response.status, 200);
  });

  await t.test("returns 403 when the current database role is not allowed", async () => {
    const attendeeToken = createToken({
      id: 1,
      role: USER_ROLE.attendee,
    });
    const response = await request("/organizer", `Bearer ${attendeeToken}`);
    assert.equal(response.status, 403);
  });
});
