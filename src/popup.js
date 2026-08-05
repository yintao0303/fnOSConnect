import { buildHttpBase, clearFnosAuthSession, isIpv6Address, loadConfig, normalizeAccessHost, resolveServiceUrl, resolveThemeMode, saveConfig, saveFnosAuthSession, systemShortcuts } from "./config.js";
import { FnosClient, TwoFactorRequiredError } from "./fnosClient.js";
import { iconByKey, iconPickerMarkup, iconVisualMarkup, serviceIconKey, setupIconPicker } from "./icons.js";
import { QbitClient } from "./qbitClient.js";
import "./style.css";
import fnosImage from "../images/fnos.png";
import movieImage from "../images/movie.png";
import photoImage from "../images/photo.png";
import iconCpu from "../images/icon-cpu.png";
import iconFnos from "../images/icon-fnos.png";
import iconGpu from "../images/icon-gpu.png";
import iconHarddisk from "../images/icon-harddisk.png";
import iconNet from "../images/icon-net.png";
import iconRam from "../images/icon-ram.png";
import internalNetworkIcon from "../images/neiwang.svg";
import externalNetworkIcon from "../images/waiwang.svg";
import expandSizeIcon from "../images/fangda.svg";
import shrinkSizeIcon from "../images/suoxiao.svg";
import sunIcon from "../images/sun.svg";
import moonIcon from "../images/moon.svg";
import systemThemeIcon from "../images/system.svg";

const shortcutImages = {
  "fnos-home": fnosImage,
  "fnos-media": movieImage,
  "fnos-photos": photoImage
};

const els = {
  loginView: document.querySelector("#loginView"),
  navSetupView: document.querySelector("#navSetupView"),
  dashboardView: document.querySelector("#dashboardView"),
  loginHeading: document.querySelector("#loginHeading"),
  loginForm: document.querySelector("#loginForm"),
  twoFactorForm: document.querySelector("#twoFactorForm"),
  twoFactorAccount: document.querySelector("#twoFactorAccount"),
  twoFactorDigits: [...document.querySelectorAll(".two-factor-digit")],
  twoFactorTrust: document.querySelector("#twoFactorTrust"),
  twoFactorMessage: document.querySelector("#twoFactorMessage"),
  twoFactorBack: document.querySelector("#twoFactorBackBtn"),
  loginBanner: document.querySelector("#loginBanner"),
  loginDisplayName: document.querySelector("#loginDisplayName"),
  loginHost: document.querySelector("#loginHost"),
  loginPort: document.querySelector("#loginPort"),
  loginUsername: document.querySelector("#loginUsername"),
  loginPassword: document.querySelector("#loginPassword"),
  setupBanner: document.querySelector("#setupBanner"),
  setupServiceRows: document.querySelector("#setupServiceRows"),
  setupAddServiceBtn: document.querySelector("#setupAddServiceBtn"),
  setupLoadDockerBtn: document.querySelector("#setupLoadDockerBtn"),
  setupFinishBtn: document.querySelector("#setupFinishBtn"),
  popupLogo: document.querySelector("#popupLogo"),
  nasName: document.querySelector("#nasName"),
  onlineDot: document.querySelector("#onlineDot"),
  lastUpdated: document.querySelector("#lastUpdated"),
  options: document.querySelector("#optionsBtn"),
  theme: document.querySelector("#themeBtn"),
  size: document.querySelector("#sizeBtn"),
  accessMode: document.querySelector("#accessModeBtn"),
  quickActions: document.querySelector("#quickActions"),
  resourceToggle: document.querySelector("#resourceToggle"),
  resourceDetails: document.querySelector("#resourceDetails"),
  summaryDiskRead: document.querySelector("#summaryDiskRead"),
  summaryDiskWrite: document.querySelector("#summaryDiskWrite"),
  summaryNetUp: document.querySelector("#summaryNetUp"),
  summaryNetDown: document.querySelector("#summaryNetDown"),
  summaryCpu: document.querySelector("#summaryCpu"),
  summaryMem: document.querySelector("#summaryMem"),
  uptimeIcon: document.querySelector("#uptimeIcon"),
  cpuIcon: document.querySelector("#cpuIcon"),
  memIcon: document.querySelector("#memIcon"),
  netIcon: document.querySelector("#netIcon"),
  gpuIcon: document.querySelector("#gpuIcon"),
  diskIcon: document.querySelector("#diskIcon"),
  resourceName: document.querySelector("#resourceName"),
  uptimeValue: document.querySelector("#uptimeValue"),
  cpuValue: document.querySelector("#cpuValue"),
  cpuBar: document.querySelector("#cpuBar"),
  cpuTemp: document.querySelector("#cpuTemp"),
  memValue: document.querySelector("#memValue"),
  memBar: document.querySelector("#memBar"),
  memUsed: document.querySelector("#memUsed"),
  gpuValue: document.querySelector("#gpuValue"),
  gpuTemp: document.querySelector("#gpuTemp"),
  diskRead: document.querySelector("#diskRead"),
  diskWrite: document.querySelector("#diskWrite"),
  netDown: document.querySelector("#netDown"),
  netUp: document.querySelector("#netUp"),
  services: document.querySelector("#services"),
  containers: document.querySelector("#containers")
};

let activeConfig = null;
let refreshTimer = null;
let refreshInFlight = false;
let setupAutoLoaded = false;
let resourceExpanded = false;
let resourceCollapseTimer = null;
let sharedFnosClient = null;
let sharedFnosClientKey = "";
let sharedFnosLogin = null;
let pendingTwoFactorConfig = null;
let twoFactorSubmitting = false;
const expandedQbitServices = new Set();
const popupSizeOptions = [
  { value: "small", icon: expandSizeIcon, title: "当前小尺寸，点击切到大尺寸" },
  { value: "large", icon: shrinkSizeIcon, title: "当前大尺寸，点击切回小尺寸" }
];
const themeModeOptions = ["light", "dark", "system"];

const serviceProfiles = [
  { keys: ["qbittorrent", "qbit", "qb"], name: "qBittorrent", color: "#16a34a", icon: "Q", iconKey: "qbittorrent" },
  { keys: ["jellyfin"], name: "Jellyfin", color: "#7c3aed", icon: "J", iconKey: "jellyfin" },
  { keys: ["plex"], name: "Plex", color: "#f59e0b", icon: "P", iconKey: "plex" },
  { keys: ["alist"], name: "Alist", color: "#0891b2", icon: "A", iconKey: "alist" },
  { keys: ["qinglong", "ql"], name: "青龙", color: "#0f766e", icon: "青", iconKey: "bot" },
  { keys: ["emby"], name: "Emby", color: "#65a30d", icon: "E", iconKey: "emby" },
  { keys: ["aria2"], name: "Aria2", color: "#dc2626", icon: "A", iconKey: "aria2" },
  { keys: ["homeassistant", "home-assistant"], name: "Home Assistant", color: "#0284c7", icon: "H", iconKey: "home-assistant" },
  { keys: ["immich"], name: "Immich", color: "#db2777", icon: "I", iconKey: "immich" },
  { keys: ["navidrome"], name: "Navidrome", color: "#9333ea", icon: "N", iconKey: "navidrome" }
];

