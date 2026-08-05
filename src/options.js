import { buildEndpoint, buildHttpBase, buildInternalHttpBase, buildExternalHttpBase, clearFnosAuthSession, defaultConfig, defaultServices, isIpv6Address, loadConfig, normalizeAccessHost, normalizeHttpBase, normalizeThemeMode, resolveThemeMode, saveConfig, saveFnosAuthSession } from "./config.js";
import { FnosClient } from "./fnosClient.js";
import { iconByKey, iconPickerMarkup, iconVisualMarkup, serviceIconKey, setupIconPicker } from "./icons.js";
import { QbitClient } from "./qbitClient.js";
import "./style.css";

const form = document.querySelector("#settingsForm");
const displayName = document.querySelector("#displayName");
const nasHost = document.querySelector("#nasHost");
const nasPort = document.querySelector("#nasPort");
const username = document.querySelector("#username");
const password = document.querySelector("#password");
const darkMode = document.querySelector("#darkMode");
const logoAnimation = document.querySelector("#logoAnimation");
const contextMenuEnabled = document.querySelector("#contextMenuEnabled");
const refreshInterval = document.querySelector("#refreshInterval");
const accessSwitchEnabled = document.querySelector("#accessSwitchEnabled");
const accessMode = document.querySelector("#accessMode");
const accessModeRow = document.querySelector("#accessModeRow");
const internalHost = document.querySelector("#internalHost");
const externalHost = document.querySelector("#externalHost");
const internalPort = document.querySelector("#internalPort");
const externalPort = document.querySelector("#externalPort");
const internalHostHint = document.querySelector("#internalHostHint");
const externalHostHint = document.querySelector("#externalHostHint");
const accessAddresses = document.querySelector("#accessAddresses");
const rows = document.querySelector("#serviceRows");
const addServiceBtn = document.querySelector("#addServiceBtn");
const sortServicesBtn = document.querySelector("#sortServicesBtn");
const loadDockerBtn = document.querySelector("#loadDockerBtn");
const testBtn = document.querySelector("#testBtn");
const logoutBtn = document.querySelector("#logoutBtn");
const resetBtn = document.querySelector("#resetBtn");
const exportConfigBtn = document.querySelector("#exportConfigBtn");
const importConfigBtn = document.querySelector("#importConfigBtn");
const importConfigFile = document.querySelector("#importConfigFile");
const saveStatus = document.querySelector("#saveStatus");
const tabButtons = [...document.querySelectorAll(".tab-button")];
const tabPanels = [...document.querySelectorAll(".tab-panel")];
const themeModeButtons = [...document.querySelectorAll(".switch-tab[data-theme-mode]")];
const popupSizeButtons = [...document.querySelectorAll(".switch-tab[data-popup-size]")];
const accessModeButtons = [...document.querySelectorAll(".switch-tab[data-access-mode]")];
const tabActionButtons = [...document.querySelectorAll("[data-tab-action]")];
const settingsActions = form.querySelector(".actions");
const aboutVersion = document.querySelector("#aboutVersion");
const dockerModal = document.querySelector("#dockerModal");
const dockerServiceList = document.querySelector("#dockerServiceList");
const dockerModalClose = document.querySelector("#dockerModalClose");
const dockerCancelBtn = document.querySelector("#dockerCancelBtn");
const dockerConfirmBtn = document.querySelector("#dockerConfirmBtn");
const serviceModal = document.querySelector("#serviceModal");
const serviceModalForm = document.querySelector("#serviceModalForm");
const serviceModalRows = document.querySelector("#serviceModalRows");
const serviceModalClose = document.querySelector("#serviceModalClose");
const serviceModalCancel = document.querySelector("#serviceModalCancel");
const sortServicesModal = document.querySelector("#sortServicesModal");
const sortServicesGrid = document.querySelector("#sortServicesGrid");
const sortServicesModalClose = document.querySelector("#sortServicesModalClose");
const sortServicesCancelBtn = document.querySelector("#sortServicesCancelBtn");
const sortServicesSaveBtn = document.querySelector("#sortServicesSaveBtn");
const paymentPreviewModal = document.querySelector("#paymentPreviewModal");
const paymentPreviewClose = document.querySelector("#paymentPreviewClose");
const paymentPreviewLinks = [...document.querySelectorAll("[data-payment-preview]")];
const chickenRain = document.querySelector("#chickenRain");
const chickenMascot = document.querySelector("#chickenMascot");
const chickenMascotMouth = document.querySelector("#chickenMascotMouth");
const chickenReactions = [
  "好吃！",
  "真好吃！",
  "太好吃了！",
  "再来一个！",
  "快吃饱了！",
  "嗝～",
  "好饿！",
  "香迷糊了！",
  "鸡腿自由！",
  "这个有点香！",
  "能量 +1！",
  "顺手吃掉一个 Bug！"
];
const chickenReactionAnimations = [
  "chicken-reaction-pop",
  "chicken-reaction-bounce",
  "chicken-reaction-swing",
  "chicken-reaction-zoom",
  "chicken-reaction-rocket",
  "chicken-reaction-spin",
  "chicken-reaction-squash",
  "chicken-reaction-zigzag",
  "chicken-reaction-flip",
  "chicken-reaction-explode",
  "chicken-reaction-tumble",
  "chicken-reaction-slingshot",
  "chicken-reaction-heartbeat",
  "chicken-reaction-orbit",
  "chicken-reaction-jelly"
];
let configCache = null;
let dockerCandidates = [];
let dragPreview = null;
let sortServicesSnapshot = [];
let settingsMessageTimer = null;
let chickenRainTimer = null;
let chickenMascotTimer = null;

function showMessage(message, type = "info", duration = 2200) {
  clearTimeout(settingsMessageTimer);
  saveStatus.textContent = message;
  saveStatus.dataset.type = type;
  saveStatus.hidden = false;
  saveStatus.classList.remove("show");
  requestAnimationFrame(() => saveStatus.classList.add("show"));
  if (duration > 0) {
    settingsMessageTimer = setTimeout(() => {
      saveStatus.classList.remove("show");
      settingsMessageTimer = setTimeout(() => {
        saveStatus.hidden = true;
      }, 180);
    }, duration);
  }
}

function applyTheme(enabled) {
  document.body.classList.toggle("dark", Boolean(enabled));
}

function setThemeMode(mode) {
  const nextMode = normalizeThemeMode(mode);
  const enabled = resolveThemeMode(nextMode) === "dark";
  darkMode.checked = enabled;
  themeModeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.themeMode === nextMode);
  });
  applyTheme(enabled);
}

function setPopupSize(size) {
  const nextSize = size === "large" ? "large" : "small";
  popupSizeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.popupSize === nextSize);
  });
}

