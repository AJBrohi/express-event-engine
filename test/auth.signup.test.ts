import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import { compare } from "bcrypt-ts";
import app from "../src/app";
import { authRepository } from "../src/module/auth/auth.repository";

let server: Server;
let baseUrl: string;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address();
  assert(address && typeof address !== "string");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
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

const queryResult = (
  row: Record<string, unknown>,
) => ({
  command: "INSERT",
  rowCount: 1,
  oid: 0,
  fields: [],
  rows: [row],
});

test("POST /api/v1/auth/signup", async (t) => {
  await t.test("creates an organizer and never returns the password", async () => {
    let passwordHash = "";

    await withRepositoryStub(
      async (name, email, hashedPassword, role) => {
        passwordHash = hashedPassword;
        return queryResult({
          id: 1,
          name,
          email,
          role,
          created_at: "2026-11-15T09:00:00.000Z",
          updated_at: "2026-11-15T09:00:00.000Z",
        });
      },
      async () => {
        const response = await postSignup({
          name: "Sarah Connor",
          email: "SARAH@EVENTHIVE.COM",
          password: "securePassword123",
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
        assert.notEqual(passwordHash, "securePassword123");
        assert.equal(await compare("securePassword123", passwordHash), true);
      },
    );
  });

  await t.test("defaults an omitted role to attendee", async () => {
    await withRepositoryStub(
      async (name, email, _hashedPassword, role) =>
        queryResult({
          id: 2,
          name,
          email,
          role,
          created_at: "2026-11-15T09:00:00.000Z",
          updated_at: "2026-11-15T09:00:00.000Z",
        }),
      async () => {
        const response = await postSignup({
          name: "Sarah Connor",
          email: "sarah@example.com",
          password: "securePassword123",
        });

        assert.equal(response.status, 201);
        const body = await response.json();
        assert.equal(body.data.role, "attendee");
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
          password: "securePassword123",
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
            password: "securePassword123",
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
