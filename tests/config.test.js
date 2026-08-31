import assert from "node:assert/strict";
import test from "node:test";
import {
  buildEndpoint,
  buildExternalHttpBase,
  buildSyncConfig,
  composeConnectionUrl,
  dedupeServices,
  loadConfig,
  normalizeConnectionUrl,
  normalizeHttpBase,
  resolveServiceUrl,
  saveConfig,
  syncConfigToCloud,
  serviceIdentityKeys,
  splitConnectionUrl,
  systemShortcuts,
  validateLoginInput
} from "../src/config.js";

test("builds fnOS system shortcuts including music from the active access URL", () => {
  const shortcuts = systemShortcuts({
    accessSwitchEnabled: true,
    accessMode: "external",
    externalUrl: "https://nas.example.com:8443"
  });

  assert.deepEqual(shortcuts.map(({ id, name, url }) => ({ id, name, url })), [
    { id: "fnos-home", name: "飞牛", url: "https://nas.example.com:8443" },
    { id: "fnos-media", name: "影视", url: "https://nas.example.com:8443/v" },
    { id: "fnos-music", name: "音乐", url: "https://nas.example.com:8443/music" },
    { id: "fnos-photos", name: "相册", url: "https://nas.example.com:8443/p" }
  ]);
});

test("builds sync data without passwords or auth sessions", () => {
  const synced = buildSyncConfig({
    nasUrl: "https://nas.example.com:5666",
    username: "admin",
    password: "do-not-sync",
    fnosAuthSession: { accessToken: "do-not-sync" },
    services: [{ name: "导航", url: "https://example.com", iconData: "data:image/png;base64,secret" }]
  });

  assert.equal(synced.username, "admin");
  assert.equal("password" in synced, false);
  assert.equal("fnosAuthSession" in synced, false);
  assert.equal(synced.services[0].iconData, "");
});

test("chunks UTF-8 sync data below the per-item byte quota and skips unchanged rewrites", async () => {
  const syncStore = {};
  let setCalls = 0;
  globalThis.chrome = {
    storage: {
      sync: {
        get: async (keys) => {
          if (Array.isArray(keys)) return Object.fromEntries(keys.filter((key) => key in syncStore).map((key) => [key, syncStore[key]]));
          if (typeof keys === "string") return { [keys]: syncStore[keys] };
          return { ...syncStore };
        },
        set: async (values) => {
          setCalls += 1;
          Object.assign(syncStore, values);
        },
        remove: async (keys) => keys.forEach((key) => delete syncStore[key])
      }
    }
  };

  const config = {
    nasUrl: "http://nas.local:5666",
    services: Array.from({ length: 160 }, (_, index) => ({
      name: `导航项目${index}测试`,
      url: `https://example.com/service/${index}`
    }))
  };
  const firstSyncedAt = await syncConfigToCloud(config);
  const chunkKeys = Object.keys(syncStore).filter((key) => key.startsWith("syncC_"));
  assert.ok(chunkKeys.length > 1);
  for (const key of chunkKeys) {
    assert.ok(new TextEncoder().encode(syncStore[key]).byteLength <= 6000);
  }
  const callsAfterFirstWrite = setCalls;
  const secondSyncedAt = await syncConfigToCloud(config);
  assert.equal(secondSyncedAt, firstSyncedAt);
  assert.equal(setCalls, callsAfterFirstWrite);
  delete globalThis.chrome;
});

test("deduplicates equivalent Docker URLs and preserves the first entry", () => {
  const services = dedupeServices([
    { name: "qBittorrent", url: "http://192.168.1.10:8080/", source: "docker" },
    { name: "qBittorrent duplicate", url: "http://192.168.1.10:8080", source: "docker" }
  ]);

  assert.equal(services.length, 1);
  assert.equal(services[0].name, "qBittorrent");
});

test("deduplicates a just-saved service against a normalized external update", () => {
  const services = dedupeServices([
    { name: "服务", url: "https://example.com/app/", source: "" },
    { name: "服务", url: "https://example.com/app", source: "" }
  ]);

  assert.equal(services.length, 1);
  assert.equal(services[0].url, "https://example.com/app/");
});

test("matches Docker services by stable identity after the NAS host changes", () => {
  const savedKeys = new Set(serviceIdentityKeys({
    url: "http://192.168.1.10:8080",
    source: "docker",
    dockerServiceId: "qbittorrent:8080"
  }));
  const rediscovered = serviceIdentityKeys({
    url: "http://192.168.1.20:8080",
    source: "docker",
    dockerServiceId: "qbittorrent:8080"
  });

  assert.equal(rediscovered.some((key) => savedKeys.has(key)), true);
});