function setAccessMode(mode) {
  const nextMode = mode === "external" ? "external" : "internal";
  accessMode.value = nextMode;
  accessModeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.accessMode === nextMode);
  });
}

function activateTab(tab) {
  if (configCache) configCache = collect();
  if (tab === "nav") {
    rows.querySelectorAll(".service-row").forEach(updateRowSource);
  }
  tabButtons.forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
  tabPanels.forEach((panel) => panel.classList.toggle("active", panel.dataset.panel === tab));
  tabActionButtons.forEach((button) => {
    button.hidden = button.dataset.tabAction !== tab;
  });
  settingsActions.hidden = tab === "about";
}

function updateAccessSettingsVisibility() {
  const enabled = accessSwitchEnabled.checked;
  accessModeRow.classList.toggle("disabled-setting", !enabled);
  accessModeButtons.forEach((button) => {
    button.disabled = !enabled;
  });
  accessAddresses.classList.toggle("disabled", !enabled);
  internalHost.disabled = !enabled;
  externalHost.disabled = !enabled;
  internalPort.disabled = !enabled;
  externalPort.disabled = !enabled;
}

function parseIpv4(value = "") {
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const numbers = parts.map((part) => {
    if (!/^\d{1,3}$/.test(part)) return NaN;
    return Number(part);
  });
  if (numbers.some((number) => !Number.isInteger(number) || number < 0 || number > 255)) return null;
  return numbers;
}

function isPrivateIpv4(parts) {
  const [a, b] = parts;
  return a === 10
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || a === 127
    || (a === 169 && b === 254)
    || a === 0;
}

function classifyAccessAddress(value = "") {
  const host = normalizeAccessHost(value);
  if (!host) return { type: "", host, label: "" };
  const ipv4 = parseIpv4(host);
  if (ipv4) {
    return isPrivateIpv4(ipv4)
      ? { type: "internal", host, label: "检测为内网 IP" }
      : { type: "external", host, label: "检测为公网 IP" };
  }
  if (isIpv6Address(host)) {
    const normalized = host.toLowerCase();
    const first = normalized.split(":")[0];
    const internal = normalized === "::" || normalized === "::1"
      || first.startsWith("fc") || first.startsWith("fd")
      || /^fe[89ab]/.test(first) || /^fe[c-f]/.test(first);
    return internal
      ? { type: "internal", host, label: "检测为内网 IPv6" }
      : { type: "external", host, label: "检测为公网 IPv6" };
  }
  return { type: "external", host, label: "检测为域名，按外网地址处理" };
}

function setAddressHint(kind, text, tone = "muted") {
  const hint = kind === "internal" ? internalHostHint : externalHostHint;
  hint.textContent = text || "";
  hint.dataset.tone = text ? tone : "";
}

function updateAddressHints() {
  const internal = classifyAccessAddress(internalHost.value);
  const external = classifyAccessAddress(externalHost.value);
  setAddressHint("internal", internal.label, internal.type === "internal" ? "ok" : internal.type ? "warn" : "muted");
  setAddressHint("external", external.label, external.type === "external" ? "ok" : external.type ? "warn" : "muted");
}

function autoPlaceAccessAddress(source) {
  const sourceInput = source === "internal" ? internalHost : externalHost;
  const targetInput = source === "internal" ? externalHost : internalHost;
  const detected = classifyAccessAddress(sourceInput.value);
  if (!detected.host || detected.type === source) {
    sourceInput.value = detected.host;
    updateAddressHints();
    return;
  }
  const targetName = detected.type === "internal" ? "内网地址" : "外网地址";
  targetInput.value = detected.host;
  sourceInput.value = "";
  setAddressHint(source, `已保存到${targetName}`, "muted");
  setAddressHint(detected.type, detected.label, "ok");
}

function distributedAccessHosts() {
  const result = { internalHost: "", externalHost: "" };
  [internalHost.value, externalHost.value].forEach((value) => {
    const detected = classifyAccessAddress(value);
    if (detected.type === "internal") result.internalHost = detected.host;
    if (detected.type === "external") result.externalHost = detected.host;
  });
  return result;
}

function redistributeAccessInputs(seed = "") {
  if (seed && !internalHost.value.trim() && !externalHost.value.trim()) {
    internalHost.value = seed;
  }
  const accessHosts = distributedAccessHosts();
  internalHost.value = accessHosts.internalHost;
  externalHost.value = accessHosts.externalHost;
  updateAddressHints();
}

function escapeAttr(value = "") {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function hostFromAddress(value) {
  return normalizeAccessHost(value);
}

function isNasUrl(url, config) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const knownHosts = [
      config?.nasHost,
      ...(config?.accessSwitchEnabled ? [config?.internalHost, config?.externalHost] : [])
    ].map((item) => hostFromAddress(item)).filter(Boolean);
    return knownHosts.includes(host);
  } catch {
    return false;
  }
}

function rowSource(row, config) {
  const url = row.querySelector(".service-url").value.trim();
  if (!isNasUrl(url, config)) return "";
  return row.dataset.source || "nas";
}

function serviceOriginLabel(url = "") {
  try {
    return new URL(url).host;
  } catch {
    return "未设置地址";
  }
}