function setBanner(element, text, tone = "muted") {
  element.className = `banner ${tone}`;
  element.textContent = text;
  element.hidden = false;
}

function setTwoFactorMessage(text = "", tone = "muted") {
  els.twoFactorMessage.textContent = text;
  els.twoFactorMessage.className = `two-factor-message ${tone}`;
  els.twoFactorMessage.hidden = !text;
}

function clearTwoFactorCode() {
  els.twoFactorDigits.forEach((input) => {
    input.value = "";
    input.disabled = false;
  });
}

function twoFactorCode() {
  return els.twoFactorDigits.map((input) => input.value).join("");
}

function submitTwoFactorWhenComplete() {
  if (!twoFactorSubmitting && /^\d{6}$/.test(twoFactorCode())) {
    els.twoFactorForm.requestSubmit();
  }
}

function fillTwoFactorDigits(value, startIndex = 0) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return;
  digits.split("").forEach((digit, offset) => {
    const input = els.twoFactorDigits[startIndex + offset];
    if (input) input.value = digit;
  });
  const nextIndex = Math.min(startIndex + digits.length, els.twoFactorDigits.length - 1);
  els.twoFactorDigits[nextIndex]?.focus();
  submitTwoFactorWhenComplete();
}

function fnosConnectionKey(config) {
  return [config.endpoint || `${config.nasHost}:${config.nasPort}`, config.username, config.deviceId].join("\n");
}

function resetFnosClient(client = null) {
  if (client && sharedFnosClient !== client) {
    client.close();
    return;
  }
  sharedFnosClient?.close();
  sharedFnosClient = null;
  sharedFnosClientKey = "";
  sharedFnosLogin = null;
}

async function persistFnosAuthSession(client, config) {
  const session = client.getAuthSession();
  if (!session) return;
  config.fnosAuthSession = session;
  if (activeConfig) activeConfig = { ...activeConfig, fnosAuthSession: session };
  await saveFnosAuthSession(session);
}

async function authenticatedFnosClient(config) {
  const key = fnosConnectionKey(config);
  if (sharedFnosClientKey === key && sharedFnosClient?.isAuthenticated()) {
    return sharedFnosClient;
  }
  if (sharedFnosClientKey === key && sharedFnosLogin) {
    return sharedFnosLogin;
  }

  resetFnosClient();
  const client = new FnosClient(config);
  sharedFnosClient = client;
  sharedFnosClientKey = key;
  sharedFnosLogin = (async () => {
    await client.connect();
    await client.authenticate(config.fnosAuthSession);
    await persistFnosAuthSession(client, config);
    return client;
  })();

  try {
    return await sharedFnosLogin;
  } catch (error) {
    if (!(error instanceof TwoFactorRequiredError)) {
      resetFnosClient(client);
    }
    throw error;
  } finally {
    sharedFnosLogin = null;
  }
}

function showCredentialLogin(config = activeConfig) {
  pendingTwoFactorConfig = null;
  twoFactorSubmitting = false;
  els.loginHeading.textContent = "连接飞牛";
  els.loginForm.hidden = false;
  els.twoFactorForm.hidden = true;
  clearTwoFactorCode();
  els.twoFactorTrust.checked = false;
  setTwoFactorMessage();
  if (config) fillLogin(config);
}

function showTwoFactor(config) {
  pendingTwoFactorConfig = config;
  twoFactorSubmitting = false;
  activeConfig = config;
  stopRealtime();
  applyTheme(config);
  applyPopupSize(config);
  els.loginView.hidden = false;
  els.navSetupView.hidden = true;
  els.dashboardView.hidden = true;
  els.loginHeading.textContent = "二次验证";
  els.loginForm.hidden = true;
  els.twoFactorForm.hidden = false;
  els.twoFactorAccount.textContent = config.username || "当前账号";
  clearTwoFactorCode();
  els.twoFactorTrust.checked = true;
  setTwoFactorMessage();
  if (!config.onboardingComplete) setupAutoLoaded = false;
  els.loginBanner.hidden = true;
  requestAnimationFrame(() => els.twoFactorDigits[0]?.focus());
}

async function finishAuthentication(config) {
  const nextConfig = config.isLoggedIn
    ? config
    : { ...config, isLoggedIn: true, onboardingComplete: false };
  if (!config.isLoggedIn) {
    await saveConfig(nextConfig);
  }
  const savedConfig = await loadConfig();
  pendingTwoFactorConfig = null;
  els.loginForm.hidden = false;
  els.twoFactorForm.hidden = true;
  setBanner(els.loginBanner, "登录成功", "ok");
  if (savedConfig.onboardingComplete) showDashboard(savedConfig);
  else showSetup(savedConfig);
}

function handleTwoFactor(error, config) {
  if (!(error instanceof TwoFactorRequiredError)) return false;
  showTwoFactor(config);
  return true;
}

function applyTheme(config) {
  const darkMode = resolveThemeMode(config.themeMode, config.darkMode) === "dark";
  document.body.classList.toggle("dark", darkMode);
  if (!els.theme) return;
  const followsSystem = config.themeMode === "system";
  const currentMode = followsSystem ? "跟随系统" : darkMode ? "深色" : "浅色";
  const nextMode = themeModeOptions[(themeModeOptions.indexOf(config.themeMode) + 1) % themeModeOptions.length] || "light";
  const nextModeLabel = nextMode === "system" ? "跟随系统" : nextMode === "dark" ? "深色" : "浅色";
  els.theme.title = `当前${currentMode}${followsSystem ? `（系统为${darkMode ? "深色" : "浅色"}）` : ""}，点击切换为${nextModeLabel}`;
  els.theme.setAttribute("aria-label", els.theme.title);
  els.theme.innerHTML = `<img src="${followsSystem ? systemThemeIcon : darkMode ? moonIcon : sunIcon}" alt="" />`;
}

function normalizePopupSize(size = "small") {
  return popupSizeOptions.some((item) => item.value === size) ? size : "small";
}

function applyPopupSize(config) {
  const size = normalizePopupSize(config.popupSize);
  document.body.dataset.popupSize = size;
  if (!els.size) return;
  const current = popupSizeOptions.find((item) => item.value === size);
  els.size.innerHTML = `<img src="${current.icon}" alt="" />`;
  els.size.title = current.title;
  els.size.setAttribute("aria-label", current.title);
}

