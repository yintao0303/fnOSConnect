import Album from "lucide-static/dist/esm/icons/album.mjs";
import Bot from "lucide-static/dist/esm/icons/bot.mjs";
import Cloud from "lucide-static/dist/esm/icons/cloud.mjs";
import Download from "lucide-static/dist/esm/icons/download.mjs";
import Film from "lucide-static/dist/esm/icons/film.mjs";
import Folder from "lucide-static/dist/esm/icons/folder.mjs";
import Home from "lucide-static/dist/esm/icons/house.mjs";
import Image from "lucide-static/dist/esm/icons/image.mjs";
import Music from "lucide-static/dist/esm/icons/music.mjs";
import Server from "lucide-static/dist/esm/icons/server.mjs";
import Settings from "lucide-static/dist/esm/icons/settings.mjs";
import Tv from "lucide-static/dist/esm/icons/tv.mjs";
import Video from "lucide-static/dist/esm/icons/video.mjs";
import dockerAppsCatalog from "./assets/dockerapps-icons/catalog.json";

const dockerAppsAssets = import.meta.glob("./assets/dockerapps-icons/{docker,nas,pt}/*.png", {
  eager: true,
  import: "default",
  query: "?url"
});

const DockerIcon = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 10.5h15.2c.8 0 1.4.6 1.4 1.4v2.9c0 2-1.6 3.7-3.7 3.7H7.1A3.7 3.7 0 0 1 3.4 14.8v-3.7c0-.3.3-.6.6-.6Z"></path>
    <path d="M7 7.5h3v3H7z"></path>
    <path d="M10 7.5h3v3h-3z"></path>
    <path d="M13 7.5h3v3h-3z"></path>
    <path d="M10 4.5h3v3h-3z"></path>
    <path d="M7 13.5h10"></path>
  </svg>