function serviceKey(url = "") {
  try {
    return new URL(url).origin.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function sortServiceIconMarkup(service = {}) {
  if (service.iconData) return `<img src="${escapeAttr(service.iconData)}" alt="" />`;
  const icon = iconByKey(service.iconKey || serviceIconKey(service.name));
  return iconVisualMarkup(icon, (service.name || "S").slice(0, 1).toUpperCase());
}

function renderSortServices() {
  sortServicesGrid.innerHTML = "";
  if (!sortServicesSnapshot.length) {
    sortServicesGrid.innerHTML = '<p class="sort-services-empty">还没有可以排序的个人导航</p>';
    sortServicesSaveBtn.disabled = true;
    return;
  }
  sortServicesSaveBtn.disabled = false;
  sortServicesSnapshot.forEach((service, index) => {
    const item = document.createElement("div");
    item.className = "sort-service-item";
    item.draggable = true;
    item.dataset.sortIndex = String(index);
    item.style.setProperty("--wiggle-delay", `${-(index % 7) * 45}ms`);
    item.innerHTML = `
      <span class="sort-service-icon">${sortServiceIconMarkup(service)}</span>
      <strong>${escapeAttr(service.name || "服务")}</strong>
    `;
    item.addEventListener("dragstart", (event) => {
      item.classList.add("dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.dataset.sortIndex);
    });
    item.addEventListener("dragend", () => item.classList.remove("dragging"));
    sortServicesGrid.append(item);
  });
}

function openSortServicesModal() {
  sortServicesSnapshot = collect().services;
  renderSortServices();
  sortServicesModal.hidden = false;
}

function closeSortServicesModal() {
  sortServicesModal.hidden = true;
}

function createChickenDrop(delay = 0) {
  const chicken = document.createElement("span");
  chicken.className = "chicken-drop";
  chicken.style.setProperty("--rain-left", `${Math.random() * 100}%`);
  chicken.style.setProperty("--rain-size", `${52 + Math.random() * 40}px`);
  chicken.style.setProperty("--rain-duration", `${10 + Math.random() * 6}s`);
  chicken.style.setProperty("--rain-delay", `${delay}s`);
  chicken.style.setProperty("--rain-drift", `${-60 + Math.random() * 120}px`);
  chicken.style.setProperty("--rain-spin", `${180 + Math.random() * 540}deg`);
  chicken.addEventListener("animationend", () => chicken.remove());
  chicken.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (chicken.dataset.eaten === "true") return;
    chicken.dataset.eaten = "true";
    const chickenRect = chicken.getBoundingClientRect();
    const mouthRect = chickenMascotMouth.getBoundingClientRect();
    chicken.classList.add("is-eaten", "is-flying-to-mouth");
    chicken.style.left = `${chickenRect.left}px`;
    chicken.style.top = `${chickenRect.top}px`;
    chicken.style.width = `${chickenRect.width}px`;
    chicken.style.height = `${chickenRect.height}px`;
    chicken.style.transform = "rotate(0deg) scale(1)";
    chicken.style.opacity = "1";
    paymentPreviewModal.append(chicken);
    requestAnimationFrame(() => {
      chicken.style.left = `${mouthRect.left + mouthRect.width / 2 - chickenRect.width / 2}px`;
      chicken.style.top = `${mouthRect.top + mouthRect.height / 2 - chickenRect.height / 2}px`;
      chicken.style.transform = "rotate(720deg) scale(0.16)";
      chicken.style.opacity = "0.2";
    });
    const reaction = document.createElement("span");
    reaction.className = "chicken-reaction";
    reaction.textContent = chickenReactions[Math.floor(Math.random() * chickenReactions.length)];
    reaction.style.color = `hsl(${Math.floor(Math.random() * 360)} 95% 68%)`;
    reaction.style.setProperty("--reaction-animation", chickenReactionAnimations[Math.floor(Math.random() * chickenReactionAnimations.length)]);
    reaction.style.left = `${Math.min(window.innerWidth - 200, Math.max(12, event.clientX - 32 + Math.random() * 64))}px`;
    reaction.style.top = `${Math.min(window.innerHeight - 64, Math.max(12, event.clientY - 40 + Math.random() * 26))}px`;
    paymentPreviewModal.append(reaction);
    setTimeout(() => {
      if (paymentPreviewModal.hidden) return;
      chickenMascot.classList.remove("is-satisfied");
      void chickenMascot.offsetWidth;
      chickenMascot.classList.add("is-satisfied");
      clearTimeout(chickenMascotTimer);
      chickenMascotTimer = setTimeout(() => chickenMascot.classList.remove("is-satisfied"), 1500);
    }, 620);
    setTimeout(() => chicken.remove(), 760);
    setTimeout(() => reaction.remove(), 2000);
  });
  return chicken;
}

function openPaymentPreview() {
  document.body.classList.add("payment-preview-open");
  const fragment = document.createDocumentFragment();
  for (let index = 0; index < 16; index += 1) {
    fragment.append(createChickenDrop(-Math.random() * 10));
  }
  chickenRain.append(fragment);
  clearInterval(chickenRainTimer);
  chickenRainTimer = setInterval(() => {
    if (!paymentPreviewModal.hidden && chickenRain.childElementCount < 40) {
      chickenRain.append(createChickenDrop());
    }
  }, 420);
  paymentPreviewModal.hidden = false;
}

function closePaymentPreview() {
  clearInterval(chickenRainTimer);
  clearTimeout(chickenMascotTimer);
  chickenRainTimer = null;
  chickenMascotTimer = null;
  document.body.classList.remove("payment-preview-open");
  paymentPreviewModal.hidden = true;
  chickenMascot.classList.remove("is-satisfied");
  chickenRain.replaceChildren();
  paymentPreviewModal.querySelectorAll(".is-flying-to-mouth").forEach((chicken) => chicken.remove());
  paymentPreviewModal.querySelectorAll(".chicken-reaction").forEach((reaction) => reaction.remove());
}

function sortedServicesFromGrid() {
  return [...sortServicesGrid.querySelectorAll(".sort-service-item")]
    .map((item) => sortServicesSnapshot[Number(item.dataset.sortIndex)])
    .filter(Boolean);
}

function renderServiceRows(services) {
  rows.innerHTML = "";
  services.forEach((service) => serviceRow(service));
  renderEmptyServices();
  configCache = { ...configCache, services };
}

function isQbitService(service = {}) {
  const raw = `${service.name || ""} ${service.url || ""} ${service.iconKey || ""}`.toLowerCase();
  return raw.includes("qbittorrent") || raw.includes("qbit") || raw.includes("qb");
}

function normalizeQbitConfig(value = {}, { includePassword = true } = {}) {
  if (!value || typeof value !== "object") {
    return { enabled: false, username: "", password: "", limit: 3, downloadingOnly: false };
  }
  return {
    enabled: Boolean(value.enabled),
    username: String(value.username || "").trim(),
    password: includePassword ? String(value.password || "") : "",
    limit: Math.min(5, Math.max(1, Number(value.limit) || 3)),
    downloadingOnly: value.downloadingOnly === true
  };
}

function serviceAccessUrls(url = "", config = {}) {
  if (!config.accessSwitchEnabled) return { internal: "", external: "" };
  if (!isNasUrl(url, config)) return { internal: url, external: url };
  try {
    const source = new URL(url);
    const make = (base) => {
      if (!base) return "";
      const targetBase = normalizeHttpBase(base);
      if (!targetBase) return "";
      const target = new URL(targetBase);
      source.protocol = target.protocol;
      source.hostname = target.hostname;
      return source.toString();
    };
    return {
      internal: make(buildInternalHttpBase(config)),
      external: make(buildExternalHttpBase(config))
    };
  } catch {
    return { internal: "", external: "" };
  }
}

function updateRowSource(row) {
  const url = row.querySelector(".service-url").value.trim();
  const name = row.querySelector(".service-name").value.trim();
  const iconKey = row.querySelector(".service-icon-key")?.value || "";
  const isNas = isNasUrl(url, configCache);
  const access = serviceAccessUrls(url, configCache);
  row.querySelector(".service-source").textContent = isNas ? "NAS" : "网站";
  row.querySelector(".service-access-urls").hidden = !configCache?.accessSwitchEnabled || !isNas;
  row.querySelector(".qbit-settings").hidden = !isQbitService({ name, url, iconKey });
  row.querySelector(".internal-url").textContent = access.internal || "未设置";
  row.querySelector(".external-url").textContent = access.external || "未设置";
  row.querySelector(".internal-url").title = access.internal || "";
  row.querySelector(".external-url").title = access.external || "";
}

function dragAfterElement(container, y) {
  const draggableElements = [...container.querySelectorAll(".service-row:not(.dragging)")];
  return draggableElements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) return { offset, element: child };
    return closest;
  }, { offset: Number.NEGATIVE_INFINITY, element: null }).element;
}

