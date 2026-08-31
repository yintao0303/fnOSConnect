export const defaultServices = [
  {
    name: "百度",
    url: "https://www.baidu.com",
    iconKey: "",
    iconData: "https://www.baidu.com/favicon.ico",
    source: ""
  },
  {
    name: "V2EX",
    url: "https://www.v2ex.com",
    iconKey: "",
    iconData: "https://www.v2ex.com/static/img/icon_rayps_64.png",
    source: ""
  },
  {
    name: "掘金",
    url: "https://juejin.cn",
    iconKey: "",
    iconData: "https://juejin.cn/favicon.ico",
    source: ""
  },
  {
    name: "抖音网页版",
    url: "https://www.douyin.com",
    iconKey: "",
    iconData: "https://www.douyin.com/favicon.ico",
    source: ""
  },
  {
    name: "bilibili",
    url: "https://www.bilibili.com",
    iconKey: "",
    iconData: "https://www.bilibili.com/favicon.ico",
    source: ""
  }
];

export const defaultConfig = {
  nasHost: "",
  nasPort: "5666",
  nasUrl: "",
  displayName: "",
  endpoint: "",
  username: "",
  password: "",
  // Retained so Chrome returns this field for users upgrading from versions
  // that stored one global HTTP/HTTPS switch.
  useSsl: false,
  deviceId: "",
  fnosAuthSession: null,
  isLoggedIn: false,
  onboardingComplete: false,
  hasCompletedNavigationSetup: false,
  darkMode: false,
  themeMode: "light",
  popupSize: "small",
  logoAnimation: true,
  showSettingsPortalAnimation: true,
  contextMenuEnabled: true,
  showContainerModule: true,
  syncEnabled: false,
  rememberNasStatusState: true,
  nasStatusExpanded: false,
  storageDetailsExpandedByDefault: false,
  storageDiskCountHint: 0,
  refreshInterval: 5,
  accessSwitchEnabled: false,
  accessMode: "internal",
  internalHost: "",
  internalPort: "",
  internalUrl: "",
  externalHost: "",
  externalPort: "",
  externalUrl: "",
  services: [],
  dockerServices: [],
  ignoredServiceOrigins: []
};

export function normalizeThemeMode(themeMode, legacyDarkMode = false) {
  if (["system", "light", "dark"].includes(themeMode)) return themeMode;
  return legacyDarkMode === true ? "dark" : "light";
}