`;

function iconKeyPart(value = "") {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const dockerAppsIcons = dockerAppsCatalog.flatMap(({ category, icons }) => icons.map(({ name, file }) => ({
  key: `dockerapps-${category}-${iconKeyPart(name)}`,
  label: name,
  category,
  image: dockerAppsAssets[`./assets/dockerapps-icons/${category}/${file}`] || ""
})));

export const iconLibrary = [
  { key: "", label: "自动", svg: "", category: "general" },
  { key: "server", label: "服务器", svg: Server, category: "general" },
  { key: "film", label: "影视", svg: Film, category: "general" },
  { key: "tv", label: "电视", svg: Tv, category: "general" },
  { key: "image", label: "相册", svg: Image, category: "general" },
  { key: "album", label: "图库", svg: Album, category: "general" },
  { key: "download", label: "下载", svg: Download, category: "general" },
  { key: "cloud", label: "云盘", svg: Cloud, category: "general" },
  { key: "bot", label: "自动化", svg: Bot, category: "general" },
  { key: "folder", label: "文件", svg: Folder, category: "general" },
  { key: "music", label: "音乐", svg: Music, category: "general" },
  { key: "video", label: "视频", svg: Video, category: "general" },
  { key: "settings", label: "设置", svg: Settings, category: "general" },
  { key: "home", label: "首页", svg: Home, category: "general" },
  { key: "docker", label: "Docker", svg: DockerIcon, category: "general" },
  ...dockerAppsIcons
];

const categoryDefinitions = [
  { key: "docker", label: "Docker" },
  { key: "nas", label: "NAS" },
  { key: "pt", label: "PT" },
  { key: "general", label: "通用" }
];

export const iconCategories = [
  { key: "all", label: "全部", count: iconLibrary.length },
  ...categoryDefinitions.map((category) => ({
    ...category,
    count: iconLibrary.filter((icon) => icon.category === category.key).length
  }))
];

export function iconByKey(key) {
  const exact = iconLibrary.find((icon) => icon.key === key);
  if (exact) return exact;
  const legacyLabel = legacyIconLabels[key];
  return legacyLabel ? dockerAppsIcons.find((icon) => icon.category === "docker" && icon.label === legacyLabel) || null : null;
}

function escapeHtml(value = "") {
  return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function iconVisualMarkup(icon, fallback = "S") {
  if (icon?.svg) return icon.svg;
  if (icon?.image) return `<img src="${escapeHtml(icon.image)}" alt="" />`;
  return escapeHtml(fallback);
}

export function iconPickerMarkup(fallback = "S") {
  return `
    <div class="icon-picker-tools">
      <input class="icon-search" type="search" placeholder="搜索图标名称..." aria-label="搜索图标名称" />
      <span class="icon-result-count">${iconLibrary.length} 个图标</span>
    </div>
    <div class="icon-category-filters" role="group" aria-label="图标分类">
      ${iconCategories.map((category) => `
        <button type="button" class="icon-category-filter${category.key === "all" ? " active" : ""}" data-icon-category-filter="${category.key}" aria-pressed="${category.key === "all"}">
          ${category.label}<small>${category.count}</small>
        </button>
      `).join("")}
    </div>
    <div class="icon-grid">
      ${iconLibrary.map((icon) => `
        <button type="button" class="icon-choice" data-icon-key="${escapeHtml(icon.key)}" data-icon-category="${icon.category}" data-icon-name="${escapeHtml(icon.label.toLowerCase())}" title="${escapeHtml(icon.label)}">
          <span>${iconVisualMarkup(icon, fallback)}</span>
          <small>${escapeHtml(icon.label)}</small>
        </button>
      `).join("")}
      <p class="icon-picker-empty" hidden>没有匹配的图标</p>
    </div>
  `;
}

export function setupIconPicker(popover) {
  const search = popover.querySelector(".icon-search");
  const choices = [...popover.querySelectorAll(".icon-choice")];
  const filters = [...popover.querySelectorAll(".icon-category-filter")];
  const resultCount = popover.querySelector(".icon-result-count");
  const empty = popover.querySelector(".icon-picker-empty");
  let activeCategory = "all";

  const apply = () => {
    const query = search.value.trim().toLowerCase();
    let visible = 0;
    choices.forEach((choice) => {
      const matchesCategory = Boolean(query) || activeCategory === "all" || choice.dataset.iconCategory === activeCategory;
      const matchesQuery = !query || choice.dataset.iconName.includes(query);
      choice.hidden = !(matchesCategory && matchesQuery);
      if (!choice.hidden) visible += 1;
    });
    resultCount.textContent = `${visible} 个图标`;
    empty.hidden = visible !== 0;
  };

  filters.forEach((filter) => {
    filter.addEventListener("click", () => {
      activeCategory = filter.dataset.iconCategoryFilter;
      filters.forEach((item) => {
        const active = item === filter;
        item.classList.toggle("active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      apply();
    });
  });
  search.addEventListener("input", apply);
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.preventDefault();
  });
}

export function iconSvg(key) {
  return iconByKey(key)?.svg || "";
}

function containsServiceName(haystack, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(haystack);
}

const legacyIconLabels = {
  jellyfin: "Jellyfin",
  plex: "Plex",
  emby: "Emby",
  "home-assistant": "HomeAssistant",
  immich: "immich",
  nextcloud: "Nextcloud",
  "file-browser": "FileBrowser",
  alist: "Alist",
  vaultwarden: "Vaultwarden",
  navidrome: "Navidrome",
  qbittorrent: "qBittorrent",
  transmission: "Transmission",
  aria2: "Aria2",
  "nginx-proxy-manager": "NPM",
  "adguard-home": "AdguardHome",
  "uptime-kuma": "UptimeKuma",
  gitea: "Gitea"
};

const serviceMatchers = [
  { label: "HomeAssistant", matches: ["home-assistant", "homeassistant", "hassio"] },
  { label: "FileBrowser", matches: ["file-browser", "filebrowser"] },
  { label: "Alist", matches: ["xhofe/alist", "openlistteam/openlist", "openlist", "alist"] },
  { label: "qBittorrent", matches: ["qbittorrent", "qbittorrent-nox"] },
  { label: "NPM", matches: ["nginx-proxy-manager", "jc21/nginx-proxy-manager"] },
  { label: "AdguardHome", matches: ["adguard-home", "adguardhome"] },
  { label: "UptimeKuma", matches: ["uptime-kuma", "uptimekuma"] },
  ...Object.entries(legacyIconLabels).map(([match, label]) => ({ label, matches: [match] }))
];

export function serviceIconKey(...values) {
  const haystack = values.filter(Boolean).join(" ").toLowerCase();
  const matched = serviceMatchers.find((item) => item.matches.some((match) => containsServiceName(haystack, match)));
  if (matched) return dockerAppsIcons.find((icon) => icon.category === "docker" && icon.label === matched.label)?.key || "";
  return dockerAppsIcons.find((icon) => icon.category === "docker"
    && icon.label.length >= 4
    && containsServiceName(haystack, icon.label.toLowerCase()))?.key || "";
}