function setupDragSort(row) {
  const handle = row.querySelector(".drag-handle");
  handle.draggable = true;
  handle.addEventListener("dragstart", (event) => {
    row.classList.add("dragging");
    dragPreview = row.cloneNode(true);
    dragPreview.classList.add("drag-preview");
    dragPreview.style.width = `${row.offsetWidth}px`;
    dragPreview.style.left = "-10000px";
    dragPreview.style.top = "-10000px";
    document.body.append(dragPreview);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", "");
    event.dataTransfer.setDragImage(dragPreview, Math.min(event.offsetX + 12, row.offsetWidth - 20), Math.max(event.offsetY, 28));
  });
  handle.addEventListener("dragend", () => {
    row.classList.remove("dragging");
    dragPreview?.remove();
    dragPreview = null;
  });
}

function renderEmptyServices() {
  if (rows.querySelector(".service-row")) return;
  rows.innerHTML = `
    <div class="nav-empty-state">
      <div class="nav-empty-visual" aria-hidden="true">
        <span class="nav-empty-ring"></span>
        <span class="nav-empty-ring"></span>
        <span class="nav-empty-ring"></span>
        <span class="nav-empty-logo"></span>
      </div>
      <strong>还没有个人导航</strong>
      <p>添加 NAS 应用、Docker 服务或常用网站后，会显示在 popup 的个人导航区。</p>
      <div class="nav-empty-actions">
        <button class="text-button primary" type="button" data-empty-action="add">添加服务</button>
        <button class="text-button" type="button" data-empty-action="docker">从 Docker 读取</button>
      </div>
    </div>
  `;
}

function serviceRow(service = { name: "", url: "", color: "#2563eb" }, targetRows = rows) {
  targetRows.querySelector(".nav-empty-state")?.remove();
  const row = document.createElement("div");
  row.className = "service-row";
  row.dataset.source = service.source || (isNasUrl(service.url, configCache) ? "nas" : "");
  row.dataset.iconData = service.iconData || "";
  row.dataset.previewFallback = (service.name || "S").slice(0, 1).toUpperCase();
  const qbit = normalizeQbitConfig(service.qbit);
  const isNas = isNasUrl(service.url, configCache);
  const access = serviceAccessUrls(service.url, configCache);
  row.innerHTML = `
    <span class="drag-handle" title="拖拽排序" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M7 8h10"></path>
        <path d="M7 12h10"></path>
        <path d="M7 16h10"></path>
      </svg>
    </span>
    <div class="service-icon-edit">
      <button type="button" class="icon-preview" title="管理图标"></button>
      <button type="button" class="change-icon" title="管理图标">更改图标</button>
    </div>
    <div class="service-fields">
      <div class="service-title-line">
        <input class="service-name" placeholder="服务名称" value="${escapeAttr(service.name)}" />
        <span class="service-source">${row.dataset.source ? "NAS" : "网站"}</span>
      </div>
      <input class="service-url" placeholder="http://nas:端口" value="${escapeAttr(service.url)}" />
      <div class="service-access-urls" ${configCache?.accessSwitchEnabled && isNas ? "" : "hidden"}>
        <span><b>内</b><em class="internal-url" title="${escapeAttr(access.internal || "")}">${escapeAttr(access.internal || "未设置")}</em></span>
        <span><b>外</b><em class="external-url" title="${escapeAttr(access.external || "")}">${escapeAttr(access.external || "未设置")}</em></span>
      </div>
      <div class="qbit-settings" ${isQbitService(service) ? "" : "hidden"}>
        <div class="qbit-head">
          <span>
            <strong>下载任务展示</strong>
            <small>在 popup 的 qBittorrent 卡片内显示速度和任务摘要</small>
          </span>
          <label class="ios-switch compact-switch">
            <input class="qbit-enabled" type="checkbox" ${qbit.enabled ? "checked" : ""} />
            <span class="ios-switch-track"><span class="ios-switch-thumb"></span></span>
          </label>
        </div>
        <div class="qbit-fields" ${qbit.enabled ? "" : "hidden"}>
          <input class="qbit-username" placeholder="qBittorrent 用户名" value="${escapeAttr(qbit.username)}" />
          <input class="qbit-password" type="password" placeholder="qBittorrent 密码" value="${escapeAttr(qbit.password)}" />
          <select class="qbit-limit">
            <option value="3" ${qbit.limit === 3 ? "selected" : ""}>展示 3 条</option>
            <option value="5" ${qbit.limit === 5 ? "selected" : ""}>展示 5 条</option>
          </select>
          <label class="qbit-check">
            <input class="qbit-downloading-only" type="checkbox" ${qbit.downloadingOnly ? "checked" : ""} />
            <span>只看下载中</span>
          </label>
          <div class="qbit-test-line">
            <button class="qbit-test" type="button">测试 qbit</button>
            <small class="qbit-status"></small>
          </div>
        </div>
      </div>
    </div>
    <input class="service-icon-key" type="hidden" value="${escapeAttr(service.iconKey || "")}" />
    <div class="icon-popover" hidden></div>
    <input class="service-icon-file" type="file" accept="image/*" hidden />
    <div class="service-actions">
      <button type="button" class="remove" title="删除">×</button>
    </div>
  `;
  updateRowIconPreview(row);
  renderIconPopover(row);
  setupDragSort(row);
  row.querySelector(".remove").addEventListener("click", () => {
    row.remove();
    if (targetRows === rows) renderEmptyServices();
  });
  row.querySelector(".icon-preview").addEventListener("click", () => toggleIconPopover(row));
  row.querySelector(".change-icon").addEventListener("click", () => toggleIconPopover(row));
  row.querySelector(".service-url").addEventListener("input", () => {
    updateRowSource(row);
  });
  row.querySelector(".service-name").addEventListener("input", () => {
    row.dataset.previewFallback = row.querySelector(".service-name").value.trim().slice(0, 1).toUpperCase() || "S";
    updateRowSource(row);
  });
  row.querySelector(".qbit-enabled").addEventListener("change", () => {
    row.querySelector(".qbit-fields").hidden = !row.querySelector(".qbit-enabled").checked;
  });
  row.querySelector(".qbit-test").addEventListener("click", async () => testQbitRow(row));
  row.querySelector(".service-icon-file").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    row.dataset.iconData = await readFileAsDataUrl(file);
    updateRowIconPreview(row);
    renderIconPopover(row);
  });
  targetRows.append(row);
  return row;
}

