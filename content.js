(function () {
  const ROOT_ID = "fnos-service-capture-root";
  const WIDGET_VERSION = "2026-08-05-quick-add";
  const defaultConfig = {
    nasHost: "",
    nasPort: "5666",
    internalHost: "",
    internalPort: "",
    externalHost: "",
    externalPort: "",
    accessSwitchEnabled: false,
    darkMode: false,
    themeMode: "light",
    services: [],
    ignoredServiceOrigins: []
  };

  if (!/^https?:$/.test(window.location.protocol)) return;
  const existingRoot = document.getElementById(ROOT_ID);
  const hasCurrentWidget = existingRoot?.dataset.version === WIDGET_VERSION;
  if (!hasCurrentWidget) existingRoot?.remove();

  function normalizeHost(value) {
    const raw = (value || "").trim().replace(/\s*:\s*/g, ":").replace(/\/+$/, "");
    if (!raw) return "";
    const stripBrackets = (host) => host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
    const bare = stripBrackets(raw);
    if (!/^https?:\/\//.test(raw) && bare.includes(":")) {
      try {
        if (new URL(`http://[${bare}]`).hostname) return bare.toLowerCase();
      } catch {}
    }
    const withProtocol = /^https?:\/\//.test(raw) ? raw : `http://${raw}`;
    try {
      return stripBrackets(new URL(withProtocol).hostname).toLowerCase();
    } catch {
      return raw.toLowerCase();
    }
  }

  function normalizeServiceUrl(value) {
    try {
      const url = new URL(value);
      url.hash = "";
      if (url.pathname === "/") url.pathname = "";
      return url.toString();
    } catch {
      return "";
    }
  }

  function serviceOrigin(value) {
    try {
      return new URL(value).origin.toLowerCase();
    } catch {
      return "";
    }
  }

  function defaultServiceName() {
    const title = (document.title || "").split(/[-|·]/)[0]?.trim();
    if (title) return title.slice(0, 24);
    return window.location.hostname.split(".")[0] || "NAS 服务";
  }

  function currentServiceUrl() {
    return `${window.location.origin}${window.location.pathname === "/" ? "" : window.location.pathname}`;
  }

  function absoluteIconUrl(value = "") {
    try {
      return new URL(value, window.location.href).toString();
    } catch {
      return "";
    }
  }

  function serviceInitial(name = "") {
    return (name || window.location.hostname || "S").trim().slice(0, 1).toUpperCase();
  }

  function pageIconCandidates() {
    const selectors = [
      'link[rel~="icon"]',
      'link[rel="shortcut icon"]',
      'link[rel="apple-touch-icon"]',
      'link[rel="mask-icon"]'
    ];
    const links = selectors.flatMap((selector) => [...document.querySelectorAll(selector)]);
    const candidates = links
      .map((link) => absoluteIconUrl(link.getAttribute("href") || ""))
      .filter(Boolean);
    candidates.push(`${window.location.origin}/favicon.ico`);
    return [...new Set(candidates)];
  }

  function ensureImageLoads(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = resolve;
      image.onerror = reject;
      image.src = src;
    });
  }

  async function detectServiceIcon() {
    for (const iconUrl of pageIconCandidates()) {
      try {
        await ensureImageLoads(iconUrl);
        return iconUrl;
      } catch {
        // Try the next candidate.
      }
    }
    return "";
  }

  async function loadConfig() {
    return chrome.storage.local.get(defaultConfig);
  }

  async function saveService(service) {
    const config = await loadConfig();
    const services = Array.isArray(config.services) ? config.services : [];
    const nextOrigin = serviceOrigin(service.url);
    const exists = services.some((item) => serviceOrigin(item.url) === nextOrigin);
    if (exists) return { ok: false, message: "这个服务已经在个人导航里" };
    const iconData = service.iconData || await detectServiceIcon();
    await chrome.storage.local.set({
      services: [
        ...services,
        {
          name: service.name,
          url: service.url,
          iconKey: iconData ? "" : "server",
          iconData,
          source: service.source || ""
        }
      ]
    });
    return { ok: true, message: "已添加到个人导航" };
  }

  async function ignoreCurrentService() {
    const config = await loadConfig();
    const ignored = Array.isArray(config.ignoredServiceOrigins) ? config.ignoredServiceOrigins : [];
    const currentOrigin = window.location.origin.toLowerCase();
    if (!ignored.includes(currentOrigin)) {
      await chrome.storage.local.set({
        ignoredServiceOrigins: [...ignored, currentOrigin]
      });
    }
  }

  function isKnownNasSite(config) {
    const currentHost = window.location.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const knownHosts = [
      config.nasHost,
      ...(config.accessSwitchEnabled ? [config.internalHost, config.externalHost] : [])
    ].map((item) => normalizeHost(item)).filter(Boolean);
    return knownHosts.includes(currentHost);
  }

  function currentServiceExists(config) {
    const services = Array.isArray(config.services) ? config.services : [];
    const currentOrigin = window.location.origin.toLowerCase();
    return services.some((service) => serviceOrigin(service.url) === currentOrigin);
  }

  function currentServiceIgnored(config) {
    const ignored = Array.isArray(config.ignoredServiceOrigins) ? config.ignoredServiceOrigins : [];
    return ignored.includes(window.location.origin.toLowerCase());
  }

  function showQuickAddToast({ message, ok, iconData, name }) {
    const toastId = "fnosconnect-quick-add-toast";
    document.getElementById(toastId)?.remove();
    const host = document.createElement("div");
    host.id = toastId;
    document.documentElement.append(host);
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
          position: fixed;
          top: 18px;
          right: 18px;
          z-index: 2147483647;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", Arial, sans-serif;
        }
        .toast {
          display: grid;
          grid-template-columns: 38px minmax(0, 1fr);
          align-items: center;
          gap: 10px;
          width: min(310px, calc(100vw - 36px));
          padding: 10px 12px;
          border: 1px solid rgba(200, 209, 223, 0.82);
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.96);
          color: #172033;
          box-shadow: 0 12px 34px rgba(37, 54, 89, 0.18);
          backdrop-filter: blur(16px);
          animation: enter 160ms ease-out;
        }
        .icon {
          display: grid;
          place-items: center;
          width: 38px;
          height: 38px;
          overflow: hidden;
          border-radius: 10px;
          background: rgba(77, 142, 255, 0.12);
          color: #1d5fd7;
          font-size: 16px;
          font-weight: 700;
        }
        .icon img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        strong, span {
          display: block;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        strong {
          font-size: 12px;
          line-height: 17px;
        }
        span {
          margin-top: 2px;
          color: ${ok ? "#0f9f6e" : "#c7362f"};
          font-size: 11px;
          line-height: 16px;
        }
        @keyframes enter {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      </style>
      <div class="toast">
        <div class="icon"></div>
        <div><strong></strong><span></span></div>
      </div>
    `;
    const icon = shadow.querySelector(".icon");
    const title = shadow.querySelector("strong");
    const status = shadow.querySelector("span");
    title.textContent = name || defaultServiceName();
    status.textContent = message;
    if (iconData) {
      const image = document.createElement("img");
      image.src = iconData;
      image.alt = "";
      icon.append(image);
    } else {
      icon.textContent = serviceInitial(name);
    }
    setTimeout(() => host.remove(), 2600);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "FNOSCONNECT_ADD_CURRENT_PAGE") return false;
    (async () => {
      const config = await loadConfig();
      const name = defaultServiceName();
      const url = currentServiceUrl();
      const iconData = await detectServiceIcon();
      const result = await saveService({
        name,
        url,
        iconData,
        source: isKnownNasSite(config) ? "nas" : ""
      });
      showQuickAddToast({ ...result, iconData, name });
      sendResponse(result);
    })().catch((error) => {
      const result = { ok: false, message: error.message || "添加失败" };
      showQuickAddToast({ ...result, name: defaultServiceName() });
      sendResponse(result);
    });
    return true;
  });

  function createWidget(config) {
    const host = document.createElement("div");
    host.id = ROOT_ID;
    host.dataset.version = WIDGET_VERSION;
    document.documentElement.append(host);
    function syncTheme(configOrMode) {
      const mode = typeof configOrMode === "string" ? configOrMode : configOrMode?.themeMode;
      const resolvedMode = mode === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
        : mode;
      host.classList.toggle("dark", resolvedMode === "dark");
    }
    syncTheme(config);
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local" && (changes.themeMode || changes.darkMode)) {
        syncTheme(changes.themeMode?.newValue || (changes.darkMode?.newValue === true ? "dark" : "light"));
      }
    });
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      loadConfig().then((nextConfig) => syncTheme(nextConfig));
    });
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
          position: fixed;
          top: 88px;
          right: 18px;
          z-index: 2147483647;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", Arial, sans-serif;
          --fnos-surface: #ffffff;
          --fnos-panel: #ffffff;
          --fnos-field: #f6f8fc;
          --fnos-border: rgba(200, 209, 223, 0.72);
          --fnos-control: #ffffff;
          --fnos-control-hover: #f5f8ff;
          --fnos-text: #172033;
          --fnos-muted: #455168;
          --fnos-primary: #1d5fd7;
          --fnos-primary-container: #4d8eff;
          --fnos-on-primary-container: #ffffff;
          --fnos-success: #0f9f6e;
          --fnos-error: #c7362f;
          --fnos-shadow: 0 12px 34px rgba(37, 54, 89, 0.16);
          color: var(--fnos-text);
        }

        :host(.dark) {
          --fnos-surface: #2b2d30;
          --fnos-panel: #2b2d30;
          --fnos-field: #1e1f22;
          --fnos-border: rgba(111, 115, 122, 0.62);
          --fnos-control: #3c3f41;
          --fnos-control-hover: #4a4d50;
          --fnos-text: #dfe1e5;
          --fnos-muted: #c9cbd1;
          --fnos-primary: #6aa0ff;
          --fnos-primary-container: #3574f0;
          --fnos-on-primary-container: #ffffff;
          --fnos-success: #6aab73;
          --fnos-error: #ff8a80;
          --fnos-shadow: 0 14px 34px rgba(0, 0, 0, 0.32);
        }

        * {
          box-sizing: border-box;
        }

        button,
        input {
          font: inherit;
        }

        .fab {
          display: grid;
          place-items: center;
          width: 42px;
          height: 42px;
          border: 1px solid var(--fnos-border);
          border-radius: 14px;
          background: var(--fnos-surface);
          color: var(--fnos-primary);
          box-shadow: var(--fnos-shadow);
          cursor: pointer;
          backdrop-filter: blur(14px);
          transition: transform 140ms ease, border-color 140ms ease, background 140ms ease;
        }

        .fab:hover {
          border-color: var(--fnos-primary);
          transform: translateY(-1px);
        }

        .fab:active {
          transform: scale(0.97);
        }

        .fab svg {
          width: 24px;
          height: 19px;
        }

        .panel {
          position: absolute;
          top: 50px;
          right: 0;
          width: 300px;
          padding: 12px;
          border: 1px solid var(--fnos-border);
          border-radius: 12px;
          background: var(--fnos-panel);
          box-shadow: var(--fnos-shadow);
          backdrop-filter: blur(16px);
          opacity: 0;
          pointer-events: none;
          transform: translateY(-4px) scale(0.98);
          transform-origin: top right;
          transition: opacity 140ms ease, transform 140ms ease;
        }

        :host(.open) .panel {
          opacity: 1;
          pointer-events: auto;
          transform: translateY(0) scale(1);
        }

        .head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 8px;
        }

        .head strong {
          color: var(--fnos-text);
          font-size: 12px;
          line-height: 16px;
        }

        .close {
          width: 24px;
          height: 24px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: var(--fnos-muted);
          cursor: pointer;
          line-height: 1;
        }

        .close:hover {
          background: var(--fnos-field);
          color: var(--fnos-primary);
        }

        .service-preview {
          display: grid;
          grid-template-columns: 42px minmax(0, 1fr);
          align-items: center;
          gap: 10px;
          margin: 6px 0 10px;
          padding: 9px;
          border: 1px solid var(--fnos-border);
          border-radius: 10px;
          background: var(--fnos-field);
        }

        .icon-preview {
          display: grid;
          place-items: center;
          width: 42px;
          height: 42px;
          overflow: hidden;
          border: 1px solid var(--fnos-border);
          border-radius: 10px;
          background: var(--fnos-control);
          color: var(--fnos-primary);
          font-size: 16px;
          font-weight: 800;
        }

        .icon-preview img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .preview-copy {
          min-width: 0;
        }

        .preview-copy strong,
        .preview-copy span {
          display: block;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .preview-copy strong {
          color: var(--fnos-text);
          font-size: 12px;
          line-height: 16px;
        }

        .preview-copy span {
          margin-top: 3px;
          color: var(--fnos-muted);
          font-size: 10px;
          line-height: 13px;
        }

        .icon-note {
          margin-top: 5px;
          color: var(--fnos-muted);
          font-size: 10px;
          line-height: 13px;
        }

        label {
          display: grid;
          gap: 5px;
          margin-top: 9px;
          color: var(--fnos-muted);
          font-size: 11px;
          line-height: 14px;
          font-weight: 700;
        }

        input {
          width: 100%;
          min-height: 34px;
          border: 1px solid transparent;
          border-radius: 8px;
          padding: 8px 9px;
          background: var(--fnos-field);
          color: var(--fnos-text);
          outline: none;
        }

        input:focus {
          border-color: var(--fnos-primary);
          box-shadow: 0 0 0 2px rgba(29, 95, 215, 0.14);
        }

        .actions {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 12px;
        }

        .primary {
          flex: 1;
          min-height: 28px;
          border: 1px solid var(--fnos-primary-container);
          border-radius: 8px;
          background: var(--fnos-primary-container);
          color: var(--fnos-on-primary-container);
          cursor: pointer;
          font-size: 11px;
          font-weight: 700;
        }

        .secondary {
          min-height: 28px;
          border: 1px solid var(--fnos-border);
          border-radius: 8px;
          padding: 0 10px;
          background: var(--fnos-control);
          color: var(--fnos-muted);
          cursor: pointer;
          font-size: 11px;
          font-weight: 700;
        }

        .secondary:hover {
          border-color: var(--fnos-primary);
          background: var(--fnos-control-hover);
          color: var(--fnos-primary);
        }

        .status {
          margin-top: 8px;
          min-height: 16px;
          color: var(--fnos-success);
          font-size: 11px;
          line-height: 16px;
        }

        .status.error {
          color: var(--fnos-error);
        }
      </style>
      <button class="fab" type="button" title="添加到 fnOS 个人导航" aria-label="添加到 fnOS 个人导航">
        <svg width="44" height="34" viewBox="0 0 44 34" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M39.0097 0C39.0097 0 41.1321 4.17877 40.1598 6.61311C39.6621 7.85925 38.219 9.34461 36.6376 9.34461H15.9221C12.9447 9.34461 10.531 11.7583 10.531 14.7357V29.9028C10.531 32.1656 12.3654 34 14.6282 34H20.2672C21.7361 34 22.9268 32.8093 22.9268 31.3404V27.8485H26.8178C28.2867 27.8485 29.4774 26.6577 29.4774 25.1888V22.1395C32.8175 22.1395 35.9679 20.587 38.0026 17.9381L38.1986 17.6829H27.6804C26.2115 17.6829 25.0208 18.8736 25.0208 20.3425V22.8167C25.0208 23.1343 24.7633 23.3918 24.4457 23.3918H21.1298C19.6609 23.3918 18.4702 24.5826 18.4702 26.0514V28.509C18.4702 29.0803 18.0071 29.5433 17.4359 29.5433H16.0219C15.4507 29.5433 15.0875 29.0803 15.0875 28.509V14.901C15.0875 14.3849 15.5058 13.9666 16.0219 13.9666H38.0752C41.0527 13.9666 43.4663 11.3876 43.4663 8.41015C43.4663 5.70464 42.345 3.12014 40.3693 1.27185L39.0097 0Z" fill="currentColor"/>
          <path d="M3.30655 6.63378C2.33422 4.19944 4.45666 0.0206702 4.45666 0.0206702L3.09709 1.29252C1.12134 3.14081 0 5.72531 0 8.43082C0 11.4083 3.6632 13.9666 6.64063 13.9666V13.9453C6.64063 11.6875 7.35486 10.5007 8.41922 9.30659C4.91439 9.01963 3.74583 7.73354 3.30655 6.63378Z" fill="currentColor"/>
        </svg>
      </button>
      <form class="panel">
        <div class="head">
          <strong>添加到个人导航</strong>
          <button class="close" type="button" aria-label="关闭">×</button>
        </div>
        <div class="service-preview">
          <div class="icon-preview"></div>
          <div class="preview-copy">
            <strong class="preview-name"></strong>
            <span class="preview-url"></span>
            <div class="icon-note">正在获取服务图标</div>
          </div>
        </div>
        <label>
          服务名称
          <input class="name" maxlength="24" />
        </label>
        <label>
          服务地址
          <input class="url" />
        </label>
        <div class="actions">
          <button class="primary" type="submit">添加</button>
          <button class="secondary ignore" type="button">不再提醒</button>
        </div>
        <div class="status"></div>
      </form>
    `;

    const fab = shadow.querySelector(".fab");
    const panel = shadow.querySelector(".panel");
    const nameInput = shadow.querySelector(".name");
    const urlInput = shadow.querySelector(".url");
    const iconPreview = shadow.querySelector(".icon-preview");
    const previewName = shadow.querySelector(".preview-name");
    const previewUrl = shadow.querySelector(".preview-url");
    const iconNote = shadow.querySelector(".icon-note");
    const close = shadow.querySelector(".close");
    const ignore = shadow.querySelector(".ignore");
    const status = shadow.querySelector(".status");
    let detectedIconData = "";

    nameInput.value = defaultServiceName();
    urlInput.value = currentServiceUrl();

    function updatePreviewIcon(iconData = detectedIconData) {
      if (iconData) {
        iconPreview.innerHTML = `<img src="${iconData}" alt="" />`;
        return;
      }
      iconPreview.textContent = serviceInitial(nameInput.value);
    }

    function updatePreview() {
      previewName.textContent = nameInput.value.trim() || "未命名服务";
      previewUrl.textContent = normalizeServiceUrl(urlInput.value.trim()) || "未设置地址";
      updatePreviewIcon();
    }

    async function loadIconPreview() {
      iconNote.textContent = "正在获取服务图标";
      detectedIconData = await detectServiceIcon();
      updatePreviewIcon();
      iconNote.textContent = detectedIconData ? "已获取站点图标" : "未获取到图标，将使用默认图标";
    }

    function setStatus(message, error = false) {
      status.textContent = message;
      status.classList.toggle("error", error);
    }

    updatePreview();
    loadIconPreview();
    nameInput.addEventListener("input", updatePreview);
    urlInput.addEventListener("input", updatePreview);

    fab.addEventListener("click", () => {
      host.classList.toggle("open");
      if (host.classList.contains("open")) nameInput.focus();
    });

    close.addEventListener("click", () => {
      host.classList.remove("open");
    });

    ignore.addEventListener("click", async () => {
      try {
        await ignoreCurrentService();
        setStatus("以后不再提醒这个服务");
        setTimeout(() => host.remove(), 600);
      } catch (error) {
        setStatus(error.message || "设置失败", true);
      }
    });

    panel.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = nameInput.value.trim();
      const url = urlInput.value.trim();
      if (!name || !normalizeServiceUrl(url)) {
        setStatus("请填写有效的名称和地址", true);
        return;
      }
      try {
        const result = await saveService({ name, url, iconData: detectedIconData, source: "nas" });
        setStatus(result.message, !result.ok);
        if (result.ok) setTimeout(() => host.classList.remove("open"), 900);
      } catch (error) {
        setStatus(error.message || "添加失败", true);
      }
    });
  }

  loadConfig().then((config) => {
    if (!hasCurrentWidget && isKnownNasSite(config) && !currentServiceExists(config) && !currentServiceIgnored(config)) createWidget(config);
  });
})();
