import assert from "node:assert/strict";
import test from "node:test";
import { FnosAuthenticationError, FnosClient } from "../src/fnosClient.js";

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

test("prefers WSS for an HTTPS reverse-proxy domain", async () => {
  const client = new FnosClient({
    ...config,
    nasHost: "nas.example.com",
    nasPort: "8443"
  });
  const attempts = [];
  client.openSocket = async (url) => { attempts.push(url); };

  await client.connect();

  assert.deepEqual(attempts, [
    "wss://nas.example.com:8443/websocket?type=main"
  ]);
});

test("keeps WSS-to-WS fallback for a domain without TLS", async () => {
  const client = new FnosClient({
    ...config,
    nasHost: "nas.example.com",
    nasPort: "8080"
  });
  const attempts = [];
  client.openSocket = async (url) => {
    attempts.push(url);
    if (url.startsWith("wss://")) throw new Error("TLS unavailable");
  };

  await client.connect();

  assert.deepEqual(attempts, [
    "wss://nas.example.com:8080/websocket?type=main",
    "ws://nas.example.com:8080/websocket?type=main"
  ]);
});

test("keeps WS first for a LAN address", async () => {
  const client = new FnosClient(config);
  const attempts = [];
  client.openSocket = async (url) => { attempts.push(url); };

  await client.connect();

  assert.deepEqual(attempts, [
    "ws://192.168.1.2:5666/websocket?type=main"
  ]);
});

test("respects an explicitly secure endpoint without trying plain WS", async () => {
  const client = new FnosClient({
    endpoint: "https://nas.example.com:8443",
    username: "tester",
    password: "password",
    deviceId: "device-1"
  });
  const attempts = [];
  client.openSocket = async (url) => { attempts.push(url); };

  await client.connect();

  assert.deepEqual(attempts, [
    "wss://nas.example.com:8443/websocket?type=main"
  ]);
});

test("maps a selected HTTPS external URL directly to WSS", async () => {
  const client = new FnosClient({
    ...config,
    nasUrl: "http://192.168.1.2:5666",
    accessSwitchEnabled: true,
    accessMode: "external",
    internalUrl: "http://192.168.1.2:5666",
    externalUrl: "https://nas.example.com:8443"
  });
  const attempts = [];
  client.openSocket = async (url) => { attempts.push(url); };

  await client.connect();

  assert.deepEqual(attempts, [
    "wss://nas.example.com:8443/websocket?type=main"
  ]);
});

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

test("restores a legacy session after its LAN endpoint becomes a full URL", async () => {
  const client = new FnosClient({
    ...config,
    nasUrl: "http://192.168.1.2:5666"
  });
  let loginCalls = 0;
  client.login = async () => { loginCalls += 1; };
  client.request = async () => ({ errno: 0 });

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

test("reports a rejected password as an authentication error", async () => {
  const client = new FnosClient(config);
  client.sessionId = "session-1";
  client.encryptAuthPayload = (payload) => payload;
  client.waitFor = async () => ({ errno: 1, msg: "用户名或密码错误" });

  await assert.rejects(client.login(), FnosAuthenticationError);
});

test("reads detailed SMART health without waking sleeping disks", async () => {
  const client = new FnosClient(config);
  const calls = [];
  client.request = async (req, payload) => {
    calls.push([req, payload]);
    if (req === "stor.listDisk") return { disk: [{ name: "sda" }, { name: "sdb" }] };
    if (req === "stor.diskSmart") return { smartData: { smart_status: { passed: true } } };
    return { array: [] };
  };

  await client.getStorageDetails();

  assert.deepEqual(calls, [
    ["stor.general", {}],
    ["stor.listDisk", {}],
    ["stor.diskSmart", { disk: "sda", wakeup: false }],
    ["stor.diskSmart", { disk: "sdb", wakeup: false }]
  ]);
});