export function resolveThemeMode(themeMode, legacyDarkMode = false) {
  const normalized = normalizeThemeMode(themeMode, legacyDarkMode);
  if (normalized !== "system") return normalized;
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export async function loadConfig() {
  const stored = await chrome.storage.local.get(null);
  const result = { ...defaultConfig, ...stored };
  const migrated = migrateConfig(result);
  const deviceId = migrated.deviceId || crypto.randomUUID();
  const hasEstablishedAccount = Boolean(
    (stored.nasUrl || stored.nasHost || stored.endpoint)
    && stored.username
    && Array.isArray(stored.services)
  );
  const hasCompletedNavigationSetup = typeof stored.hasCompletedNavigationSetup === "boolean"
    ? stored.hasCompletedNavigationSetup
    : Boolean(stored.onboardingComplete || (!stored.isLoggedIn && hasEstablishedAccount));
  const onboardingComplete = Boolean(migrated.onboardingComplete || hasCompletedNavigationSetup);
  const rememberNasStatusState = typeof stored.rememberNasStatusState === "boolean"
    ? stored.rememberNasStatusState
    : true;
  const nasStatusExpanded = typeof stored.nasStatusExpanded === "boolean"
    ? stored.nasStatusExpanded
    : stored.expandNasStatusByDefault === true;
  const migrationUpdates = {};
  if (!migrated.deviceId) migrationUpdates.deviceId = deviceId;
  if (stored.hasCompletedNavigationSetup !== hasCompletedNavigationSetup) {
    migrationUpdates.hasCompletedNavigationSetup = hasCompletedNavigationSetup;
  }
  if (onboardingComplete !== migrated.onboardingComplete) {
    migrationUpdates.onboardingComplete = onboardingComplete;
  }
  if (typeof stored.expandNasStatusByDefault === "boolean" && typeof stored.rememberNasStatusState !== "boolean") {
    migrationUpdates.rememberNasStatusState = true;
    migrationUpdates.nasStatusExpanded = nasStatusExpanded;
  }
  if (Object.keys(migrationUpdates).length) {
    await chrome.storage.local.set(migrationUpdates);
  }
  const themeMode = normalizeThemeMode(migrated.themeMode, migrated.darkMode);
  const accessSwitchEnabled = typeof migrated.accessSwitchEnabled === "boolean"
    ? migrated.accessSwitchEnabled
    : Boolean(migrated.internalUrl || migrated.externalUrl || migrated.internalHost || migrated.externalHost);
  const nasUrl = normalizeConnectionUrl(migrated.nasUrl || legacyAccessUrl(
    migrated.nasHost,
    migrated.nasPort || "5666",
    migrated.useSsl ? "https" : "http"
  ));
  const nasAccessType = classifyConnectionAddress(nasUrl);
  const savedInternalUrl = migrated.internalUrl || legacyAccessUrl(
    migrated.internalHost,
    migrated.internalPort || migrated.nasPort || "5666",
    migrated.useSsl ? "https" : "http"
  );
  const savedExternalUrl = migrated.externalUrl || legacyAccessUrl(
    migrated.externalHost,
    migrated.externalPort,
    migrated.useSsl ? "https" : "http"
  );
  const internalUrl = normalizeHttpBase(
    savedInternalUrl || (nasAccessType === "internal" ? nasUrl : "")
  );
  const externalUrl = normalizeHttpBase(
    savedExternalUrl || (nasAccessType === "external" ? nasUrl : ""),
    "",
    "https"
  );
  const parsedNas = parseEndpoint(nasUrl);
  const savedServices = Array.isArray(stored.services)
    ? migrated.services
    : stored.nasUrl || stored.nasHost || stored.endpoint
      ? defaultServices
      : [];
  return {
    ...defaultConfig,
    ...migrated,
    deviceId,
    onboardingComplete,
    hasCompletedNavigationSetup,
    themeMode,
    darkMode: resolveThemeMode(themeMode) === "dark",
    popupSize: migrated.popupSize === "large" ? "large" : "small",
    showSettingsPortalAnimation: migrated.showSettingsPortalAnimation !== false,
    showContainerModule: migrated.showContainerModule !== false,
    rememberNasStatusState,
    nasStatusExpanded,
    storageDetailsExpandedByDefault: migrated.storageDetailsExpandedByDefault === true,
    accessSwitchEnabled,
    nasUrl,
    nasHost: parsedNas.host || normalizeAccessHost(migrated.nasHost),
    nasPort: parsedNas.port || String(migrated.nasPort || "5666").trim(),
    internalUrl,
    internalHost: normalizeAccessHost(internalUrl),
    externalUrl,
    externalHost: normalizeAccessHost(externalUrl),
    internalPort: portFromUrl(internalUrl),
    externalPort: portFromUrl(externalUrl),
    services: savedServices.map((service) => normalizeServiceRouting(normalizeServiceAccess(service), {
          nasHost: parsedNas.host || normalizeAccessHost(migrated.nasHost),
          internalUrl,
          externalUrl
        })),
    dockerServices: Array.isArray(migrated.dockerServices) ? migrated.dockerServices : [],
    ignoredServiceOrigins: Array.isArray(migrated.ignoredServiceOrigins) ? migrated.ignoredServiceOrigins : []
  };
}

export function serviceIdentityKeys(service = {}) {
  const value = typeof service === "string" ? { url: service } : service || {};
  const keys = [];
  const dockerServiceId = String(value.dockerServiceId || "").trim().toLowerCase();
  if (dockerServiceId) keys.push(`docker-id:${dockerServiceId}`);
  const rawUrl = String(value.internalUrl || value.url || "").trim();
  if (!rawUrl) return keys;
  try {
    const url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `http://${rawUrl}`);
    url.hash = "";
    const origin = url.origin.toLowerCase();
    if (value.source === "docker" || dockerServiceId) {
      keys.push(`docker-url:${origin}`);
    } else {
      const path = url.pathname.replace(/\/+$/, "") || "/";
      keys.push(`url:${origin}${path}${url.search}`);
    }
  } catch {
    keys.push(`raw:${rawUrl.replace(/\/+$/, "").toLowerCase()}`);
  }
  return [...new Set(keys)];
}

