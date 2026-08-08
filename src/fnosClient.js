import forge from "node-forge";
import { buildEndpoint } from "./config.js";

const textEncoder = new TextEncoder();

function base64FromBytes(bytes) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function bytesFromBase64(value) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function toBinary(bytes) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return binary;
}

function fromBinary(binary) {
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function generateReqid() {
  const timestamp = Date.now().toString();
  const random = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  return `${timestamp}${random}`;
}

function normalizeEndpoint(endpoint) {
  const trimmed = endpoint.trim().replace(/\s*:\s*/g, ":").replace(/\/+$/, "");
  if (trimmed.startsWith("ws://") || trimmed.startsWith("wss://")) {
    return [`${trimmed}/websocket?type=main`];
  }
  if (trimmed.startsWith("http://")) {
    return [`ws://${trimmed.slice(7)}/websocket?type=main`];
  }
  if (trimmed.startsWith("https://")) {
    return [`wss://${trimmed.slice(8)}/websocket?type=main`];
  }
  // fnOS commonly uses plain WS on the LAN, while FRP and other HTTPS
  // reverse proxies expose a public domain through WSS. Prefer WSS for a
  // domain to avoid a needless timeout, but keep the other transport as a
  // fallback so local domains and unusual proxy setups still work.
  let hostname = "";
  try {
    hostname = new URL(`http://${trimmed}`).hostname.toLowerCase();
  } catch {
    // Keep the LAN-friendly WS-first order when the endpoint is malformed.
  }
  const looksLikePublicDomain = /[a-z]/i.test(hostname)
    && hostname.includes(".")
    && !hostname.endsWith(".local");
  const protocols = looksLikePublicDomain ? ["wss", "ws"] : ["ws", "wss"];
  return protocols.map((protocol) => `${protocol}://${trimmed}/websocket?type=main`);
}

function endpointAuthority(endpoint = "") {
  const trimmed = String(endpoint).trim().replace(/\s*:\s*/g, ":").replace(/\/+$/, "");
  if (!trimmed) return "";
  const httpValue = trimmed.replace(/^ws:/i, "http:").replace(/^wss:/i, "https:");
  try {
    const parsed = new URL(/^https?:\/\//i.test(httpValue) ? httpValue : `http://${httpValue}`);
    const port = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
    return `${parsed.hostname.toLowerCase()}:${port}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

function timeout(ms, label) {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`${label}超时`)), ms);
  });
}

function normalizePublicKey(publicKey) {
  if (publicKey.includes("BEGIN PUBLIC KEY")) {
    return publicKey;
  }
  return `-----BEGIN PUBLIC KEY-----\n${publicKey.match(/.{1,64}/g).join("\n")}\n-----END PUBLIC KEY-----`;
}

export class TwoFactorRequiredError extends Error {
  constructor(challenge) {
    super("需要两步验证，请在插件弹窗输入 6 位验证码");
    this.name = "TwoFactorRequiredError";
    this.challenge = challenge;
  }
}

export class FnosAuthenticationError extends Error {
  constructor(message = "用户名或密码错误") {
    super(message);
    this.name = "FnosAuthenticationError";
  }
}

class AuthSessionRejectedError extends Error {
  constructor(message = "Token 会话已失效") {
    super(message);
    this.name = "AuthSessionRejectedError";
  }
}

function responseErrorMessage(response, fallback) {
  return response?.msg || response?.errmsg || response?.error || fallback;
}

function responseFailed(response) {
  const errno = Number(response?.errno);
  return (Number.isFinite(errno) && errno !== 0)
    || response?.result === "fail"
    || response?.success === false;
}

export class FnosClient {
  constructor({ endpoint, username, password, deviceId }) {
    this.endpoint = buildEndpoint(arguments[0]) || endpoint;
    this.username = username;
    this.password = password;
    this.deviceId = deviceId || crypto.randomUUID();
    this.deviceType = "Browser";
    this.deviceName = "Chrome Extension";
    this.ws = null;
    this.publicKey = null;
    this.sessionId = null;
    this.aesKey = null;
    this.iv = null;
    this.secret = null;
    this.pending = new Map();
    this.loginReqid = null;
    this.twoFactorChallenge = null;
    this.authToken = "";
    this.longToken = "";
  }

  async connect() {
    const urls = normalizeEndpoint(this.endpoint);
    let lastError = null;
    for (const url of urls) {
      try {
        await this.openSocket(url);
        return;
      } catch (error) {
        lastError = error;
        this.ws?.close();
        this.ws = null;
      }
    }
    throw lastError || new Error("WebSocket 连接失败");
  }

  async openSocket(url) {
    this.ws = new WebSocket(url);
    this.ws.addEventListener("message", (event) => this.handleMessage(event.data));

    await Promise.race([
      new Promise((resolve, reject) => {
        this.ws.addEventListener("open", resolve, { once: true });
        this.ws.addEventListener("error", () => {
          const secure = url.startsWith("wss://");
          const guidance = secure
            ? "请检查 HTTPS 证书、端口及反代的 WebSocket 转发"
            : "请检查 NAS 地址、端口及局域网连通性";
          reject(new Error(`${secure ? "WSS" : "WS"} 连接失败：${url}；${guidance}`));
        }, { once: true });
      }),
      timeout(5000, "连接")
    ]);

    await this.sendRaw({ reqid: generateReqid(), req: "util.crypto.getRSAPub" });
    await Promise.race([
      new Promise((resolve, reject) => {
        const started = Date.now();
        const timer = setInterval(() => {
          if (this.publicKey && this.sessionId) {
            clearInterval(timer);
            resolve();
          } else if (Date.now() - started > 5000) {
            clearInterval(timer);
            reject(new Error("获取飞牛加密参数失败"));
          }
        }, 50);
      }),
      timeout(5200, "初始化")
    ]);
  }

  async login() {
    const payload = {
      reqid: generateReqid(),
      user: this.username,
      password: this.password,
      stay: true,
      deviceType: "Browser",
      deviceName: this.deviceName,
      did: this.deviceId,
      req: "user.login",
      si: this.sessionId
    };
    this.loginReqid = payload.reqid;
    const response = await this.waitFor(payload.reqid, () => this.sendRaw(this.encryptAuthPayload(payload)), 10000);
    if (response?.isTwofaEnforced && !response?.isBindTwofaSecret) {
      throw new Error("此账号需要先在 fnOS 官方网页完成两步验证绑定");
    }
    if (response?.twofaRequired || (response?.isBindTwofaSecret && !response?.isTrustedDevice)) {
      if (!response?.accessToken) {
        throw new Error(response?.msg || response?.errmsg || "fnOS 未返回两步验证凭据");
      }
      this.twoFactorChallenge = response;
      throw new TwoFactorRequiredError(response);
    }
    if (!response?.secret) {
      throw new FnosAuthenticationError(response?.msg || response?.errmsg || "用户名或密码错误");
    }
    this.completeAuthentication(response);
    this.updateAuthTokens(response);
    return response;
  }

  async authenticate(authSession = null) {
    if (this.canRestoreAuthSession(authSession)) {
      try {
        return await this.restoreAuthSession(authSession);
      } catch (error) {
        if (!(error instanceof AuthSessionRejectedError)) throw error;
      }
    }
    await this.login();
    return { method: "password", session: this.getAuthSession() };
  }

  canRestoreAuthSession(authSession) {
    if (!authSession?.token || !authSession?.secret) return false;
    return endpointAuthority(authSession.endpoint) === endpointAuthority(this.endpoint)
      && authSession.username === this.username
      && authSession.deviceId === this.deviceId;
  }

  async restoreAuthSession(authSession) {
    this.secret = authSession.secret;
    this.authToken = authSession.token;
    this.longToken = authSession.longToken || "";

    const response = await this.request("user.authToken", {
      main: true,
      token: this.authToken,
      si: this.sessionId
    });
    if (Number(response?.errno) === 135168) {
      if (!this.longToken) throw new AuthSessionRejectedError();
      const refreshed = await this.request("user.tokenLogin", {
        deviceType: this.deviceType,
        deviceName: this.deviceName,
        did: this.deviceId,
        si: this.sessionId,
        token: this.longToken
      });
      if (responseFailed(refreshed) || !refreshed?.token) {
        throw new AuthSessionRejectedError(responseErrorMessage(refreshed, "Token 会话已失效"));
      }
      this.updateAuthTokens(refreshed);
      return { method: "longToken", response: refreshed, session: this.getAuthSession() };
    }
    if (responseFailed(response)) {
      throw new AuthSessionRejectedError(responseErrorMessage(response, "Token 会话已失效"));
    }
    this.updateAuthTokens(response);
    return { method: "token", response, session: this.getAuthSession() };
  }

  async verifyTwoFactor(code, { trustDevice = false } = {}) {
    const challenge = this.twoFactorChallenge;
    if (!challenge?.accessToken) {
      throw new Error("两步验证请求已失效，请重新登录");
    }
    const payload = {
      reqid: generateReqid(),
      code: String(code || "").trim(),
      isTrustedDevice: Boolean(trustDevice),
      accessToken: challenge.accessToken,
      stay: 1,
      deviceType: this.deviceType,
      deviceName: this.deviceName,
      did: this.deviceId,
      req: "user.2fa.loginVerify",
      si: this.sessionId
    };
    const response = await this.waitFor(payload.reqid, () => this.sendRaw(this.encryptAuthPayload(payload)), 10000);
    if (!response?.secret) {
      throw new Error(response?.msg || response?.errmsg || "验证码错误或已过期");
    }
    this.completeAuthentication(response);
    this.updateAuthTokens(response);
    this.twoFactorChallenge = null;
    return response;
  }

  completeAuthentication(response) {
    this.secret = this.decryptLoginSecret(response.secret);
    if (!this.secret) {
      throw new Error("登录成功但 secret 解密失败");
    }
  }

  updateAuthTokens(response) {
    this.authToken = response?.token || this.authToken;
    this.longToken = response?.longToken || this.longToken;
  }

  getAuthSession() {
    if (!this.authToken || !this.secret) return null;
    return {
      token: this.authToken,
      longToken: this.longToken,
      secret: this.secret,
      endpoint: this.endpoint,
      username: this.username,
      deviceId: this.deviceId
    };
  }

  isAuthenticated() {
    return this.ws?.readyState === WebSocket.OPEN && Boolean(this.secret);
  }

  async getDashboard() {
    const [general, storage, network, cpu, mem, disk, gpu, uptime, dockerStats] = await Promise.allSettled([
      this.request("appcgi.resmon.gen", { item: ["storeSpeed", "netSpeed", "cpuBusy", "memPercent", "cpuTemperature"] }),
      this.request("stor.getUserStorage", { spaceInfo: true, storInfo: true, quotaInfo: false }),
      this.request("appcgi.resmon.net", {}),
      this.request("appcgi.resmon.cpu", {}),
      this.request("appcgi.resmon.mem", {}),
      this.request("appcgi.resmon.disk", {}),
      this.request("appcgi.resmon.gpu", {}),
      this.request("appcgi.sysinfo.getUptime", {}),
      this.request("appcgi.dockermgr.stats", {})
    ]);
    return {
      general: general.status === "fulfilled" ? general.value : null,
      storage: storage.status === "fulfilled" ? storage.value : null,
      network: network.status === "fulfilled" ? network.value : null,
      cpu: cpu.status === "fulfilled" ? cpu.value : null,
      mem: mem.status === "fulfilled" ? mem.value : null,
      disk: disk.status === "fulfilled" ? disk.value : null,
      gpu: gpu.status === "fulfilled" ? gpu.value : null,
      uptime: uptime.status === "fulfilled" ? uptime.value : null,
      dockerStats: dockerStats.status === "fulfilled" ? dockerStats.value : null
    };
  }

  async getStorageDetails() {
    const [storageGeneral, diskList] = await Promise.allSettled([
      this.request("stor.general", {}),
      this.request("stor.listDisk", {})
    ]);
    const diskListValue = diskList.status === "fulfilled" ? diskList.value : null;
    const diskItems = diskListValue?.disk
      || diskListValue?.disks
      || diskListValue?.array
      || diskListValue?.data?.disk
      || diskListValue?.data?.disks
      || diskListValue?.data?.array
      || diskListValue?.rsp?.disk
      || diskListValue?.rsp?.disks
      || diskListValue?.rsp?.array
      || diskListValue?.rsp
      || [];
    const diskNames = (Array.isArray(diskItems) ? diskItems : [])
      .map((item) => String(item?.name || item?.disk || item?.device || "").trim())
      .filter(Boolean);
    // fnOS derives the visible health state from each disk's detailed SMART
    // result. The top-level smart_status.passed flag alone can still be true
    // when critical attributes (for example reallocated sectors) need a warning.
    const diskSmart = await Promise.all([...new Set(diskNames)].map(async (disk) => {
      try {
        // Match the official UI and never wake a sleeping disk for the popup.
        const response = await this.request("stor.diskSmart", { disk, wakeup: false });
        return { disk, response };
      } catch {
        return { disk, response: null };
      }
    }));
    return {
      storageGeneral: storageGeneral.status === "fulfilled" ? storageGeneral.value : null,
      diskList: diskListValue,
      diskSmart
    };
  }

  async getDockerContainers() {
    return this.request("appcgi.dockermgr.containerList", { all: true });
  }

  async getDockerStats() {
    return this.request("appcgi.dockermgr.stats", {});
  }

  async request(req, payload = {}) {
    const reqid = generateReqid();
    const body = { ...payload, req, reqid };
    const json = JSON.stringify(body);
    const signature = await this.sign(json);
    return this.waitFor(reqid, () => this.ws.send(signature + json), 10000);
  }

  waitFor(reqid, send, ms) {
    const promise = new Promise((resolve, reject) => {
      this.pending.set(reqid, { resolve, reject });
      send();
    });
    return Promise.race([
      promise,
      timeout(ms, "请求").finally(() => this.pending.delete(reqid))
    ]);
  }

  async sendRaw(message) {
    this.ws.send(JSON.stringify(message));
  }

  handleMessage(message) {
    let data;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    if (data.pub && data.si) {
      this.publicKey = data.pub;
      this.sessionId = data.si;
      this.sendRaw({ reqid: generateReqid(), req: "appcgi.sysinfo.getHostName" });
      return;
    }
    if (data.res === "pong") {
      return;
    }
    if (data.reqid && this.pending.has(data.reqid)) {
      const pending = this.pending.get(data.reqid);
      this.pending.delete(data.reqid);
      pending.resolve(data);
    }
  }

  encryptAuthPayload(payload) {
    this.aesKey = randomBytes(32);
    this.iv = randomBytes(16);

    const publicKey = forge.pki.publicKeyFromPem(normalizePublicKey(this.publicKey));
    const encryptedKey = publicKey.encrypt(toBinary(this.aesKey), "RSAES-PKCS1-V1_5");

    const cipher = forge.cipher.createCipher("AES-CBC", toBinary(this.aesKey));
    cipher.start({ iv: toBinary(this.iv) });
    cipher.update(forge.util.createBuffer(JSON.stringify(payload)));
    cipher.finish();

    return {
      req: "encrypted",
      iv: base64FromBytes(this.iv),
      rsa: btoa(encryptedKey),
      aes: btoa(cipher.output.getBytes())
    };
  }

  decryptLoginSecret(encryptedSecret) {
    const decipher = forge.cipher.createDecipher("AES-CBC", toBinary(this.aesKey));
    decipher.start({ iv: toBinary(this.iv) });
    decipher.update(forge.util.createBuffer(toBinary(bytesFromBase64(encryptedSecret))));
    const ok = decipher.finish();
    if (!ok) return "";
    return base64FromBytes(fromBinary(decipher.output.getBytes()));
  }

  async sign(json) {
    const key = await crypto.subtle.importKey(
      "raw",
      bytesFromBase64(this.secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const signature = await crypto.subtle.sign("HMAC", key, textEncoder.encode(json));
    return base64FromBytes(new Uint8Array(signature));
  }

  close() {
    this.ws?.close();
  }
}