test("preserves an explicit HTTPS connection URL", () => {
  assert.equal(
    normalizeConnectionUrl("https://nas.example.com:8443"),
    "https://nas.example.com:8443"
  );
});

test("adds the fnOS port to a legacy address without a protocol", () => {
  assert.equal(
    normalizeConnectionUrl("192.168.1.10"),
    "http://192.168.1.10:5666"
  );
});

test("defaults a newly entered public connection domain to HTTPS", () => {
  assert.equal(
    normalizeConnectionUrl("nas.example.com:8443"),
    "https://nas.example.com:8443"
  );
});

test("defaults a new external domain to HTTPS", () => {
  assert.equal(
    normalizeHttpBase("nas.example.com:8443", "", "https"),
    "https://nas.example.com:8443"
  );
});

test("splits a saved connection URL into protocol, host and port fields", () => {
  assert.deepEqual(
    splitConnectionUrl("https://nas.example.com:8443"),
    { protocol: "https", host: "nas.example.com", port: "8443" }
  );
});

test("composes protocol, host and port fields into a complete URL", () => {
  assert.equal(
    composeConnectionUrl("http", "192.168.1.10", "5666"),
    "http://192.168.1.10:5666"
  );
});

test("validates all required login fields before connecting", () => {
  assert.deepEqual(validateLoginInput({}), { field: "host", message: "请输入 NAS 地址" });
  assert.deepEqual(
    validateLoginInput({ host: "192.168.1.10", port: "70000", username: "todd", password: "secret" }),
    { field: "port", message: "请输入 1–65535 之间的端口号" }
  );
  assert.deepEqual(
    validateLoginInput({ host: "192.168.1.10", port: "5666", username: "", password: "secret" }),
    { field: "username", message: "请输入用户名" }
  );
  assert.deepEqual(
    validateLoginInput({ host: "nas.example.com", port: "443", username: "todd", password: "" }),
    { field: "password", message: "请输入密码" }
  );
  assert.equal(
    validateLoginInput({ host: "nas.example.com", port: "443", username: "todd", password: "secret" }),
    null
  );
});

test("uses the selected full URL as the fnOS connection endpoint", () => {
  const config = {
    nasUrl: "http://192.168.1.10:5666",
    accessSwitchEnabled: true,
    accessMode: "external",
    internalUrl: "http://192.168.1.10:5666",
    externalUrl: "https://nas.example.com:8443"
  };

  assert.equal(buildEndpoint(config), "https://nas.example.com:8443");
  assert.equal(buildExternalHttpBase(config), "https://nas.example.com:8443");
});

test("prefers a service-specific external URL", () => {
  const config = {
    accessSwitchEnabled: true,
    accessMode: "external",
    nasHost: "192.168.1.10",
    externalUrl: "https://nas.example.com:8443"
  };
  const service = {
    source: "docker",
    url: "http://192.168.1.10:8888",
    internalUrl: "http://192.168.1.10:8888",
    externalUrl: "https://abb.example.com:8443"
  };

  assert.equal(resolveServiceUrl(service, config), "https://abb.example.com:8443/");
});

test("uses the external protocol and hostname with the application's own port", () => {
  const config = {
    accessSwitchEnabled: true,
    accessMode: "external",
    nasHost: "192.168.1.10",
    externalUrl: "https://nas.example.com:8443"
  };
  const service = {
    source: "docker",
    url: "http://192.168.1.10:8888"
  };

  assert.equal(resolveServiceUrl(service, config), "https://nas.example.com:8888/");
});

test("rebases an auto-routed Docker service onto the configured internal host", () => {
  const config = {
    accessSwitchEnabled: true,
    accessMode: "internal",
    nasHost: "nas.todd.ltd",
    internalUrl: "http://192.168.8.170:5666",
    externalUrl: "http://nas.todd.ltd:5666"
  };
  const service = {
    source: "docker",
    routeMode: "auto",
    servicePort: "5700",
    url: "http://nas.todd.ltd:5700/",
    internalUrl: "http://nas.todd.ltd:5700/"
  };

  assert.equal(resolveServiceUrl(service, config), "http://192.168.8.170:5700/");
});

test("keeps a custom Docker internal URL unchanged", () => {
  const config = {
    accessSwitchEnabled: true,
    accessMode: "internal",
    nasHost: "nas.todd.ltd",
    internalUrl: "http://192.168.8.170:5666"
  };
  const service = {
    source: "docker",
    routeMode: "custom",
    url: "http://docker-vlan.local:5700/",
    internalUrl: "http://docker-vlan.local:5700/"
  };

  assert.equal(resolveServiceUrl(service, config), "http://docker-vlan.local:5700/");
});

