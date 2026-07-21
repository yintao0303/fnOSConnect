function apiUrl(baseUrl, path) {
  const base = new URL(baseUrl);
  base.pathname = base.pathname.replace(/\/+$/, "");
  return new URL(path, base.origin).toString();
}

function requestTimeout(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { controller, timer };
}

async function qbitFetch(url, options = {}) {
  const { controller, timer } = requestTimeout(options.timeout || 7000);
  try {
    const response = await fetch(url, {
      ...options,
      credentials: "include",
      signal: controller.signal
    });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

export class QbitClient {
  constructor({ baseUrl, username, password }) {
    this.baseUrl = baseUrl;
    this.username = username;
    this.password = password;
  }

  async login() {
    if (!this.baseUrl) throw new Error("未设置 qBittorrent 地址");
    if (!this.username || !this.password) throw new Error("未设置 qBittorrent 账号");
    const response = await qbitFetch(apiUrl(this.baseUrl, "/api/v2/auth/login"), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: new URLSearchParams({
        username: this.username,
        password: this.password
      }).toString()
    });
    const text = await response.text();
    if (!response.ok || (response.status !== 204 && !/^Ok\.?$/i.test(text.trim()))) {
      throw new Error("qBittorrent 登录失败");
    }
  }

  async getTransferInfo() {
    const response = await qbitFetch(apiUrl(this.baseUrl, "/api/v2/transfer/info"));
    if (!response.ok) throw new Error("读取 qBittorrent 速度失败");
    return response.json();
  }

  async getTorrents({ downloadingOnly = false } = {}) {
    const params = new URLSearchParams();
    if (downloadingOnly) params.set("filter", "downloading");
    const url = `${apiUrl(this.baseUrl, "/api/v2/torrents/info")}?${params.toString()}`;
    const response = await qbitFetch(url);
    if (!response.ok) throw new Error("读取 qBittorrent 任务失败");
    return response.json();
  }

  async getSummary(options = {}) {
    await this.login();
    const [transfer, allTorrents] = await Promise.all([
      this.getTransferInfo(),
      this.getTorrents({ downloadingOnly: false })
    ]);
    const list = Array.isArray(allTorrents) ? allTorrents : [];
    const torrents = options.downloadingOnly
      ? list.filter((torrent) => String(torrent.state || "").toLowerCase().includes("down"))
      : list;
    return { transfer, torrents, allTorrents: list };
  }
}