function applyLogoAnimation(config) {
  els.popupLogo?.classList.toggle("animation-enabled", config.logoAnimation !== false);
  els.popupLogo?.classList.remove("glitch");
}

function setLogoConnectionState(ok) {
  if (!els.popupLogo) return;
  els.popupLogo.classList.toggle("glitch", activeConfig?.logoAnimation !== false && ok === false);
}

function nextPopupSize(size = "small") {
  const currentIndex = popupSizeOptions.findIndex((item) => item.value === normalizePopupSize(size));
  return popupSizeOptions[(currentIndex + 1) % popupSizeOptions.length].value;
}

function percent(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(0, Math.min(100, number));
}

function setMetric(valueEl, barEl, value) {
  const pct = percent(value);
  const metric = valueEl.closest(".metric");
  valueEl.textContent = pct === null ? "--" : `${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
  if (barEl) barEl.style.width = `${pct ?? 0}%`;
  metric?.style.setProperty("--metric-value", pct ?? 0);
  metric?.classList.toggle("load-warning", pct !== null && pct >= 70 && pct < 90);
  metric?.classList.toggle("load-danger", pct !== null && pct >= 90);
}

function formatPercent(value) {
  const pct = percent(value);
  return pct === null ? "--" : `${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
}

function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value)) return "--";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unit]}`;
}

function formatSpeed(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "--";
  return `${formatBytes(n)}/s`;
}

function formatDuration(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value)) return "--";
  const days = Math.floor(value / 86400);
  const hours = Math.floor((value % 86400) / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  return `${days} 天 ${hours} 时 ${minutes} 分`;
}

function formatTemperature(value) {
  const temp = Number(value);
  return Number.isFinite(temp) && temp > 0 ? `${temp.toFixed(0)}°C` : "--";
}

function findFirstNumber(data, keys) {
  const stack = [data];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== "object") continue;
    for (const key of keys) {
      if (Number.isFinite(Number(current[key]))) return Number(current[key]);
    }
    Object.values(current).forEach((value) => stack.push(value));
  }
  return null;
}

function findNumbersByKey(data, keyPattern) {
  const values = [];
  const stack = [data];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== "object") continue;
    for (const [key, value] of Object.entries(current)) {
      if (keyPattern.test(key) && Number.isFinite(Number(value))) values.push(Number(value));
      if (value && typeof value === "object") stack.push(value);
    }
  }
  return values;
}

function storageItems(storage) {
  const items = storage?.stor || storage?.data?.stor || storage?.storage || storage?.rsp || [];
  return Array.isArray(items) ? items : [items].filter(Boolean);
}

function parseStorage(storage) {
  const list = storageItems(storage);
  let used = 0;
  let total = 0;
  for (const item of list) {
    const size = Number(item?.fssize ?? item?.total ?? item?.size ?? 0);
    const free = Number(item?.frsize ?? item?.free ?? item?.avail ?? 0);
    if (size > 0) {
      total += size;
      used += Math.max(0, size - free);
    }
  }
  if (!total) {
    const pct = findFirstNumber(storage, ["percent", "usedPercent", "usage"]);
    return { pct, label: pct === null ? "--" : `${pct.toFixed(0)}%` };
  }
  return { pct: (used / total) * 100, label: `${formatBytes(used)} / ${formatBytes(total)}` };
}

function parseNetwork(dashboard) {
  const source = dashboard.network || dashboard.general;
  const down = findFirstNumber(source, ["rx", "recv", "receive", "download", "down", "read", "netRx", "networkRx"]);
  const up = findFirstNumber(source, ["tx", "sent", "transmit", "upload", "up", "write", "netTx", "networkTx"]);
  const rxValues = findNumbersByKey(source, /rx|recv|receive|download|down/i);
  const txValues = findNumbersByKey(source, /tx|sent|transmit|upload|up/i);
  return {
    down: down ?? rxValues.reduce((sum, item) => sum + item, 0),
    up: up ?? txValues.reduce((sum, item) => sum + item, 0)
  };
}

function parseMemory(dashboard) {
  const mem = dashboard.mem?.data?.mem || dashboard.mem?.mem || dashboard.mem?.data || {};
  const used = Number(mem.used);
  const total = Number(mem.total);
  const pct = Number.isFinite(used) && Number.isFinite(total) && total > 0
    ? (used / total) * 100
    : findFirstNumber(dashboard.general, ["memPercent", "memory", "mem"]);
  return {
    used,
    pct
  };
}

function parseCpu(dashboard) {
  const cpuData = dashboard.cpu?.data?.cpu || dashboard.cpu?.cpu || {};
  const busy = findFirstNumber(cpuData, ["all", "busy"]) ?? findFirstNumber(dashboard.general, ["cpuBusy", "cpu", "busy"]);
  const temp = findFirstNumber(cpuData, ["temp", "temperature"]) ?? findFirstNumber(dashboard.general, ["cpuTemperature", "cpuTemp"]);
  return { busy, temp };
}

function parseGpu(dashboard) {
  const gpu = dashboard.gpu?.data?.gpu?.[0] || dashboard.gpu?.gpu?.[0] || {};
  const temp = Number(gpu.temp ?? gpu.temperature);
  return {
    busy: Number.isFinite(Number(gpu.busy)) ? Number(gpu.busy) : null,
    temp: Number.isFinite(temp) && temp > 0 ? temp : null
  };
}

function parseDiskSpeed(dashboard) {
  const disks = dashboard.disk?.data?.disk || dashboard.disk?.disk || [];
  const total = Array.isArray(disks)
    ? disks.reduce((sum, disk) => ({
      read: sum.read + (Number(disk.read) || 0),
      write: sum.write + (Number(disk.write) || 0)
    }), { read: 0, write: 0 })
    : { read: 0, write: 0 };
  return {
    read: total.read || findFirstNumber(dashboard.general, ["read", "storeRead"]) || 0,
    write: total.write || findFirstNumber(dashboard.general, ["write", "storeWrite"]) || 0
  };
}

function setResourceIcons() {
  els.uptimeIcon.src = iconFnos;
  els.cpuIcon.src = iconCpu;
  els.memIcon.src = iconRam;
  els.netIcon.src = iconNet;
  els.gpuIcon.src = iconGpu;
  els.diskIcon.src = iconHarddisk;
}

function setResourceExpanded(expanded) {
  resourceExpanded = expanded;
  clearTimeout(resourceCollapseTimer);
  els.resourceToggle.setAttribute("aria-expanded", String(expanded));
  els.resourceToggle.classList.toggle("expanded", expanded);
  if (expanded) {
    els.resourceDetails.hidden = false;
    requestAnimationFrame(() => {
      els.resourceDetails.classList.add("expanded");
    });
    return;
  }
  els.resourceDetails.classList.remove("expanded");
  resourceCollapseTimer = setTimeout(() => {
    if (!resourceExpanded) els.resourceDetails.hidden = true;
  }, 220);
}

function escapeAttr(value = "") {
  return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function serviceProfile(name = "", image = "") {
  const raw = `${name} ${image}`.toLowerCase();
  return serviceProfiles.find((profile) => profile.keys.some((key) => raw.includes(key))) || null;
}

function serviceIcon(service) {
  if (service.icon) return service.icon;
  const profile = serviceProfile(service.name);
  if (profile) return profile.icon;
  return (service.name || "S").slice(0, 1).toUpperCase();
}

function iconMarkup(service, className = "service-icon") {
  if (service.iconData) {
    return `<span class="${className} image-icon"><img src="${service.iconData}" alt="" /></span>`;
  }
  const icon = iconByKey(service.iconKey || serviceIconKey(service.name) || serviceProfile(service.name)?.iconKey);
  if (icon?.image) return `<span class="${className} image-icon"><img src="${icon.image}" alt="" /></span>`;
  if (icon?.svg) return `<span class="${className} svg-icon">${icon.svg}</span>`;
  return `<span class="${className}">${escapeAttr(serviceIcon(service))}</span>`;
}

function faviconUrl(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}/favicon.ico`;
  } catch {
    return "";
  }
}