test("allows internal and external route modes to be configured independently", () => {
  const config = {
    accessSwitchEnabled: true,
    nasHost: "nas.todd.ltd",
    internalUrl: "http://192.168.8.170:5666",
    externalUrl: "https://nas.todd.ltd:8443"
  };
  const service = {
    source: "docker",
    url: "http://nas.todd.ltd:5700/",
    internalRouteMode: "auto",
    externalRouteMode: "custom",
    externalUrl: "https://qinglong.todd.ltd:8443"
  };

  assert.equal(resolveServiceUrl(service, { ...config, accessMode: "internal" }), "http://192.168.8.170:5700/");
  assert.equal(resolveServiceUrl(service, { ...config, accessMode: "external" }), "https://qinglong.todd.ltd:8443/");
});

test("uses the edited custom default URL when access switching is disabled", () => {
  const config = { accessSwitchEnabled: false };
  const service = {
    source: "docker",
    url: "http://192.168.8.170:8087/",
    internalUrl: "https://192.168.8.170:8087/",
    internalRouteMode: "custom"
  };

  assert.equal(resolveServiceUrl(service, config), "https://192.168.8.170:8087/");
});

test("keeps the discovered URL for automatic routing when access switching is disabled", () => {
  const config = { accessSwitchEnabled: false };
  const service = {
    source: "docker",
    url: "http://192.168.8.170:8087/",
    internalUrl: "https://192.168.8.170:8087/",
    internalRouteMode: "auto"
  };

  assert.equal(resolveServiceUrl(service, config), "http://192.168.8.170:8087/");
});

test("migrates legacy route mode and external override into independent modes", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasUrl: "http://nas.todd.ltd:5666",
          internalUrl: "http://192.168.8.170:5666",
          externalUrl: "http://nas.todd.ltd:5666",
          isLoggedIn: true,
          deviceId: "device-1",
          services: [{
            name: "青龙",
            url: "http://nas.todd.ltd:5700",
            source: "docker",
            routeMode: "auto",
            externalUrl: "https://qinglong.todd.ltd:8443"
          }]
        }),
        set: async () => {}
      }
    }
  };

  const config = await loadConfig();

  assert.equal(config.services[0].internalRouteMode, "auto");
  assert.equal(config.services[0].externalRouteMode, "custom");
  delete globalThis.chrome;
});

test("migrates legacy host and port fields without changing their protocol", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasHost: "192.168.1.10",
          nasPort: "5666",
          internalHost: "192.168.1.10",
          internalPort: "5666",
          externalHost: "nas.example.com",
          externalPort: "8443",
          accessSwitchEnabled: true,
          accessMode: "external",
          deviceId: "device-1",
          services: []
        }),
        set: async () => {}
      }
    }
  };

  const migrated = await loadConfig();

  assert.equal(migrated.nasUrl, "http://192.168.1.10:5666");
  assert.equal(migrated.internalUrl, "http://192.168.1.10:5666");
  assert.equal(migrated.externalUrl, "http://nas.example.com:8443");
  delete globalThis.chrome;
});

test("restores completed navigation setup for a logged-out existing user", async () => {
  let storedUpdate = null;
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasUrl: "http://192.168.1.10:5666",
          username: "todd",
          isLoggedIn: false,
          onboardingComplete: false,
          deviceId: "device-1",
          services: [{ name: "qBittorrent", url: "http://192.168.1.10:8080", source: "docker" }]
        }),
        set: async (value) => { storedUpdate = value; }
      }
    }
  };

  const migrated = await loadConfig();

  assert.equal(migrated.onboardingComplete, true);
  assert.equal(migrated.hasCompletedNavigationSetup, true);
  assert.equal(storedUpdate.onboardingComplete, true);
  delete globalThis.chrome;
});

test("does not skip navigation setup for a new or currently onboarding user", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasUrl: "http://192.168.1.10:5666",
          username: "todd",
          isLoggedIn: true,
          onboardingComplete: false,
          deviceId: "device-1",
          services: []
        }),
        set: async () => {}
      }
    }
  };

  const config = await loadConfig();

  assert.equal(config.onboardingComplete, false);
  assert.equal(config.hasCompletedNavigationSetup, false);
  delete globalThis.chrome;
});

