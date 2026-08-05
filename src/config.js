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
  displayName: "",
  endpoint: "",
  username: "",
  password: "",
  deviceId: "",
  fnosAuthSession: null,
  isLoggedIn: false,
  onboardingComplete: false,
  darkMode: false,
  themeMode: "light",
  popupSize: "small",
  logoAnimation: true,
  contextMenuEnabled: true,
  refreshInterval: 5,
  accessSwitchEnabled: false,
  accessMode: "internal",
  internalHost: "",
  internalPort: "",
  externalHost: "",
  externalPort: "",
  services: defaultServices,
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
  const result = await chrome.storage.local.get(defaultConfig);
  const migrated = migrateConfig(result);
  const deviceId = migrated.deviceId || crypto.randomUUID();
  if (!migrated.deviceId) {
    await chrome.storage.local.set({ deviceId });
  }
  const themeMode = normalizeThemeMode(migrated.themeMode, migrated.darkMode);
  const accessSwitchEnabled = typeof migrated.accessSwitchEnabled === "boolean"
    ? migrated.accessSwitchEnabled
    : Boolean(migrated.internalHost || migrated.externalHost);
  return {
    ...defaultConfig,
    ...migrated,
    deviceId,
    themeMode,
    darkMode: resolveThemeMode(themeMode) === "dark",
    popupSize: migrated.popupSize === "large" ? "large" : "small",
    accessSwitchEnabled,
    nasHost: normalizeAccessHost(migrated.nasHost),
    internalHost: normalizeAccessHost(migrated.internalHost),
    externalHost: normalizeAccessHost(migrated.externalHost),
    internalPort: String(migrated.internalPort || "").trim(),
    externalPort: String(migrated.externalPort || "").trim(),
    services: Array.isArray(migrated.services) ? migrated.services : defaultServices,
    dockerServices: Array.isArray(migrated.dockerServices) ? migrated.dockerServices : [],
    ignoredServiceOrigins: Array.isArray(migrated.ignoredServiceOrigins) ? migrated.ignoredServiceOrigins : []
  };
}

export async function saveConfig(config) {
  const normalizedConfig = {
    ...config,
    nasHost: normalizeAccessHost(config.nasHost),
    internalHost: normalizeAccessHost(config.internalHost),
    externalHost: normalizeAccessHost(config.externalHost)
  };
  await chrome.storage.local.set({
    ...normalizedConfig,
    endpoint: buildEndpoint(normalizedConfig)
  });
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
    nasPort: parsed.port || "5666"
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
      port: url.port || "5666"
    };
  } catch {
    return { host: normalizeAccessHost(cleaned), port: "5666" };
  }
}

export function buildEndpoint(config) {
  const host = formatUrlHost(config.nasHost);
  const port = String(config.nasPort || "5666").trim();
  return host ? `${host}:${port}` : "";
}

export function buildHttpBase(config) {
  const host = formatUrlHost(config.nasHost);
  const port = String(config.nasPort || "5666").trim();
  if (!host) return "";
  return `http://${host}${port ? `:${port}` : ""}`;
}

export function normalizeHttpBase(value, defaultPort = "") {
  const raw = (value || "").trim().replace(/\s*:\s*/g, ":").replace(/\/+$/, "");
  if (!raw) return "";
  const withProtocol = ensureHttpUrl(raw);
  try {
    const url = new URL(withProtocol);
    if (defaultPort && !url.port) url.port = String(defaultPort);
    return `${url.protocol}//${url.host}`;
  } catch {
    return "";
  }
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

function urlAuthority(value = "") {
  const raw = value.trim();
  if (!raw || raw.startsWith("[") || !isIpv6Address(raw)) return raw;
  return `[${raw}]`;
}

function ensureHttpUrl(value = "") {
  const protocolMatch = value.match(/^(https?):\/\/(.*)$/i);
  if (!protocolMatch) return `http://${urlAuthority(value)}`;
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
  const port = String(config.internalPort || config.nasPort || "5666").trim();
  return normalizeHttpBase(config.internalHost || buildHttpBase(config), port);
}

export function buildExternalHttpBase(config) {
  return normalizeHttpBase(config.externalHost, String(config.externalPort || "").trim());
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
  if (!config.accessSwitchEnabled) return original;
  if (!isNasService(service, config)) return original;
  const accessBase = buildAccessHttpBase(config);
  if (!accessBase) return original;
  try {
    const source = new URL(original);
    const target = new URL(accessBase);
    source.protocol = target.protocol;
    source.hostname = target.hostname;
    return source.toString();
  } catch {
    return original;
  }
}

export function systemShortcuts(config) {
  const base = buildAccessHttpBase(config);
  if (!base) return [];
  const mediaUrl = new URL("/v", base).toString();
  const photosUrl = new URL("/p", base).toString();
  return [
    { id: "fnos-home", name: "飞牛", url: base, kind: "system", color: "#2563eb", iconKey: "server", pinned: true },
    { id: "fnos-media", name: "影视", url: mediaUrl, kind: "system", color: "#f59e0b", iconKey: "film", pinned: true },
    { id: "fnos-photos", name: "相册", url: photosUrl, kind: "system", color: "#db2777", iconKey: "image", pinned: true }
  ];
}