function serviceKey(url = "") {
  try {
    return new URL(url).origin.toLowerCase();
  } catch {
    return String(url || "").trim().toLowerCase();
  }
}

function normalizeQbitConfig(value = {}) {
  if (!value || typeof value !== "object") {
    return { enabled: false, username: "", password: "", limit: 3, downloadingOnly: false };
  }
  return {
    enabled: Boolean(value.enabled),
    username: String(value.username || "").trim(),
    password: String(value.password || ""),
    limit: Math.min(5, Math.max(1, Number(value.limit) || 3)),
    downloadingOnly: value.downloadingOnly === true
  };
}

function isQbitService(service = {}) {
  const raw = `${service.name || ""} ${service.url || ""} ${service.iconKey || ""}`.toLowerCase();
  return raw.includes("qbittorrent") || raw.includes("qbit") || raw.includes("qb");
}

function hostFromAddress(value) {
  return normalizeAccessHost(value);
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
  if (!host) return { type: "", host };
  const ipv4 = parseIpv4(host);
  if (ipv4) return { type: isPrivateIpv4(ipv4) ? "internal" : "external", host };
  if (isIpv6Address(host)) {
    const normalized = host.toLowerCase();
    const first = normalized.split(":")[0];
    const internal = normalized === "::" || normalized === "::1"
      || first.startsWith("fc") || first.startsWith("fd")
      || /^fe[89ab]/.test(first) || /^fe[c-f]/.test(first);
    return { type: internal ? "internal" : "external", host };
  }
  return { type: "external", host };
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

function serviceColor(service) {
  return service.color || serviceProfile(service.name)?.color || "#2563eb";
}

function serviceDisplayName(name, image) {
  const profile = serviceProfile(name, image);
  return profile?.name || name;
}

function renderQuickActions(config) {
  els.quickActions.innerHTML = "";
  for (const action of systemShortcuts(config)) {
    const displayAction = { ...action, iconData: shortcutImages[action.id] || action.iconData };
    const link = document.createElement("a");
    link.className = "quick-action";
    link.href = action.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.style.setProperty("--accent", action.color);
    link.innerHTML = `${iconMarkup(displayAction, "quick-icon")}<strong>${action.name}</strong>`;
    els.quickActions.append(link);
  }
}

function animateServiceLayout(mutator) {
  const cards = [...els.services.querySelectorAll(".service")];
  const before = new Map(cards.map((card) => [card.dataset.serviceId || card.dataset.serviceIndex, card.getBoundingClientRect()]));
  mutator();
  const afterCards = [...els.services.querySelectorAll(".service")];
  afterCards.forEach((card) => {
    const key = card.dataset.serviceId || card.dataset.serviceIndex;
    const first = before.get(key);
    if (!first) return;
    const last = card.getBoundingClientRect();
    const dx = first.left - last.left;
    const dy = first.top - last.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    card.animate([
      { transform: `translate(${dx}px, ${dy}px)` },
      { transform: "translate(0, 0)" }
    ], {
      duration: 320,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)"
    });
  });
}

function serviceGridColumns(config) {
  return normalizePopupSize(config.popupSize) === "large" ? 7 : 4;
}

function resolvedServiceId(service, index, config) {
  return serviceKey(resolveServiceUrl(service, config)) || String(index);
}

function orderedServicesForGrid(services, config) {
  const columns = serviceGridColumns(config);
  const entries = services.map((service, index) => ({ service, index }));
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const qbit = normalizeQbitConfig(entry.service.qbit);
    const serviceId = resolvedServiceId(entry.service, entry.index, config);
    const expanded = qbit.enabled && isQbitService(entry.service) && expandedQbitServices.has(serviceId);
    if (!expanded) continue;
    const rowStart = Math.floor(i / columns) * columns;
    if (i <= rowStart) continue;
    entries.splice(i, 1);
    entries.splice(rowStart, 0, entry);
    i = rowStart;
  }
  return entries;
}