async function testQbitRow(row) {
  const status = row.querySelector(".qbit-status");
  const button = row.querySelector(".qbit-test");
  const service = collectServiceRow(row);
  status.textContent = "测试中";
  button.disabled = true;
  try {
    const client = new QbitClient({
      baseUrl: service.url,
      username: service.qbit.username,
      password: service.qbit.password
    });
    const summary = await client.getSummary({ downloadingOnly: service.qbit.downloadingOnly });
    status.textContent = `连接正常，读取到 ${summary.torrents.length} 个任务`;
    status.dataset.tone = "ok";
  } catch (error) {
    status.textContent = error.message || "连接失败";
    status.dataset.tone = "error";
  } finally {
    button.disabled = false;
  }
}

function renderIconPopover(row) {
  const popover = row.querySelector(".icon-popover");
  popover.innerHTML = `
    <div class="icon-popover-head">
      <div class="icon-current">${row.querySelector(".icon-preview").innerHTML}</div>
      <button type="button" class="upload-image">上传图片</button>
      <button type="button" class="fetch-favicon">获取服务图标</button>
    </div>
    ${iconPickerMarkup(row.dataset.previewFallback || "S")}
  `;
  setupIconPicker(popover);
  popover.querySelector(".upload-image").addEventListener("click", () => row.querySelector(".service-icon-file").click());
  popover.querySelector(".fetch-favicon").addEventListener("click", () => fetchServiceIcon(row));
  popover.querySelectorAll(".icon-choice").forEach((button) => {
    button.addEventListener("click", () => {
      row.querySelector(".service-icon-key").value = button.dataset.iconKey;
      row.dataset.iconData = "";
      updateRowIconPreview(row);
      renderIconPopover(row);
      popover.hidden = true;
      row.classList.remove("icon-open");
    });
  });
}

async function fetchServiceIcon(row) {
  const button = row.querySelector(".fetch-favicon");
  const originalText = button.textContent;
  button.textContent = "获取中";
  try {
    const favicon = faviconUrl(row.querySelector(".service-url").value.trim());
    if (!favicon) throw new Error("invalid url");
    await ensureImageLoads(favicon);
    row.dataset.iconData = favicon;
    row.querySelector(".service-icon-key").value = "";
    updateRowIconPreview(row);
    renderIconPopover(row);
  } catch {
    button.textContent = "获取失败";
    setTimeout(() => {
      button.textContent = originalText;
    }, 1200);
  }
}

function faviconUrl(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}/favicon.ico`;
  } catch {
    return "";
  }
}

function normalizeServiceInputUrl(value = "") {
  const raw = value.trim();
  if (!raw) return "";
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `http://${raw}`);
    if (!/^https?:$/.test(parsed.protocol)) return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function openServiceModal() {
  serviceModalRows.innerHTML = "";
  serviceRow({}, serviceModalRows);
  serviceModal.hidden = false;
  serviceModalRows.querySelector(".service-name")?.focus();
}

function closeServiceModal() {
  serviceModal.hidden = true;
}

function ensureImageLoads(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = resolve;
    image.onerror = reject;
    image.src = src;
  });
}

function toggleIconPopover(row) {
  document.querySelectorAll(".icon-popover").forEach((popover) => {
    if (popover !== row.querySelector(".icon-popover")) {
      popover.hidden = true;
      popover.closest(".service-row")?.classList.remove("icon-open");
    }
  });
  const popover = row.querySelector(".icon-popover");
  popover.hidden = !popover.hidden;
  row.classList.toggle("icon-open", !popover.hidden);
}

