import assert from "node:assert/strict";
import test from "node:test";
import { FnosClient } from "../src/fnosClient.js";

const config = {
  nasHost: "192.168.1.2",
  nasPort: "5666",
  username: "tester",
  password: "password",
  deviceId: "device-1"
};

const session = {
  token: "short-token",
  longToken: "long-token",
  secret: btoa("test-secret"),
  endpoint: "192.168.1.2:5666",
  username: "tester",
  deviceId: "device-1"
};

test("restores a matching short-token session without password login", async () => {
  const client = new FnosClient(config);
  let loginCalls = 0;
  client.login = async () => { loginCalls += 1; };
  client.request = async (req) => {
    assert.equal(req, "user.authToken");
    return { errno: 0 };
  };

  const result = await client.authenticate(session);

  assert.equal(result.method, "token");
  assert.equal(loginCalls, 0);
});

test("refreshes an expired short token with the long token", async () => {
  const client = new FnosClient(config);
  const requests = [];
  client.login = async () => { throw new Error("password login must not run"); };
  client.request = async (req) => {
    requests.push(req);
    return req === "user.authToken"
      ? { errno: 135168 }
      : { errno: 0, token: "refreshed-token" };
  };

  const result = await client.authenticate(session);

  assert.equal(result.method, "longToken");
  assert.deepEqual(requests, ["user.authToken", "user.tokenLogin"]);
  assert.equal(result.session.token, "refreshed-token");
});

test("falls back to password only after the server rejects stored tokens", async () => {
  const client = new FnosClient(config);
  let loginCalls = 0;
  client.request = async () => ({ errno: 135168 });
  client.login = async () => {
    loginCalls += 1;
    client.secret = btoa("new-secret");
    client.authToken = "new-token";
  };

  const result = await client.authenticate(session);

  assert.equal(result.method, "password");
  assert.equal(loginCalls, 1);
  assert.equal(result.session.token, "new-token");
});

test("does not turn a network error into a new password login", async () => {
  const client = new FnosClient(config);
  let loginCalls = 0;
  client.request = async () => { throw new Error("network timeout"); };
  client.login = async () => { loginCalls += 1; };

  await assert.rejects(client.authenticate(session), /network timeout/);
  assert.equal(loginCalls, 0);
});