test("assigns a domain login address to external access only", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasUrl: "http://nas.todd.ltd:5666",
          isLoggedIn: true,
          deviceId: "device-1",
          services: []
        }),
        set: async () => {}
      }
    }
  };

  const config = await loadConfig();

  assert.equal(config.internalUrl, "");
  assert.equal(config.externalUrl, "http://nas.todd.ltd:5666");
  delete globalThis.chrome;
});

test("assigns a private IP login address to internal access only", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasUrl: "http://192.168.1.10:5666",
          isLoggedIn: true,
          deviceId: "device-1",
          services: []
        }),
        set: async () => {}
      }
    }
  };

  const config = await loadConfig();

  assert.equal(config.internalUrl, "http://192.168.1.10:5666");
  assert.equal(config.externalUrl, "");
  delete globalThis.chrome;
});

test("preserves intentionally identical saved internal and external addresses", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasUrl: "http://nas.todd.ltd:5666",
          internalUrl: "http://nas.todd.ltd:5666",
          externalUrl: "http://nas.todd.ltd:5666",
          isLoggedIn: true,
          deviceId: "device-1",
          services: []
        }),
        set: async () => {}
      }
    }
  };

  const config = await loadConfig();

  assert.equal(config.internalUrl, "http://nas.todd.ltd:5666");
  assert.equal(config.externalUrl, "http://nas.todd.ltd:5666");
  delete globalThis.chrome;
});

test("preserves the legacy global HTTPS setting during migration", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasHost: "nas.example.com",
          nasPort: "8443",
          useSsl: true,
          internalHost: "192.168.1.10",
          internalPort: "5666",
          externalHost: "nas.example.com",
          externalPort: "8443",
          accessSwitchEnabled: true,
          accessMode: "external",
          deviceId: "device-1",
          services: []
        }),
        set: async () => {}
      }
    }
  };

  const migrated = await loadConfig();

  assert.equal(migrated.nasUrl, "https://nas.example.com:8443");
  assert.equal(migrated.internalUrl, "https://192.168.1.10:5666");
  assert.equal(migrated.externalUrl, "https://nas.example.com:8443");
  delete globalThis.chrome;
});

test("keeps the existing popup layout when display preferences are missing", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasUrl: "http://192.168.1.10:5666",
          deviceId: "device-1",
          services: []
        }),
        set: async () => {}
      }
    }
  };

  const migrated = await loadConfig();

  assert.equal(migrated.showContainerModule, true);
  assert.equal(migrated.rememberNasStatusState, true);
  assert.equal(migrated.nasStatusExpanded, false);
  delete globalThis.chrome;
});

test("migrates the old default-expanded preference into a remembered expanded state", async () => {
  let migration = {};
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          nasUrl: "http://192.168.1.10:5666",
          deviceId: "device-1",
          services: [],
          expandNasStatusByDefault: true
        }),
        set: async (value) => { migration = { ...migration, ...value }; }
      }
    }
  };

  const migrated = await loadConfig();

  assert.equal(migrated.rememberNasStatusState, true);
  assert.equal(migrated.nasStatusExpanded, true);
  assert.equal(migration.rememberNasStatusState, true);
  assert.equal(migration.nasStatusExpanded, true);
  delete globalThis.chrome;
});

test("starts a new installation with an empty personal navigation", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({}),
        set: async () => {}
      }
    }
  };

  const config = await loadConfig();

  assert.deepEqual(config.services, []);
  delete globalThis.chrome;
});

test("preserves an HTTPS protocol from an endpoint-only legacy config", async () => {
  globalThis.chrome = {
    storage: {
      local: {
        get: async (defaults) => ({
          ...defaults,
          endpoint: "wss://nas.example.com:8443",
          nasHost: "",
          deviceId: "device-1",
          services: []
        }),
        set: async () => {}
      }
    }
  };

  const migrated = await loadConfig();

  assert.equal(migrated.nasUrl, "https://nas.example.com:8443");
  delete globalThis.chrome;
});

test("persists complete URLs and the selected secure endpoint", async () => {
  let stored = null;
  globalThis.chrome = {
    storage: {
      local: {
        set: async (value) => { stored = value; }
      }
    }
  };

  await saveConfig({
    nasUrl: "http://192.168.1.10:5666",
    accessSwitchEnabled: true,
    accessMode: "external",
    internalUrl: "http://192.168.1.10:5666",
    externalUrl: "https://nas.example.com:8443",
    services: []
  });

  assert.equal(stored.externalUrl, "https://nas.example.com:8443");
  assert.equal(stored.externalHost, "nas.example.com");
  assert.equal(stored.externalPort, "8443");
  assert.equal(stored.endpoint, "https://nas.example.com:8443");
  delete globalThis.chrome;
});