function updateRowIconPreview(row) {
  const preview = row.querySelector(".icon-preview");
  const iconData = row.dataset.iconData;
  const iconKey = row.querySelector(".service-icon-key")?.value;
  if (iconData) {
    preview.innerHTML = `<img src="${iconData}" alt="" />`;
    return;
  }
  const icon = iconByKey(iconKey);
  preview.innerHTML = iconVisualMarkup(icon, row.dataset.previewFallback || "S");
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

function safeIconData(value = "") {
  const iconData = String(value || "").trim();
  if (!iconData) return "";
  if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(iconData)) return iconData;
  try {
    const url = new URL(iconData);
    return /^https?:$/.test(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
}

function sanitizeServices(services = []) {
  return (Array.isArray(services) ? services : [])
    .map((service) => {
      const qbit = normalizeQbitConfig(service?.qbit, { includePassword: false });
      return {
      name: String(service?.name || "").trim().slice(0, 48),
      url: String(service?.url || "").trim(),
      iconKey: String(service?.iconKey || "").trim(),
      iconData: safeIconData(service?.iconData),
      source: ["nas", "docker"].includes(service?.source) ? service.source : "",
      ...(qbit.enabled ? { qbit } : {})
    };
    })
    .filter((service) => service.name && service.url);
}

function backupConfig(config) {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    config: {
      nasHost: normalizeAccessHost(config.nasHost),
      nasPort: String(config.nasPort || "5666").trim(),
      displayName: String(config.displayName || "").trim(),
      themeMode: normalizeThemeMode(config.themeMode, config.darkMode),
      darkMode: resolveThemeMode(config.themeMode, config.darkMode) === "dark",
      popupSize: config.popupSize === "large" ? "large" : "small",
      logoAnimation: config.logoAnimation !== false,
      contextMenuEnabled: config.contextMenuEnabled !== false,
      refreshInterval: Number(config.refreshInterval) || 5,
      accessSwitchEnabled: Boolean(config.accessSwitchEnabled),
      accessMode: config.accessMode === "external" ? "external" : "internal",
      internalHost: normalizeAccessHost(config.internalHost),
      internalPort: String(config.internalPort || "").trim(),
      externalHost: normalizeAccessHost(config.externalHost),
      externalPort: String(config.externalPort || "").trim(),
      services: sanitizeServices(config.services),
      ignoredServiceOrigins: Array.isArray(config.ignoredServiceOrigins)
        ? config.ignoredServiceOrigins.map((item) => String(item || "").trim()).filter(Boolean)
        : []
    }
  };
}

function sameConnection(a = {}, b = {}) {
  return normalizeAccessHost(a.nasHost) === normalizeAccessHost(b.nasHost)
    && String(a.nasPort || "5666").trim() === String(b.nasPort || "5666").trim();
}

function configFromBackup(payload, currentConfig = {}) {
  const source = payload?.config && typeof payload.config === "object" ? payload.config : payload;
  if (!source || typeof source !== "object") throw new Error("配置文件格式不正确");
  const themeMode = normalizeThemeMode(source.themeMode, source.darkMode);
  const importedConnection = {
    nasHost: normalizeAccessHost(source.nasHost),
    nasPort: String(source.nasPort || "5666").trim()
  };
  const keepLogin = sameConnection(importedConnection, currentConfig);
  return {
    ...defaultConfig,
    ...source,
    username: keepLogin ? currentConfig.username || "" : "",
    password: keepLogin ? currentConfig.password || "" : "",
    deviceId: currentConfig.deviceId || "",
    fnosAuthSession: keepLogin ? currentConfig.fnosAuthSession || null : null,
    isLoggedIn: keepLogin ? Boolean(currentConfig.isLoggedIn) : false,
    onboardingComplete: keepLogin ? Boolean(currentConfig.onboardingComplete) : false,
    endpoint: "",
    nasHost: importedConnection.nasHost,
    nasPort: importedConnection.nasPort,
    displayName: String(source.displayName || "").trim(),
    themeMode,
    darkMode: resolveThemeMode(themeMode) === "dark",
    popupSize: source.popupSize === "large" ? "large" : "small",
    logoAnimation: source.logoAnimation !== false,
    contextMenuEnabled: source.contextMenuEnabled !== false,
    refreshInterval: Number(source.refreshInterval) || 5,
    accessSwitchEnabled: Boolean(source.accessSwitchEnabled),
    accessMode: source.accessMode === "external" ? "external" : "internal",
    internalHost: normalizeAccessHost(source.internalHost),
    internalPort: String(source.internalPort || "").trim(),
    externalHost: normalizeAccessHost(source.externalHost),
    externalPort: String(source.externalPort || "").trim(),
    services: sanitizeServices(source.services),
    dockerServices: [],
    ignoredServiceOrigins: Array.isArray(source.ignoredServiceOrigins)
      ? source.ignoredServiceOrigins.map((item) => String(item || "").trim()).filter(Boolean)
      : []
  };
}

function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function collect() {
  const accessHosts = distributedAccessHosts();
  const themeMode = themeModeButtons.find((button) => button.classList.contains("active"))?.dataset.themeMode || "light";
  return {
    ...configCache,
    displayName: displayName.value.trim(),
    nasHost: nasHost.value.trim(),
    nasPort: nasPort.value.trim() || "5666",
    username: username.value.trim(),
    password: password.value,
    darkMode: resolveThemeMode(themeMode) === "dark",
    themeMode,
    popupSize: popupSizeButtons.find((button) => button.classList.contains("active"))?.dataset.popupSize || "small",
    logoAnimation: logoAnimation.checked,
    contextMenuEnabled: contextMenuEnabled.checked,
    refreshInterval: Number(refreshInterval.value) || 5,
    accessSwitchEnabled: accessSwitchEnabled.checked,
    accessMode: accessMode.value,
    internalHost: accessHosts.internalHost,
    internalPort: internalPort.value.trim(),
    externalHost: accessHosts.externalHost,
    externalPort: externalPort.value.trim(),
    services: [...rows.querySelectorAll(".service-row")]
      .map(collectServiceRow)
      .filter((item) => item.name && item.url),
    dockerServices: []
  };
}

function sameAuthenticationInput(a = {}, b = {}) {
  return buildEndpoint(a) === buildEndpoint(b)
    && a.username === b.username
    && a.password === b.password
    && a.deviceId === b.deviceId;
}

function authenticationConfig(config) {
  return sameAuthenticationInput(config, configCache) ? config : clearFnosAuthSession(config);
}

async function authenticateFnosClient(client, config) {
  await client.connect();
  await client.authenticate(config.fnosAuthSession);
  const session = client.getAuthSession();
  if (session) {
    config.fnosAuthSession = session;
    configCache = { ...configCache, fnosAuthSession: session };
    await saveFnosAuthSession(session);
  }
}

function collectServiceRow(row) {
  const qbit = normalizeQbitConfig({
    enabled: row.querySelector(".qbit-enabled")?.checked,
    username: row.querySelector(".qbit-username")?.value,
    password: row.querySelector(".qbit-password")?.value,
    limit: row.querySelector(".qbit-limit")?.value,
    downloadingOnly: row.querySelector(".qbit-downloading-only")?.checked
  });
  const service = {
    name: row.querySelector(".service-name").value.trim(),
    url: row.querySelector(".service-url").value.trim(),
    iconKey: row.querySelector(".service-icon-key").value,
    iconData: row.dataset.iconData || "",
    source: rowSource(row, configCache)
  };
  if (qbit.enabled) service.qbit = qbit;
  return service;
}

function publicPorts(container) {
  return (container.Ports || [])
    .filter((port) => port.PublicPort && port.Type === "tcp")
    .map((port) => Number(port.PublicPort));
}

function containerName(container) {
  const first = Array.isArray(container.Names) ? container.Names[0] : "";
  return (first || container.Project || container.Image || "Docker").replace(/^\//, "");
}

function dockerServicesFromContainers(containers, config) {
  const base = buildHttpBase(config).replace(/:\d+$/, "");
  return containers.flatMap((container) => {
    if (container.State && container.State !== "running") return [];
    return publicPorts(container).map((port) => {
      const name = containerName(container);
      return {
        name,
        url: `${base}:${port}`,
        color: "#0f766e",
        iconKey: serviceIconKey(name, container.Image) || "docker",
        source: "docker"
      };
    });
  });
}

async function withDockerServiceIcons(services) {
  return Promise.all(services.map(async (service) => {
    if (service.iconKey && service.iconKey !== "docker") return service;
    const favicon = faviconUrl(service.url);
    if (!favicon) return service;
    try {
      await ensureImageLoads(favicon);
      return { ...service, iconData: favicon, iconKey: "" };
    } catch {
      return service;
    }
  }));
}

function openDockerModal() {
  dockerModal.hidden = false;
}

function closeDockerModal() {
  dockerModal.hidden = true;
}

function renderDockerCandidates(candidates, existingKeys) {
  dockerServiceList.innerHTML = "";
  if (!candidates.length) {
    dockerServiceList.innerHTML = '<p class="empty">没有读取到可用的 Docker 服务入口</p>';
    return;
  }
  candidates.forEach((service, index) => {
    const exists = existingKeys.has(serviceKey(service.url));
    const iconMarkup = service.iconData
      ? `<img src="${escapeAttr(service.iconData)}" alt="" />`
      : iconVisualMarkup(iconByKey(service.iconKey), service.name.slice(0, 1).toUpperCase());
    const row = document.createElement("label");
    row.className = `docker-choice${exists ? " exists" : ""}`;
    row.innerHTML = `
      <input type="checkbox" value="${index}" ${exists ? "checked disabled" : "checked"} />
      <span class="docker-choice-icon">${iconMarkup}</span>
      <span class="docker-choice-main">
        <strong>${escapeAttr(service.name)}</strong>
        <small>${escapeAttr(serviceOriginLabel(service.url))}</small>
      </span>
      <span class="docker-choice-state">${exists ? "已存在" : "可添加"}</span>
    `;
    dockerServiceList.append(row);
  });
}

function applyConfigToForm(config) {
  configCache = config;
  displayName.value = config.displayName || "";
  nasHost.value = config.nasHost;
  nasPort.value = config.nasPort || "5666";
  username.value = config.username;
  password.value = config.password;
  setThemeMode(config.themeMode || (config.darkMode ? "dark" : "light"));
  setPopupSize(config.popupSize || "small");
  logoAnimation.checked = config.logoAnimation !== false;
  contextMenuEnabled.checked = config.contextMenuEnabled !== false;
  refreshInterval.value = String(config.refreshInterval || 5);
  accessSwitchEnabled.checked = Boolean(config.accessSwitchEnabled);
  setAccessMode(config.accessMode || "internal");
  internalHost.value = config.internalHost || "";
  externalHost.value = config.externalHost || "";
  internalPort.value = config.internalPort || config.nasPort || "5666";
  externalPort.value = config.externalPort || config.nasPort || "5666";
  updateAccessSettingsVisibility();
  redistributeAccessInputs(config.nasHost || "");
  activateTab("account");
  rows.innerHTML = "";
  const services = config.services?.length ? config.services : defaultServices;
  services.forEach((service) => serviceRow(service));
  renderEmptyServices();
}

function mergeExternalServices(services = []) {
  const currentServices = collect().services;
  const existingKeys = new Set(currentServices.map((service) => serviceKey(service.url)));
  const addedServices = sanitizeServices(services)
    .filter((service) => !existingKeys.has(serviceKey(service.url)));
  if (!addedServices.length) return;
  addedServices.forEach((service) => serviceRow(service));
  configCache = { ...collect(), services: [...currentServices, ...addedServices] };
  renderEmptyServices();
  showMessage(`已同步新增的 ${addedServices.length} 个导航`, "success");
}

async function init() {
  aboutVersion.textContent = `v${chrome.runtime.getManifest().version}`;
  applyConfigToForm(await loadConfig());
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !configCache) return;
  if (changes.themeMode || changes.darkMode) {
    const themeMode = normalizeThemeMode(changes.themeMode?.newValue || configCache.themeMode, changes.darkMode?.newValue);
    configCache = {
      ...configCache,
      themeMode,
      darkMode: resolveThemeMode(themeMode, changes.darkMode?.newValue) === "dark"
    };
    setThemeMode(themeMode);
  }
  if (changes.fnosAuthSession) {
    configCache = { ...configCache, fnosAuthSession: changes.fnosAuthSession.newValue || null };
  }
  if (changes.services) mergeExternalServices(changes.services.newValue);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  redistributeAccessInputs();
  const previousConfig = configCache;
  configCache = collect();
  if (!sameAuthenticationInput(configCache, previousConfig)) {
    configCache = clearFnosAuthSession(configCache);
  }
  internalHost.value = configCache.internalHost;
  externalHost.value = configCache.externalHost;
  updateAddressHints();
  await saveConfig(configCache);
  showMessage("设置已保存", "success");
});