function renderServices(config) {
  const services = config.services || [];
  els.services.innerHTML = "";
  if (!services.length) {
    els.services.innerHTML = `
      <div class="popup-empty-state nav-empty-state">
        <div class="nav-empty-visual" aria-hidden="true">
          <span class="nav-empty-ring"></span>
          <span class="nav-empty-ring"></span>
          <span class="nav-empty-ring"></span>
          <span class="nav-empty-logo"></span>
        </div>
        <strong>还没有个人导航</strong>
        <p>在设置页添加 NAS 应用、Docker 服务或常用网站后，会显示在这里。</p>
      </div>
    `;
    return;
  }
  orderedServicesForGrid(services, config).forEach(({ service, index }) => {
    const displayService = { ...service, url: resolveServiceUrl(service, config) };
    const qbit = normalizeQbitConfig(service.qbit);
    const qbitEnabled = qbit.enabled && isQbitService(service);
    const serviceId = resolvedServiceId(service, index, config);
    const expanded = qbitEnabled && expandedQbitServices.has(serviceId);
    const link = document.createElement("a");
    link.className = `service${qbitEnabled ? " qbit-service" : ""}${expanded ? " expanded" : ""}`;
    link.href = displayService.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.dataset.url = displayService.url;
    link.dataset.serviceIndex = String(index);
    link.dataset.serviceId = serviceId;
    link.style.setProperty("--accent", serviceColor(service));
    link.innerHTML = `
      <div class="service-main">
        ${iconMarkup(displayService)}
        <strong>${escapeAttr(service.name || "服务")}</strong>
      </div>
      ${qbitEnabled ? `
        <button class="qbit-expand" type="button" aria-label="${expanded ? "收起下载任务" : "展开下载任务"}" title="${expanded ? "收起下载任务" : "展开下载任务"}">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M7.293 5.293a1 1 0 011.414 0l5 5a1 1 0 010 1.414l-5 5a1 1 0 11-1.414-1.414L11.586 11 7.293 6.707a1 1 0 010-1.414zm6 0a1 1 0 011.414 0l5 5a1 1 0 010 1.414l-5 5a1 1 0 11-1.414-1.414L17.586 11l-4.293-4.293a1 1 0 010-1.414z"></path></svg>
        </button>
        <div class="qbit-widget"><span>读取下载任务中</span></div>
      ` : ""}
    `;
    els.services.append(link);
    if (qbitEnabled) {
      link.querySelector(".qbit-expand").addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const nextExpanded = !expandedQbitServices.has(serviceId);
        animateServiceLayout(() => {
          if (nextExpanded) expandedQbitServices.add(serviceId);
          else expandedQbitServices.delete(serviceId);
          renderServices(config);
        });
      });
    }
    if (qbitEnabled && expanded) {
      updateQbitWidget(link, displayService, qbit);
    }
  });
}