export function dedupeServices(services = []) {
  const seen = new Set();
  return (Array.isArray(services) ? services : []).filter((service) => {
    const keys = serviceIdentityKeys(service);
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
}

export async function saveConfig(config, { skipSync = false } = {}) {
  const nasUrl = normalizeConnectionUrl(config.nasUrl || legacyAccessUrl(config.nasHost, config.nasPort || "5666"));
  const parsedNas = parseEndpoint(nasUrl);
  const internalUrl = normalizeHttpBase(
    config.internalUrl || legacyAccessUrl(config.internalHost, config.internalPort || config.nasPort || "5666"),
    "",
    "http"
  );
  const externalUrl = normalizeHttpBase(
    config.externalUrl || legacyAccessUrl(config.externalHost, config.externalPort),
    "",
    "https"
  );
  const normalizedConfig = {
    ...config,
    nasUrl,
    useSsl: nasUrl.startsWith("https://"),
    nasHost: parsedNas.host || normalizeAccessHost(config.nasHost),
    nasPort: parsedNas.port || String(config.nasPort || "5666").trim(),
    internalUrl,
    internalHost: normalizeAccessHost(internalUrl),
    internalPort: portFromUrl(internalUrl),
    externalUrl,
    externalHost: normalizeAccessHost(externalUrl),
    externalPort: portFromUrl(externalUrl),
    services: dedupeServices(Array.isArray(config.services) ? config.services.map(normalizeServiceAccess) : [])
  };
  await chrome.storage.local.set({
    ...normalizedConfig,
    endpoint: buildEndpoint(normalizedConfig)
  });
  if (!skipSync && normalizedConfig.syncEnabled) {
    return syncConfigToCloud(normalizedConfig);
  }
  return null;
}

export async function getSyncUsage() {
  try {
    const used = await new Promise((resolve) => chrome.storage.sync.getBytesInUse(resolve));
    return { used: Number(used) || 0, total: 102400 };
  } catch {
    return { used: 0, total: 102400 };
  }
}

export async function saveFnosAuthSession(session) {
  await chrome.storage.local.set({ fnosAuthSession: session || null });
}

export function clearFnosAuthSession(config = {}) {
  return { ...config, fnosAuthSession: null };
}

export function migrateConfig(config) {
  if ((config.nasHost || config.nasPort) && !config.endpoint) return config;
  if (!config.endpoint || config.nasHost) return config;

  const parsed = parseEndpoint(config.endpoint);
  return {
    ...config,
    nasHost: parsed.host,
    nasPort: parsed.port || "5666",
    useSsl: parsed.useSsl ?? config.useSsl
  };
}

export function parseEndpoint(endpoint) {
  const cleaned = endpoint.trim().replace(/\s*:\s*/g, ":").replace(/\/+$/, "");
  const httpValue = cleaned.replace(/^ws:\/\//, "http://").replace(/^wss:\/\//, "https://");
  const withProtocol = ensureHttpUrl(httpValue);

  try {
    const url = new URL(withProtocol);
    return {
      host: stripIpv6Brackets(url.hostname),
      port: url.port || (url.protocol === "https:" ? "443" : url.protocol === "http:" ? "80" : "5666"),
      useSsl: url.protocol === "https:"
    };
  } catch {
    return { host: normalizeAccessHost(cleaned), port: "5666", useSsl: false };
  }
}

export function buildEndpoint(config) {
  if (config.accessSwitchEnabled) {
    return buildAccessHttpBase(config) || buildHttpBase(config);
  }
  if (config.nasUrl) return buildHttpBase(config);
  const host = formatUrlHost(config.nasHost);
  const port = String(config.nasPort || "5666").trim();
  return host ? `${host}:${port}` : "";
}

export function buildHttpBase(config) {
  const configured = normalizeConnectionUrl(config.nasUrl);
  if (configured) return configured;
  const host = formatUrlHost(config.nasHost);
  const port = String(config.nasPort || "5666").trim();
  if (!host) return "";
  return `http://${host}${port ? `:${port}` : ""}`;
}

export function normalizeHttpBase(value, defaultPort = "", defaultProtocol = "http") {
  const raw = (value || "").trim().replace(/\s*:\s*/g, ":").replace(/\/+$/, "");
  if (!raw) return "";
  const withProtocol = ensureHttpUrl(raw, defaultProtocol);
  try {
    const url = new URL(withProtocol);
    if (defaultPort && !url.port) url.port = String(defaultPort);
    return `${url.protocol}//${url.host}`;
  } catch {
    return "";
  }
}

export function normalizeConnectionUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const hasProtocol = /^https?:\/\//i.test(raw);
  if (hasProtocol) return normalizeHttpBase(raw);
  let hostname = "";
  try {
    hostname = new URL(`http://${raw}`).hostname.toLowerCase();
  } catch {
    // Let normalizeHttpBase report the invalid value as an empty URL.
  }
  const looksLikePublicDomain = /[a-z]/i.test(hostname)
    && hostname.includes(".")
    && !hostname.endsWith(".local");
  return normalizeHttpBase(raw, looksLikePublicDomain ? "" : "5666", looksLikePublicDomain ? "https" : "http");
}

export function splitConnectionUrl(value) {
  const normalized = normalizeConnectionUrl(value);
  if (!normalized) return { protocol: "http", host: "", port: "5666" };
  try {
    const url = new URL(normalized);
    return {
      protocol: url.protocol === "https:" ? "https" : "http",
      host: stripIpv6Brackets(url.hostname),
      port: url.port || (url.protocol === "https:" ? "443" : "80")
    };
  } catch {
    return { protocol: "http", host: "", port: "5666" };
  }
}

export function composeConnectionUrl(protocol, host, port) {
  const normalizedHost = formatUrlHost(host);
  if (!normalizedHost) return "";
  const scheme = protocol === "https" ? "https" : "http";
  const normalizedPort = String(port || "").trim();
  return normalizeHttpBase(`${scheme}://${normalizedHost}${normalizedPort ? `:${normalizedPort}` : ""}`);
}

export function validateLoginInput({ host = "", port = "", username = "", password = "" } = {}) {
  const rawHost = String(host).trim();
  if (!rawHost) return { field: "host", message: "请输入 NAS 地址" };
  const normalizedHost = normalizeAccessHost(rawHost);
  if (!normalizedHost || /[\s/?#@]/.test(normalizedHost)) {
    return { field: "host", message: "请输入有效的 NAS 地址" };
  }
  try {
    const candidate = new URL(composeConnectionUrl("http", normalizedHost, "5666"));
    if (!candidate.hostname) throw new Error("missing host");
  } catch {
    return { field: "host", message: "请输入有效的 NAS 地址" };
  }
  const rawPort = String(port).trim();
  const portNumber = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
    return { field: "port", message: "请输入 1–65535 之间的端口号" };
  }
  if (!String(username).trim()) return { field: "username", message: "请输入用户名" };
  if (!String(password)) return { field: "password", message: "请输入密码" };
  return null;
}

function stripIpv6Brackets(host = "") {
  return host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
}

export function isIpv6Address(value = "") {
  const candidate = stripIpv6Brackets(String(value).trim()).toLowerCase();
  if (!candidate.includes(":")) return false;
  try {
    return new URL(`http://[${candidate}]`).hostname !== "";
  } catch {
    return false;
  }
}

function parseIpv4Address(value = "") {
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const numbers = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  return numbers.some((number) => !Number.isInteger(number) || number < 0 || number > 255) ? null : numbers;
}

function classifyConnectionAddress(value = "") {
  const host = normalizeAccessHost(value);
  if (!host) return "";
  const ipv4 = parseIpv4Address(host);
  if (ipv4) {
    const [a, b] = ipv4;
    return a === 10
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || a === 127
      || (a === 169 && b === 254)
      || a === 0
      ? "internal"
      : "external";
  }
  if (isIpv6Address(host)) {
    const normalized = host.toLowerCase();
    const first = normalized.split(":")[0];
    return normalized === "::" || normalized === "::1"
      || first.startsWith("fc") || first.startsWith("fd")
      || /^fe[89ab]/.test(first) || /^fe[c-f]/.test(first)
      ? "internal"
      : "external";
  }
  return "external";
}

function urlAuthority(value = "") {
  const raw = value.trim();
  if (!raw || raw.startsWith("[") || !isIpv6Address(raw)) return raw;
  return `[${raw}]`;
}

function ensureHttpUrl(value = "", defaultProtocol = "http") {
  const protocolMatch = value.match(/^(https?):\/\/(.*)$/i);
  if (!protocolMatch) return `${defaultProtocol === "https" ? "https" : "http"}://${urlAuthority(value)}`;
  const [, protocol, rest] = protocolMatch;
  const slashIndex = rest.indexOf("/");
  const authority = slashIndex === -1 ? rest : rest.slice(0, slashIndex);
  const path = slashIndex === -1 ? "" : rest.slice(slashIndex);
  return `${protocol.toLowerCase()}://${urlAuthority(authority)}${path}`;
}

export function normalizeAccessHost(value) {
  const raw = (value || "").trim().replace(/\s*:\s*/g, ":").replace(/\/+$/, "");
  if (!raw) return "";
  if (!/^https?:\/\//.test(raw) && isIpv6Address(raw)) return stripIpv6Brackets(raw).toLowerCase();
  const withProtocol = ensureHttpUrl(raw);
  try {
    return stripIpv6Brackets(new URL(withProtocol).hostname).toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

export function formatUrlHost(value) {
  const host = normalizeAccessHost(value);
  return isIpv6Address(host) ? `[${host}]` : host;
}

export function buildInternalHttpBase(config) {
  if (config.internalUrl) return normalizeHttpBase(config.internalUrl, "", "http");
  const port = String(config.internalPort || config.nasPort || "5666").trim();
  return normalizeHttpBase(config.internalHost, port, "http");
}

export function buildExternalHttpBase(config) {
  if (config.externalUrl) return normalizeHttpBase(config.externalUrl, "", "https");
  return normalizeHttpBase(config.externalHost, String(config.externalPort || "").trim(), "http");
}

export function buildAccessHttpBase(config, mode = config.accessMode) {
  if (!config.accessSwitchEnabled) return buildHttpBase(config);
  return mode === "external" ? buildExternalHttpBase(config) : buildInternalHttpBase(config);
}

function hostFromBase(base) {
  try {
    return stripIpv6Brackets(new URL(base).hostname).toLowerCase();
  } catch {
    return "";
  }
}

export function isNasService(service, config) {
  if (service?.source === "nas" || service?.source === "docker" || service?.kind === "system") return true;
  try {
    const url = new URL(service?.url || "");
    const host = url.hostname.toLowerCase();
    const knownHosts = [
      normalizeAccessHost(config.nasHost),
      ...(config.accessSwitchEnabled ? [
        hostFromBase(buildInternalHttpBase(config)),
        hostFromBase(buildExternalHttpBase(config))
      ] : [])
    ].filter(Boolean);
    return knownHosts.includes(host);
  } catch {
    return false;
  }
}

export function resolveServiceUrl(service, config) {
  const original = service?.url || "";
  if (!config.accessSwitchEnabled) {
    const defaultMode = service?.internalRouteMode || service?.routeMode || "custom";
    const customDefault = defaultMode === "custom" ? service?.internalUrl : "";
    return customDefault ? normalizeServiceUrl(customDefault) || original : original;
  }
  const routeMode = config.accessMode === "external"
    ? service?.externalRouteMode || (service?.externalUrl ? "custom" : "auto")
    : service?.internalRouteMode || service?.routeMode || "custom";
  const autoRouted = routeMode === "auto";
  const explicit = config.accessMode === "external" ? service?.externalUrl : service?.internalUrl;
  if (!autoRouted) return explicit ? normalizeServiceUrl(explicit) || original : original;
  if (!isNasService(service, config)) return original;
  const targetBase = config.accessMode === "external"
    ? buildExternalHttpBase(config)
    : buildInternalHttpBase(config);
  if (!targetBase) return original;
  try {
    const source = new URL(original);
    const target = new URL(targetBase);
    // Direct-port access uses the public protocol and hostname with each
    // application's own port and path. A service-specific externalUrl
    // overrides this completely for subdomain/shared-port reverse proxies.
    source.protocol = target.protocol;
    source.hostname = target.hostname;
    return source.toString();
  } catch {
    return original;
  }
}

function legacyAccessUrl(host, port = "", protocol = "http") {
  const normalizedHost = formatUrlHost(host);
  const normalizedPort = String(port || "").trim();
  return normalizedHost ? `${protocol}://${normalizedHost}${normalizedPort ? `:${normalizedPort}` : ""}` : "";
}

function portFromUrl(value = "") {
  try {
    const url = new URL(value);
    return url.port || (url.protocol === "https:" ? "443" : "80");
  } catch {
    return "";
  }
}

function normalizeServiceUrl(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `http://${raw}`);
    return /^https?:$/.test(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
}

function normalizeServiceAccess(service = {}) {
  return {
    ...service,
    url: normalizeServiceUrl(service.url) || String(service.url || "").trim(),
    internalUrl: normalizeServiceUrl(service.internalUrl),
    externalUrl: normalizeServiceUrl(service.externalUrl)
  };
}

function normalizeServiceRouting(service = {}, config = {}) {
  const existingInternalMode = ["auto", "custom"].includes(service.internalRouteMode)
    ? service.internalRouteMode
    : ["auto", "custom"].includes(service.routeMode) ? service.routeMode : "";
  const existingExternalMode = ["auto", "custom"].includes(service.externalRouteMode)
    ? service.externalRouteMode
    : service.externalUrl ? "custom" : "auto";
  if (existingInternalMode) {
    return {
      ...service,
      routeMode: existingInternalMode,
      internalRouteMode: existingInternalMode,
      externalRouteMode: existingExternalMode
    };
  }
  if (!["nas", "docker"].includes(service.source)) {
    return {
      ...service,
      routeMode: "custom",
      internalRouteMode: "custom",
      externalRouteMode: service.externalUrl ? "custom" : "auto"
    };
  }
  let serviceHost = "";
  let servicePort = String(service.servicePort || "").trim();
  try {
    const url = new URL(service.internalUrl || service.url || "");
    serviceHost = url.hostname.toLowerCase();
    servicePort ||= url.port || (url.protocol === "https:" ? "443" : "80");
  } catch {
    return {
      ...service,
      routeMode: "custom",
      internalRouteMode: "custom",
      externalRouteMode: service.externalUrl ? "custom" : "auto"
    };
  }
  const knownHosts = [
    config.nasHost,
    normalizeAccessHost(config.internalUrl),
    normalizeAccessHost(config.externalUrl)
  ].map(normalizeAccessHost).filter(Boolean);
  return {
    ...service,
    servicePort,
    routeMode: knownHosts.includes(serviceHost) ? "auto" : "custom",
    internalRouteMode: knownHosts.includes(serviceHost) ? "auto" : "custom",
    externalRouteMode: service.externalUrl ? "custom" : "auto"
  };
}

export function systemShortcuts(config) {
  const base = buildAccessHttpBase(config);
  if (!base) return [];
  const mediaUrl = new URL("/v", base).toString();
  const photosUrl = new URL("/p", base).toString();
  const musicUrl = new URL("/music", base).toString();
  return [
    { id: "fnos-home", name: "飞牛", url: base, kind: "system", color: "#2563eb", iconKey: "server", pinned: true },
    { id: "fnos-media", name: "影视", url: mediaUrl, kind: "system", color: "#f59e0b", iconKey: "film", pinned: true },
    { id: "fnos-music", name: "音乐", url: musicUrl, kind: "system", color: "#7c3aed", iconKey: "music", pinned: true },
    { id: "fnos-photos", name: "相册", url: photosUrl, kind: "system", color: "#db2777", iconKey: "image", pinned: true }
  ];
}

const SYNC_CONFIG_KEY = "syncConfig";
const SYNC_CONFIG_VERSION = 1;
const SYNC_CHUNK_SIZE = 6000;
const SYNC_CHUNK_PREFIX = "syncC_";

function stripBase64IconData(iconData = "") {
  return /^data:image\//i.test(iconData) ? "" : iconData;
}

export function buildSyncConfig(config = {}) {
  const services = (Array.isArray(config.services) ? config.services : []).map((service = {}) => ({
    name: String(service.name || "").slice(0, 48),
    url: String(service.url || "").trim(),
    iconKey: String(service.iconKey || "").trim(),
    iconData: stripBase64IconData(service.iconData),
    source: ["nas", "docker"].includes(service.source) ? service.source : "",
    internalUrl: String(service.internalUrl || "").trim(),
    externalUrl: String(service.externalUrl || "").trim(),
    internalRouteMode: service.internalRouteMode || service.routeMode || "custom",
    externalRouteMode: service.externalRouteMode || "auto",
    servicePort: String(service.servicePort || "").trim(),
    dockerServiceId: String(service.dockerServiceId || "").trim(),
    ...(service.qbit ? {
      qbit: {
        enabled: true,
        username: String(service.qbit.username || ""),
        limit: Math.min(5, Math.max(1, Number(service.qbit.limit) || 3)),
        downloadingOnly: service.qbit.downloadingOnly === true
      }
    } : {})
  }));
  return {
    version: SYNC_CONFIG_VERSION,
    syncedAt: Date.now(),
    writerId: String(config.deviceId || ""),
    nasUrl: config.nasUrl || "",
    internalUrl: config.internalUrl || "",
    externalUrl: config.externalUrl || "",
    displayName: config.displayName || "",
    username: config.username || "",
    themeMode: normalizeThemeMode(config.themeMode, config.darkMode),
    popupSize: config.popupSize === "large" ? "large" : "small",
    logoAnimation: config.logoAnimation !== false,
    showSettingsPortalAnimation: config.showSettingsPortalAnimation !== false,
    contextMenuEnabled: config.contextMenuEnabled !== false,
    showContainerModule: config.showContainerModule !== false,
    rememberNasStatusState: config.rememberNasStatusState === true,
    nasStatusExpanded: config.nasStatusExpanded === true,
    storageDetailsExpandedByDefault: config.storageDetailsExpandedByDefault === true,
    refreshInterval: Number(config.refreshInterval) || 5,
    accessSwitchEnabled: Boolean(config.accessSwitchEnabled),
    accessMode: config.accessMode === "external" ? "external" : "internal",
    services,
    ignoredServiceOrigins: Array.isArray(config.ignoredServiceOrigins)
      ? config.ignoredServiceOrigins.map((item) => String(item || "").trim()).filter(Boolean)
      : []
  };
}

export async function syncConfigToCloud(config) {
  const payload = buildSyncConfig(config);
  const json = JSON.stringify(payload);
  try {
    const previous = await loadSyncedConfig();
    if (previous && JSON.stringify({ ...previous, syncedAt: 0 }) === JSON.stringify({ ...payload, syncedAt: 0 })) {
      return Number(previous.syncedAt) || payload.syncedAt;
    }
    const oldMeta = await chrome.storage.sync.get(SYNC_CONFIG_KEY);
    const oldCount = oldMeta?.[SYNC_CONFIG_KEY]?.__chunked ? oldMeta[SYNC_CONFIG_KEY].count : 0;
    const chunks = splitUtf8Chunks(json, SYNC_CHUNK_SIZE);
    if (chunks.length === 1) {
      await chrome.storage.sync.set({ [SYNC_CONFIG_KEY]: payload });
      await pruneSyncChunks(0, oldCount);
      return payload.syncedAt;
    }
    const data = { [SYNC_CONFIG_KEY]: { __chunked: true, count: chunks.length, length: json.length, syncedAt: payload.syncedAt } };
    chunks.forEach((chunk, index) => { data[`${SYNC_CHUNK_PREFIX}${index}`] = chunk; });
    await chrome.storage.sync.set(data);
    await pruneSyncChunks(chunks.length, oldCount);
    return payload.syncedAt;
  } catch (error) {
    console.error("[fnOSConnect] syncConfigToCloud failed:", error, "size:", json.length);
    return null;
  }
}

function splitUtf8Chunks(value, maxBytes) {
  const encoder = new TextEncoder();
  const chunks = [];
  let current = "";
  let currentBytes = 0;
  for (const character of value) {
    const characterBytes = encoder.encode(character).byteLength;
    if (current && currentBytes + characterBytes > maxBytes) {
      chunks.push(current);
      current = "";
      currentBytes = 0;
    }
    current += character;
    currentBytes += characterBytes;
  }
  if (current) chunks.push(current);
  return chunks;
}

async function pruneSyncChunks(keepCount, oldCount = 0) {
  if (!oldCount && !keepCount) return;
  const upper = Math.max(oldCount, keepCount) + 1;
  const keys = [];
  for (let i = keepCount; i < upper; i++) {
    keys.push(`${SYNC_CHUNK_PREFIX}${i}`);
  }
  if (!keys.length) return;
  try {
    await chrome.storage.sync.remove(keys);
  } catch {
    // ignore cleanup failures
  }
}

export async function loadSyncedConfig() {
  const result = await chrome.storage.sync.get(SYNC_CONFIG_KEY);
  const meta = result?.[SYNC_CONFIG_KEY];
  if (!meta || typeof meta !== "object") return null;
  if (!meta.__chunked) return meta;
  const chunkKeys = [];
  for (let i = 0; i < meta.count; i++) {
    chunkKeys.push(`${SYNC_CHUNK_PREFIX}${i}`);
  }
  const chunks = await chrome.storage.sync.get(chunkKeys);
  const json = chunkKeys.map((key) => chunks[key] || "").join("");
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function mergeSyncedConfig(local = {}, synced = {}) {
  const picked = {
    nasUrl: synced.nasUrl || local.nasUrl || "",
    internalUrl: synced.internalUrl || local.internalUrl || "",
    externalUrl: synced.externalUrl || local.externalUrl || "",
    displayName: synced.displayName ?? local.displayName ?? "",
    username: synced.username ?? local.username ?? "",
    themeMode: normalizeThemeMode(synced.themeMode, synced.darkMode),
    popupSize: synced.popupSize === "large" ? "large" : "small",
    logoAnimation: synced.logoAnimation !== false,
    showSettingsPortalAnimation: synced.showSettingsPortalAnimation !== false,
    contextMenuEnabled: synced.contextMenuEnabled !== false,
    showContainerModule: synced.showContainerModule !== false,
    rememberNasStatusState: synced.rememberNasStatusState === true,
    nasStatusExpanded: synced.nasStatusExpanded === true,
    storageDetailsExpandedByDefault: synced.storageDetailsExpandedByDefault === true,
    refreshInterval: Number(synced.refreshInterval) || 5,
    accessSwitchEnabled: Boolean(synced.accessSwitchEnabled),
    accessMode: synced.accessMode === "external" ? "external" : "internal",
    services: Array.isArray(synced.services) ? dedupeServices(synced.services.map(normalizeServiceAccess)) : local.services || [],
    ignoredServiceOrigins: Array.isArray(synced.ignoredServiceOrigins) ? synced.ignoredServiceOrigins : local.ignoredServiceOrigins || []
  };
  return {
    ...local,
    ...picked,
    syncEnabled: local.syncEnabled === true,
    password: local.password ?? "",
    fnosAuthSession: local.fnosAuthSession ?? null,
    deviceId: local.deviceId || crypto.randomUUID()
  };
}

export async function clearSyncedConfig() {
  const keys = [SYNC_CONFIG_KEY];
  for (let i = 0; i < 50; i++) {
    keys.push(`${SYNC_CHUNK_PREFIX}${i}`);
  }
  await chrome.storage.sync.remove(keys);
}