addServiceBtn.addEventListener("click", openServiceModal);
sortServicesBtn.addEventListener("click", openSortServicesModal);
rows.addEventListener("click", (event) => {
  const action = event.target.closest("[data-empty-action]")?.dataset.emptyAction;
  if (action === "add") openServiceModal();
  if (action === "docker") loadDockerBtn.click();
});
themeModeButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    const themeMode = normalizeThemeMode(button.dataset.themeMode);
    setThemeMode(themeMode);
    const darkModeEnabled = resolveThemeMode(themeMode) === "dark";
    configCache = { ...configCache, themeMode, darkMode: darkModeEnabled };
    await chrome.storage.local.set({ themeMode, darkMode: darkModeEnabled });
    showMessage("主题已更新", "success");
  });
});
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (themeModeButtons.some((button) => button.classList.contains("active") && button.dataset.themeMode === "system")) {
    setThemeMode("system");
  }
});
serviceModalForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const modalRow = serviceModalRows.querySelector(".service-row");
  if (!modalRow) return;
  const service = collectServiceRow(modalRow);
  service.url = normalizeServiceInputUrl(service.url);
  if (!service.name || !service.url) {
    showMessage("请填写服务名称和有效的访问地址", "error");
    return;
  }
  service.source = isNasUrl(service.url, configCache) ? "nas" : "";
  serviceRow(service);
  configCache = collect();
  closeServiceModal();
  showMessage("已添加导航，请点击保存", "success");
});
serviceModalClose.addEventListener("click", closeServiceModal);
serviceModalCancel.addEventListener("click", closeServiceModal);
sortServicesGrid.addEventListener("dragover", (event) => event.preventDefault());
sortServicesGrid.addEventListener("dragenter", (event) => {
  const dragging = sortServicesGrid.querySelector(".dragging");
  const target = event.target.closest(".sort-service-item");
  if (!dragging || !target || dragging === target) return;
  const items = [...sortServicesGrid.querySelectorAll(".sort-service-item")];
  const draggingIndex = items.indexOf(dragging);
  const targetIndex = items.indexOf(target);
  sortServicesGrid.insertBefore(dragging, draggingIndex < targetIndex ? target.nextSibling : target);
});
sortServicesSaveBtn.addEventListener("click", async () => {
  const services = sortedServicesFromGrid();
  await chrome.storage.local.set({ services });
  renderServiceRows(services);
  closeSortServicesModal();
  showMessage("导航排序已保存", "success");
});
sortServicesModalClose.addEventListener("click", closeSortServicesModal);
sortServicesCancelBtn.addEventListener("click", closeSortServicesModal);
sortServicesModal.addEventListener("click", (event) => {
  if (event.target === sortServicesModal) closeSortServicesModal();
});
paymentPreviewLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    openPaymentPreview();
  });
});
paymentPreviewClose.addEventListener("click", closePaymentPreview);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !paymentPreviewModal.hidden) closePaymentPreview();
});
popupSizeButtons.forEach((button) => {
  button.addEventListener("click", () => setPopupSize(button.dataset.popupSize));
});
accessModeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setAccessMode(button.dataset.accessMode);
    configCache = collect();
    rows.querySelectorAll(".service-row").forEach(updateRowSource);
  });
});
accessSwitchEnabled.addEventListener("change", () => {
  updateAccessSettingsVisibility();
  if (accessSwitchEnabled.checked) {
    redistributeAccessInputs(nasHost.value || configCache?.nasHost || "");
  }
  configCache = collect();
  rows.querySelectorAll(".service-row").forEach(updateRowSource);
});
[["internal", internalHost], ["external", externalHost]].forEach(([kind, input]) => {
  input.addEventListener("input", updateAddressHints);
  input.addEventListener("change", () => autoPlaceAccessAddress(kind));
  input.addEventListener("blur", () => autoPlaceAccessAddress(kind));
});
tabButtons.forEach((button) => {
  button.addEventListener("click", () => activateTab(button.dataset.tab));
});
exportConfigBtn.addEventListener("click", () => {
  const current = backupConfig(collect());
  const date = new Date().toISOString().slice(0, 10);
  downloadJson(`fnos-dashboard-config-${date}.json`, current);
  showMessage("配置已导出", "success");
});
importConfigBtn.addEventListener("click", () => {
  importConfigFile.value = "";
  importConfigFile.click();
});
importConfigFile.addEventListener("change", async () => {
  const file = importConfigFile.files?.[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await readFileAsText(file));
    const current = collect();
    const imported = configFromBackup(payload, current);
    const keepsLogin = Boolean(imported.isLoggedIn);
    const confirmed = window.confirm(keepsLogin
      ? "导入配置会覆盖当前个人导航、主题和访问设置。当前 NAS 连接信息未变化，将保留登录状态。确认导入吗？"
      : "导入配置会覆盖当前个人导航、主题和访问设置。由于 NAS 连接信息变化或当前未登录，导入后需要重新登录。确认导入吗？");
    if (!confirmed) return;
    configCache = imported;
    await saveConfig(imported);
    applyConfigToForm(await loadConfig());
    activateTab("system");
    showMessage(keepsLogin ? "配置已导入，登录状态已保留" : "配置已导入，请重新登录", keepsLogin ? "success" : "warning", 2800);
  } catch (error) {
    showMessage(error.message || "导入失败", "error", 3000);
  }
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".icon-popover") && !event.target.closest(".icon-preview") && !event.target.closest(".change-icon")) {
    document.querySelectorAll(".icon-popover").forEach((popover) => {
      popover.hidden = true;
      popover.closest(".service-row")?.classList.remove("icon-open");
    });
  }
});
rows.addEventListener("dragover", (event) => {
  event.preventDefault();
  const dragging = rows.querySelector(".dragging");
  if (!dragging) return;
  const afterElement = dragAfterElement(rows, event.clientY);
  if (!afterElement) rows.append(dragging);
  else rows.insertBefore(dragging, afterElement);
});