function formatEta(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value < 0 || value >= 8640000) return "--";
  if (value < 60) return "<1m";
  const minutes = Math.round(value / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h${rest}m` : `${hours}h`;
}

function qbitStateLabel(state = "") {
  const value = String(state || "").toLowerCase();
  if (value.includes("downloading")) return "下载中";
  if (value.includes("uploading") || value.includes("stalledup")) return "做种";
  if (value.includes("paused")) return "暂停";
  if (value.includes("checking")) return "校验";
  if (value.includes("queued")) return "排队";
  if (value.includes("error")) return "错误";
  return value || "--";
}

function isQbitDownloading(torrent = {}) {
  const state = String(torrent.state || "").toLowerCase();
  return state.includes("downloading") || state.includes("forceddl") || state.includes("stalleddl") || state.includes("metadl");
}

function qbitAddedTime(torrent = {}) {
  const value = Number(torrent.added_on ?? torrent.addedOn ?? torrent.additionDate ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function sortQbitTorrents(torrents = []) {
  return [...torrents].sort((a, b) => {
    const aDownloading = isQbitDownloading(a);
    const bDownloading = isQbitDownloading(b);
    if (aDownloading !== bDownloading) return aDownloading ? -1 : 1;
    return qbitAddedTime(b) - qbitAddedTime(a);
  });
}

function qbitTorrentSize(torrent = {}) {
  const value = Number(torrent.size ?? torrent.total_size ?? torrent.totalSize ?? 0);
  return Number.isFinite(value) && value > 0 ? formatBytes(value) : "--";
}

function qbitTorrentSpeed(torrent = {}) {
  const down = Number(torrent.dlspeed ?? torrent.downloadSpeed ?? torrent.download_speed ?? 0);
  const up = Number(torrent.upspeed ?? torrent.uploadSpeed ?? torrent.upload_speed ?? 0);
  return {
    down: Number.isFinite(down) ? down : 0,
    up: Number.isFinite(up) ? up : 0
  };
}

function qbitTorrentRows(torrents, limit) {
  return sortQbitTorrents(torrents).slice(0, limit).map((torrent) => {
    const progress = percent((Number(torrent.progress) || 0) * 100) ?? 0;
    const progressTone = progress < 35 ? " low" : "";
    const speed = qbitTorrentSpeed(torrent);
    return `
      <div class="qbit-task">
        <span class="qbit-task-name" title="${escapeAttr(torrent.name || "未命名任务")}">${escapeAttr(torrent.name || "未命名任务")}</span>
        <span class="qbit-task-speed" title="下载 ${formatSpeed(speed.down)}，上传 ${formatSpeed(speed.up)}">
          <b>↓ ${formatSpeed(speed.down)}</b>
          <b>↑ ${formatSpeed(speed.up)}</b>
        </span>
        <span class="qbit-task-size">${qbitTorrentSize(torrent)}</span>
        <span class="qbit-progress${progressTone}">
          <span class="qbit-progress-track"><span class="qbit-progress-fill" style="width: ${progress.toFixed(1)}%"></span></span>
          <b>${progress.toFixed(0)}%</b>
        </span>
      </div>
    `;
  }).join("");
}

async function updateQbitWidget(card, service, qbit) {
  const widget = card.querySelector(".qbit-widget");
  if (!widget) return;
  try {
    const client = new QbitClient({
      baseUrl: service.url,
      username: qbit.username,
      password: qbit.password
    });
    const summary = await client.getSummary({ downloadingOnly: qbit.downloadingOnly });
    if (!card.isConnected) return;
    const torrents = summary.torrents || [];
    const allTorrents = summary.allTorrents || torrents;
    const transfer = summary.transfer || {};
    const downloading = allTorrents.filter(isQbitDownloading).length;
    const seeding = allTorrents.filter((torrent) => {
      const state = String(torrent.state || "").toLowerCase();
      return state.includes("upload") || state.includes("stalledup");
    }).length;
    widget.innerHTML = `
      <div class="qbit-speeds">
        <span>↓ ${formatSpeed(transfer.dl_info_speed)}</span>
        <span>↑ ${formatSpeed(transfer.up_info_speed)}</span>
      </div>
      <div class="qbit-counts">
        <span>下载 ${downloading}</span>
        <span>做种 ${seeding}</span>
        <span>${qbit.downloadingOnly ? "下载中" : "全部"} ${torrents.length}</span>
      </div>
      ${torrents.length ? qbitTorrentRows(torrents, qbit.limit) : '<div class="qbit-empty">暂无下载任务</div>'}
    `;
  } catch (error) {
    if (!card.isConnected) return;
    widget.innerHTML = `<span class="qbit-error">${escapeAttr(error.message || "qBittorrent 读取失败")}</span>`;
  }
}

function refreshQbitWidgets(config) {
  [...els.services.querySelectorAll(".qbit-service.expanded")].forEach((card) => {
    const index = Number(card.dataset.serviceIndex);
    const service = config.services?.[index];
    const qbit = normalizeQbitConfig(service?.qbit);
    if (!service || !qbit.enabled) return;
    updateQbitWidget(card, { ...service, url: resolveServiceUrl(service, config) }, qbit);
  });
}

function serviceRow(service = { name: "", url: "", color: "#2563eb" }) {
  const row = document.createElement("div");
  row.className = "service-row";
  row.dataset.source = service.source || (isNasUrl(service.url, activeConfig) ? "nas" : "");
  row.dataset.iconData = service.iconData || "";
  row.dataset.previewFallback = serviceIcon(service);
  row.innerHTML = `
    <div class="sort-actions">
      <button type="button" class="move up" title="上移">↑</button>
      <button type="button" class="move down" title="下移">↓</button>
    </div>
    <div class="service-icon-edit">
      <button type="button" class="icon-preview" title="管理图标"></button>
      <button type="button" class="change-icon" title="管理图标">更改图标</button>
    </div>
    <div class="service-fields">
      <input class="service-name" placeholder="名称" value="${escapeAttr(service.name)}" />
      <input class="service-url" placeholder="http://nas:端口" value="${escapeAttr(service.url)}" />
    </div>
    <input class="service-icon-key" type="hidden" value="${escapeAttr(service.iconKey || "")}" />
    <div class="icon-popover" hidden></div>
    <input class="service-icon-file" type="file" accept="image/*" hidden />
    <button type="button" class="remove" title="删除">×</button>
  `;
  updateRowIconPreview(row);
  renderIconPopover(row);
  row.querySelector(".remove").addEventListener("click", () => row.remove());
  row.querySelector(".up").addEventListener("click", () => row.previousElementSibling?.before(row));
  row.querySelector(".down").addEventListener("click", () => row.nextElementSibling?.after(row));
  row.querySelector(".icon-preview").addEventListener("click", () => toggleIconPopover(row));
  row.querySelector(".change-icon").addEventListener("click", () => toggleIconPopover(row));
  row.querySelector(".service-icon-file").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    row.dataset.iconData = await readFileAsDataUrl(file);
    updateRowIconPreview(row);
    renderIconPopover(row);
  });
  els.setupServiceRows.append(row);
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
  preview.innerHTML = iconVisualMarkup(iconByKey(iconKey), row.dataset.previewFallback || "S");
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function collectSetupServices() {
  return [...els.setupServiceRows.querySelectorAll(".service-row")]
    .map((row) => ({
        name: row.querySelector(".service-name").value.trim(),
        url: row.querySelector(".service-url").value.trim(),
        iconKey: row.querySelector(".service-icon-key").value,
        iconData: row.dataset.iconData || "",
        source: rowSource(row, activeConfig)
      }))
    .filter((item) => item.name && item.url);
}

function renderSetup(config) {
  els.setupServiceRows.innerHTML = "";
  (config.services || []).forEach(serviceRow);
}

function publicPorts(container) {
  return (container.Ports || [])
    .filter((port) => port.PublicPort && port.Type === "tcp")
    .map((port) => Number(port.PublicPort));
}

function publicPortLabels(container) {
  return (container.Ports || [])
    .filter((port) => port.PublicPort)
    .map((port) => `${port.PublicPort}${port.PrivatePort ? `:${port.PrivatePort}` : ""}/${port.Type || "tcp"}`);
}

function containerName(container) {
  const first = Array.isArray(container.Names) ? container.Names[0] : "";
  return (first || container.Project || container.Image || "Docker").replace(/^\//, "");
}

function shortImageName(image = "") {
  const value = String(image || "").split("@")[0];
  const last = value.split("/").pop() || value || "unknown";
  return last.length > 32 ? `${last.slice(0, 29)}...` : last;
}

function containerStatus(container = {}) {
  const state = container.State || "";
  const status = container.Status || container.State || "";
  if (state === "running") return { text: "运行中", tone: "ok" };
  if (state === "exited") return { text: "已停止", tone: "bad" };
  if (state === "paused") return { text: "已暂停", tone: "warn" };
  return { text: status || "--", tone: state ? "warn" : "ok" };
}

function containerIcon(container) {
  const rawName = containerName(container);
  const key = serviceIconKey(rawName, container.Image) || serviceProfile(rawName, container.Image)?.iconKey || "docker";
  const icon = iconByKey(key) || iconByKey("docker");
  return iconVisualMarkup(icon, serviceProfile(rawName, container.Image)?.icon || rawName.slice(0, 1).toUpperCase());
}

function dockerServicesFromContainers(containers, config) {
  const base = buildHttpBase(config).replace(/:\d+$/, "");
  return containers.flatMap((container) => {
    if (container.State && container.State !== "running") return [];
    return publicPorts(container).map((port) => {
      const rawName = containerName(container);
      return {
        name: serviceDisplayName(rawName, container.Image),
        url: `${base}:${port}`,
        color: serviceProfile(rawName, container.Image)?.color || "#0f766e",
        icon: serviceProfile(rawName, container.Image)?.icon,
        iconKey: serviceIconKey(rawName, container.Image) || serviceProfile(rawName, container.Image)?.iconKey || "docker",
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

function renderContainers(containers, stats) {
  const running = (containers || []).filter((container) => !container.State || container.State === "running");
  const statMap = stats?.rsp || {};
  const containerLimit = activeConfig?.popupSize === "large" ? 10 : 6;
  els.containers.innerHTML = "";
  if (!running.length) {
    els.containers.innerHTML = `
      <div class="popup-empty-state nav-empty-state container-empty-state">
        <div class="nav-empty-visual" aria-hidden="true">
          <span class="nav-empty-ring"></span>
          <span class="nav-empty-ring"></span>
          <span class="nav-empty-ring"></span>
          <span class="nav-empty-logo"></span>
        </div>
        <strong>快去fnos里创建你的第一个容器服务吧</strong>
      </div>
    `;
    return;
  }
  for (const container of running.slice(0, containerLimit)) {
    const id = container.Id;
    const stat = statMap[id] || {};
    const cpu = Number(stat.cpuUsage);
    const mem = Number(stat.usedMem);
    const status = containerStatus(container);
    const ports = publicPortLabels(container);
    const displayName = serviceDisplayName(containerName(container), container.Image);
    const row = document.createElement("div");
    row.className = "container-card";
    row.innerHTML = `
      <div class="container-main">
        <span class="container-icon">${containerIcon(container)}</span>
        <div class="container-copy">
          <strong>${escapeAttr(displayName)}</strong>
          <small>${escapeAttr(shortImageName(container.Image))}</small>
        </div>
        <span class="container-state ${status.tone}">${escapeAttr(status.text)}</span>
      </div>
      <div class="container-meta">
        <span><b>CPU</b>${Number.isFinite(cpu) ? `${(cpu * 100).toFixed(1)}%` : "--"}</span>
        <span><b>内存</b>${Number.isFinite(mem) ? formatBytes(mem) : "--"}</span>
        <span><b>端口</b>${ports.length ? escapeAttr(ports.slice(0, 2).join(", ")) : "--"}</span>
      </div>
    `;
    els.containers.append(row);
  }
}

async function readDashboard(config) {
  if (refreshInFlight) return;
  refreshInFlight = true;
  els.onlineDot.className = "status-dot pending";
  setLogoConnectionState(null);
  if (els.lastUpdated) els.lastUpdated.textContent = "正在刷新";
  try {
    const client = await authenticatedFnosClient(config);
    const [dashboard, containersResult] = await Promise.all([
      client.getDashboard(),
      client.getDockerContainers().catch(() => ({ rsp: [] }))
    ]);
    const cpu = parseCpu(dashboard);
    const mem = parseMemory(dashboard);
    const net = parseNetwork(dashboard);
    const gpu = parseGpu(dashboard);
    const disk = parseDiskSpeed(dashboard);
    const uptime = findFirstNumber(dashboard.uptime, ["uptime"]);

    els.uptimeValue.textContent = formatDuration(uptime);
    els.cpuTemp.textContent = formatTemperature(cpu.temp);
    setMetric(els.cpuValue, els.cpuBar, cpu.busy);
    els.memUsed.textContent = Number.isFinite(mem.used) ? formatBytes(mem.used) : "--";
    setMetric(els.memValue, els.memBar, mem.pct);
    els.gpuTemp.textContent = formatTemperature(gpu.temp);
    setMetric(els.gpuValue, null, gpu.busy);
    els.netDown.textContent = `↓ ${formatSpeed(net.down)}`;
    els.netUp.textContent = `↑ ${formatSpeed(net.up)}`;
    els.diskRead.textContent = formatSpeed(disk.read);
    els.diskWrite.textContent = formatSpeed(disk.write);
    els.summaryDiskRead.textContent = formatSpeed(disk.read);
    els.summaryDiskWrite.textContent = formatSpeed(disk.write);
    els.summaryNetUp.textContent = formatSpeed(net.up);
    els.summaryNetDown.textContent = formatSpeed(net.down);
    els.summaryCpu.textContent = formatPercent(cpu.busy);
    els.summaryMem.textContent = formatPercent(mem.pct);
    renderContainers(containersResult.rsp || [], dashboard.dockerStats);
    refreshQbitWidgets(config);

    els.onlineDot.className = "status-dot ok";
    setLogoConnectionState(true);
    if (els.lastUpdated) {
      els.lastUpdated.textContent = `已更新 ${new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`;
    }
  } catch (error) {
    if (handleTwoFactor(error, config)) return;
    resetFnosClient();
    els.onlineDot.className = "status-dot bad";
    setLogoConnectionState(false);
    if (els.lastUpdated) els.lastUpdated.textContent = error.message || "连接失败";
  } finally {
    refreshInFlight = false;
  }
}

async function loadDockerCandidates(config, { silent = false } = {}) {
  if (!silent) setBanner(els.setupBanner, "读取 Docker 中", "muted");
  const nextConfig = { ...config, services: collectSetupServices() };
  try {
    const client = await authenticatedFnosClient(nextConfig);
    const result = await client.getDockerContainers();
    const existingUrls = new Set(collectSetupServices().map((service) => service.url));
    const discoveredServices = await withDockerServiceIcons(dockerServicesFromContainers(result.rsp || [], nextConfig));
    const dockerServices = discoveredServices.filter((service) => !existingUrls.has(service.url));
    dockerServices.forEach(serviceRow);
    setBanner(els.setupBanner, `已从 Docker 读取 ${discoveredServices.length} 个服务，还可手动添加个人网站导航`, "ok");
  } catch (error) {
    if (handleTwoFactor(error, nextConfig)) return;
    resetFnosClient();
    setBanner(els.setupBanner, error.message || "未读取到 Docker 服务，还可手动添加个人网站导航", "error");
  }
}

function startRealtime(config) {
  clearInterval(refreshTimer);
  const seconds = Number(config.refreshInterval) || 5;
  refreshTimer = setInterval(() => readDashboard(config), Math.max(3, seconds) * 1000);
}

function stopRealtime() {
  clearInterval(refreshTimer);
  refreshTimer = null;
}

function updateAccessModeButton(config) {
  if (!els.accessMode) return;
  els.accessMode.hidden = !config.accessSwitchEnabled;
  if (!config.accessSwitchEnabled) return;
  const external = config.accessMode === "external";
  els.accessMode.title = external ? "当前使用外网服务链接，点击切回内网" : "当前使用内网服务链接，点击切到外网";
  els.accessMode.setAttribute("aria-label", els.accessMode.title);
  els.accessMode.innerHTML = `<img src="${external ? externalNetworkIcon : internalNetworkIcon}" alt="" />`;
  els.accessMode.classList.toggle("active", external);
}

function showDashboard(config) {
  activeConfig = config;
  stopRealtime();
  applyTheme(config);
  applyPopupSize(config);
  applyLogoAnimation(config);
  els.loginView.hidden = true;
  els.navSetupView.hidden = true;
  els.dashboardView.hidden = false;
  els.nasName.textContent = config.displayName?.trim() || `${config.nasHost}:${config.nasPort}`;
  els.resourceName.textContent = config.displayName?.trim() || config.nasHost || "fnOS";
  setResourceIcons();
  updateAccessModeButton(config);
  renderQuickActions(config);
  renderServices(config);
  setResourceExpanded(false);
  readDashboard(config);
  startRealtime(config);
}

function showSetup(config) {
  activeConfig = config;
  stopRealtime();
  applyTheme(config);
  applyPopupSize(config);
  applyLogoAnimation(config);
  els.loginView.hidden = true;
  els.navSetupView.hidden = false;
  els.dashboardView.hidden = true;
  renderSetup(config);
  if (!setupAutoLoaded) {
    setupAutoLoaded = true;
    loadDockerCandidates(config, { silent: true });
  }
}

function fillLogin(config) {
  els.loginDisplayName.value = config.displayName || "";
  els.loginHost.value = config.nasHost || "";
  els.loginPort.value = config.nasPort || "5666";
  els.loginUsername.value = config.username || "";
  els.loginPassword.value = config.password || "";
}

function collectLogin() {
  const detectedLoginHost = classifyAccessAddress(els.loginHost.value);
  const internalHost = detectedLoginHost.type === "internal"
    ? detectedLoginHost.host
    : activeConfig?.internalHost || "";
  const externalHost = detectedLoginHost.type === "external"
    ? detectedLoginHost.host
    : activeConfig?.externalHost || "";
  return {
    ...activeConfig,
    displayName: els.loginDisplayName.value.trim(),
    nasHost: els.loginHost.value.trim(),
    nasPort: els.loginPort.value.trim() || "5666",
    username: els.loginUsername.value.trim(),
    password: els.loginPassword.value,
    internalHost,
    externalHost
  };
}

async function init() {
  const config = await loadConfig();
  activeConfig = config;
  applyTheme(config);
  applyPopupSize(config);
  fillLogin(config);
  if (config.isLoggedIn && config.onboardingComplete) {
    showDashboard(config);
  } else if (config.isLoggedIn) {
    showSetup(config);
  } else {
    els.loginView.hidden = false;
    els.navSetupView.hidden = true;
    els.dashboardView.hidden = true;
    showCredentialLogin(config);
  }
}

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const config = clearFnosAuthSession({ ...collectLogin(), endpoint: "" });
  setBanner(els.loginBanner, "登录中", "muted");
  resetFnosClient();
  await saveFnosAuthSession(null);
  try {
    await authenticatedFnosClient(config);
    await finishAuthentication(config);
  } catch (error) {
    if (handleTwoFactor(error, config)) return;
    setBanner(els.loginBanner, error.message || "登录失败", "error");
  }
});

els.twoFactorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (twoFactorSubmitting) return;
  const code = twoFactorCode();
  if (!/^\d{6}$/.test(code)) {
    setTwoFactorMessage("请输入 6 位数字验证码", "error");
    els.twoFactorDigits.find((input) => !input.value)?.focus();
    return;
  }
  if (!pendingTwoFactorConfig || !sharedFnosClient) {
    showCredentialLogin(activeConfig);
    setBanner(els.loginBanner, "验证请求已失效，请重新登录", "error");
    return;
  }

  twoFactorSubmitting = true;
  els.twoFactorDigits.forEach((input) => {
    input.disabled = true;
  });
  setTwoFactorMessage("正在验证", "muted");
  try {
    await sharedFnosClient.verifyTwoFactor(code, { trustDevice: els.twoFactorTrust.checked });
    await persistFnosAuthSession(sharedFnosClient, pendingTwoFactorConfig);
    await finishAuthentication(pendingTwoFactorConfig);
  } catch (error) {
    setTwoFactorMessage(error.message || "验证码错误或已过期", "error");
    clearTwoFactorCode();
    els.twoFactorDigits[0]?.focus();
  } finally {
    twoFactorSubmitting = false;
    els.twoFactorDigits.forEach((input) => {
      input.disabled = false;
    });
  }
});

els.twoFactorDigits.forEach((input, index) => {
  input.addEventListener("focus", () => input.select());
  input.addEventListener("input", () => {
    const digits = input.value.replace(/\D/g, "");
    input.value = digits.slice(-1);
    if (digits.length > 1) {
      fillTwoFactorDigits(digits, index);
      return;
    }
    if (input.value && index < els.twoFactorDigits.length - 1) {
      els.twoFactorDigits[index + 1].focus();
    }
    submitTwoFactorWhenComplete();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Backspace" && !input.value && index > 0) {
      event.preventDefault();
      els.twoFactorDigits[index - 1].value = "";
      els.twoFactorDigits[index - 1].focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      els.twoFactorDigits[index - 1].focus();
    } else if (event.key === "ArrowRight" && index < els.twoFactorDigits.length - 1) {
      event.preventDefault();
      els.twoFactorDigits[index + 1].focus();
    } else if (event.key === "Enter") {
      event.preventDefault();
      els.twoFactorForm.requestSubmit();
    }
  });
  input.addEventListener("paste", (event) => {
    const digits = event.clipboardData?.getData("text").replace(/\D/g, "").slice(0, 6) || "";
    if (!digits) return;
    event.preventDefault();
    const startIndex = digits.length === 6 ? 0 : index;
    fillTwoFactorDigits(digits, startIndex);
  });
});

els.twoFactorBack.addEventListener("click", () => {
  resetFnosClient();
  showCredentialLogin(pendingTwoFactorConfig || activeConfig);
  setBanner(els.loginBanner, "已返回账号登录", "muted");
});

els.resourceToggle.addEventListener("click", () => setResourceExpanded(!resourceExpanded));
els.options.addEventListener("click", () => chrome.runtime.openOptionsPage());
els.accessMode.addEventListener("click", async () => {
  if (!activeConfig.accessSwitchEnabled) return;
  const next = {
    ...activeConfig,
    accessMode: activeConfig.accessMode === "external" ? "internal" : "external"
  };
  activeConfig = next;
  await saveConfig(next);
  updateAccessModeButton(next);
  renderQuickActions(next);
  renderServices(next);
});
els.theme.addEventListener("click", async () => {
  const currentIndex = themeModeOptions.indexOf(activeConfig.themeMode);
  const themeMode = themeModeOptions[(currentIndex + 1) % themeModeOptions.length] || "light";
  const darkMode = resolveThemeMode(themeMode) === "dark";
  const next = { ...activeConfig, darkMode, themeMode };
  activeConfig = next;
  await saveConfig(next);
  applyTheme(next);
});
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (activeConfig?.themeMode === "system") applyTheme(activeConfig);
});
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !activeConfig) return;
  activeConfig = {
    ...activeConfig,
    ...(changes.themeMode ? { themeMode: changes.themeMode.newValue } : {}),
    ...(changes.darkMode ? { darkMode: changes.darkMode.newValue } : {}),
    ...(changes.services ? { services: changes.services.newValue || [] } : {}),
    ...(changes.fnosAuthSession ? { fnosAuthSession: changes.fnosAuthSession.newValue || null } : {})
  };
  if (changes.themeMode || changes.darkMode) applyTheme(activeConfig);
  if (changes.services) renderServices(activeConfig);
});
els.size.addEventListener("click", async () => {
  const next = { ...activeConfig, popupSize: nextPopupSize(activeConfig.popupSize) };
  activeConfig = next;
  await saveConfig(next);
  applyPopupSize(next);
  renderQuickActions(next);
  renderServices(next);
  readDashboard(next);
});
els.setupAddServiceBtn.addEventListener("click", () => serviceRow());
document.addEventListener("click", (event) => {
  if (!event.target.closest(".icon-popover") && !event.target.closest(".icon-preview") && !event.target.closest(".change-icon")) {
    document.querySelectorAll(".icon-popover").forEach((popover) => {
      popover.hidden = true;
      popover.closest(".service-row")?.classList.remove("icon-open");
    });
  }
});
els.setupLoadDockerBtn.addEventListener("click", async () => {
  loadDockerCandidates(activeConfig);
});
els.setupFinishBtn.addEventListener("click", async () => {
  const nextConfig = {
    ...activeConfig,
    services: collectSetupServices(),
    dockerServices: [],
    onboardingComplete: true
  };
  await saveConfig(nextConfig);
  showDashboard(await loadConfig());
});

init();