loadDockerBtn.addEventListener("click", async () => {
  showMessage("正在读取 Docker", "info", 0);
  const nextConfig = authenticationConfig(collect());
  const client = new FnosClient(nextConfig);
  try {
    await authenticateFnosClient(client, nextConfig);
    const result = await client.getDockerContainers();
    const existingKeys = new Set(collect().services.map((service) => serviceKey(service.url)));
    showMessage("正在获取服务图标", "info", 0);
    dockerCandidates = await withDockerServiceIcons(dockerServicesFromContainers(result.rsp || [], nextConfig));
    dockerCandidates.sort((a, b) => Number(existingKeys.has(serviceKey(a.url))) - Number(existingKeys.has(serviceKey(b.url))));
    renderDockerCandidates(dockerCandidates, existingKeys);
    openDockerModal();
    showMessage(`读取到 ${dockerCandidates.length} 个 Docker 入口`, "success");
  } catch (error) {
    showMessage(error.message || "读取失败", "error", 3000);
  } finally {
    client.close();
  }
});
dockerModalClose.addEventListener("click", closeDockerModal);
dockerCancelBtn.addEventListener("click", closeDockerModal);
dockerModal.addEventListener("click", (event) => {
  if (event.target === dockerModal) closeDockerModal();
});
dockerConfirmBtn.addEventListener("click", () => {
  const existingKeys = new Set(collect().services.map((service) => serviceKey(service.url)));
  const selected = [...dockerServiceList.querySelectorAll("input[type='checkbox']:checked:not(:disabled)")]
    .map((input) => dockerCandidates[Number(input.value)])
    .filter(Boolean)
    .filter((service) => !existingKeys.has(serviceKey(service.url)));
  selected.forEach((service) => serviceRow(service));
  configCache = { ...collect(), dockerServices: [] };
  showMessage(`已添加 ${selected.length} 个 Docker 入口`, "success");
  closeDockerModal();
});

logoutBtn.addEventListener("click", async () => {
  configCache = {
    ...collect(),
    password: "",
    fnosAuthSession: null,
    isLoggedIn: false,
    onboardingComplete: false
  };
  password.value = "";
  await saveConfig(configCache);
  showMessage("已退出登录", "success");
});

resetBtn.addEventListener("click", async () => {
  const confirmed = window.confirm("确认重置插件吗？账号、个人导航、忽略列表、主题和所有设置都会被清空，此操作不可恢复。");
  if (!confirmed) return;
  await chrome.storage.local.clear();
  configCache = { ...defaultConfig, services: [] };
  rows.innerHTML = "";
  displayName.value = "";
  nasHost.value = "";
  nasPort.value = defaultConfig.nasPort;
  username.value = "";
  password.value = "";
  setThemeMode("light");
  setPopupSize(defaultConfig.popupSize);
  logoAnimation.checked = defaultConfig.logoAnimation;
  contextMenuEnabled.checked = defaultConfig.contextMenuEnabled;
  refreshInterval.value = String(defaultConfig.refreshInterval);
  accessSwitchEnabled.checked = false;
  setAccessMode(defaultConfig.accessMode);
  internalHost.value = "";
  externalHost.value = "";
  internalPort.value = "";
  externalPort.value = "";
  updateAccessSettingsVisibility();
  updateAddressHints();
  showMessage("插件已重置", "success");
});

testBtn.addEventListener("click", async () => {
  showMessage("正在测试连接", "info", 0);
  const nextConfig = authenticationConfig(collect());
  const client = new FnosClient(nextConfig);
  try {
    await authenticateFnosClient(client, nextConfig);
    await client.getDashboard();
    showMessage("连接正常", "success");
  } catch (error) {
    showMessage(error.message || "连接失败", "error", 3000);
  } finally {
    client.close();
  }
});

init();
