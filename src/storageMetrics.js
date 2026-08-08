function firstArray(...values) {
  return values.find(Array.isArray) || [];
}

function finiteNumber(...values) {
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return null;
}

function textValue(...values) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text) return text;
  }
  return "";
}

export function storageItems(storage) {
  const items = firstArray(
    storage?.stor,
    storage?.data?.stor,
    storage?.storage,
    storage?.rsp
  );
  return items.length ? items : [storage?.stor, storage?.data?.stor, storage?.storage, storage?.rsp].filter(Boolean);
}

function storageState(value) {
  const state = textValue(value).toLowerCase();
  if (!state) return { text: "--", tone: "muted" };
  if (/normal|healthy|active|online|ready|ok|running|正常/.test(state)) {
    return { text: "正常", tone: "ok" };
  }
  if (/degrad|warn|scrub|check|sync|repair|rebuild|recover|警告|校验|同步|修复|重建/.test(state)) {
    return { text: textValue(value), tone: "warn" };
  }
  if (/error|fault|fail|offline|damage|异常|故障|失败|离线/.test(state)) {
    return { text: textValue(value), tone: "bad" };
  }
  return { text: textValue(value), tone: "muted" };
}

export function parseStorageVolumes(storage, storageGeneral) {
  const userItems = storageItems(storage);
  const generalItems = firstArray(
    storageGeneral?.array,
    storageGeneral?.data?.array,
    storageGeneral?.stor,
    storageGeneral?.data?.stor,
    storageGeneral?.rsp
  );
  const source = userItems.length ? userItems : generalItems;

  return source.map((item, index) => {
    const matchingGeneral = generalItems.find((candidate) => {
      const itemId = textValue(item?.uuid, item?.id, item?.name);
      const candidateId = textValue(candidate?.uuid, candidate?.id, candidate?.name);
      return itemId && candidateId && itemId === candidateId;
    }) || generalItems[index] || {};
    const total = finiteNumber(item?.fssize, item?.total, item?.size, matchingGeneral?.fssize, matchingGeneral?.total, matchingGeneral?.size);
    const free = finiteNumber(item?.frsize, item?.free, item?.avail, matchingGeneral?.frsize, matchingGeneral?.free, matchingGeneral?.avail);
    const explicitUsed = finiteNumber(item?.used, item?.usedSize, matchingGeneral?.used, matchingGeneral?.usedSize);
    const used = explicitUsed ?? (total !== null && free !== null ? Math.max(0, total - free) : null);
    const percent = total && used !== null ? Math.max(0, Math.min(100, (used / total) * 100)) : null;
    const state = storageState(item?.state ?? item?.status ?? matchingGeneral?.state ?? matchingGeneral?.status);

    return {
      id: textValue(item?.uuid, item?.id, item?.name, matchingGeneral?.uuid, matchingGeneral?.id) || `storage-${index}`,
      name: textValue(item?.displayName, item?.name, item?.label, matchingGeneral?.displayName, matchingGeneral?.name) || `存储空间 ${index + 1}`,
      total,
      free,
      used,
      percent,
      state: state.text,
      tone: state.tone,
      filesystem: textValue(item?.fsType, item?.filesystem, matchingGeneral?.fsType, matchingGeneral?.filesystem)
    };
  });
}

export function diskItems(value) {
  const items = firstArray(
    value?.disk,
    value?.disks,
    value?.array,
    value?.data?.disk,
    value?.data?.disks,
    value?.data?.array,
    value?.rsp,
    value?.rsp?.disk,
    value?.rsp?.disks,
    value?.rsp?.array
  );
  return items.length ? items : [];
}

function monitorDiskItems(value) {
  return firstArray(value?.data?.disk, value?.disk, value?.data?.disks, value?.disks);
}

function healthItems(value) {
  return firstArray(value?.diskHealth, value?.data?.diskHealth, value?.health, value?.data?.health, value?.rsp, value?.rsp?.diskHealth);
}

function smartItems(value) {
  return firstArray(value, value?.diskSmart, value?.data?.diskSmart, value?.rsp);
}

function smartDataFrom(item) {
  const response = item?.response || item?.data || item;
  return response?.smart
    || response?.smartData
    || response?.data?.smart
    || response?.data?.smartData
    || response?.rsp?.smart
    || response?.rsp?.smartData
    || null;
}

function rawSmartValue(attribute) {
  return finiteNumber(attribute?.raw?.value, attribute?.rawValue, attribute?.raw);
}

function hasCriticalAtaWarning(smartData) {
  const attributes = firstArray(
    smartData?.ata_smart_attributes?.table,
    smartData?.ataSmartAttributes?.table
  );
  const criticalIds = new Set([5, 187, 197, 198]);
  return attributes.some((attribute) => {
    const id = Number(attribute?.id);
    const failed = textValue(attribute?.when_failed, attribute?.whenFailed);
    return Boolean(failed) || (criticalIds.has(id) && (rawSmartValue(attribute) || 0) > 0);
  });
}

function hasCriticalNvmeWarning(smartData) {
  const nvme = smartData?.nvme_smart_health_information_log || smartData?.nvmeSmartHealthInformationLog;
  if (!nvme) return false;
  return (finiteNumber(nvme?.critical_warning, nvme?.criticalWarning) || 0) > 0
    || (finiteNumber(nvme?.media_errors, nvme?.mediaErrors) || 0) > 0;
}

function smartTemperature(smartData) {
  return finiteNumber(
    smartData?.temperature?.current,
    smartData?.temperature,
    smartData?.nvme_smart_health_information_log?.temperature,
    smartData?.nvmeSmartHealthInformationLog?.temperature
  );
}

function smartPowerOnHours(smartData) {
  return finiteNumber(
    smartData?.power_on_time?.hours,
    smartData?.powerOnTime?.hours
  );
}

function diskHealthStatus(item, health, smartItem) {
  const explicit = textValue(item?.healthStatus, item?.health, item?.smartState, health?.healthStatus, health?.status);
  if (explicit) return storageState(explicit);
  const smartData = smartDataFrom(smartItem);
  if (smartData) {
    const isSupported = smartData?.smart_support?.available ?? smartData?.smartSupport?.available;
    if (isSupported === false) return { text: "--", tone: "muted" };
    const passed = smartData?.smart_status?.passed ?? smartData?.smartStatus?.passed;
    if (passed === false || hasCriticalAtaWarning(smartData) || hasCriticalNvmeWarning(smartData)) {
      return { text: "警告", tone: "warn" };
    }
    if (passed === true) return { text: "正常", tone: "ok" };
  }
  if (!health || !Object.prototype.hasOwnProperty.call(health, "smartStatus")) {
    return { text: "--", tone: "muted" };
  }
  const smartStatus = health.smartStatus;
  const passed = typeof smartStatus === "object" ? smartStatus?.passed : smartStatus;
  if (passed === false || passed === 0 || passed === "false" || passed === "failed") {
    return { text: "警告", tone: "warn" };
  }
  // A passed summary without the detailed attributes is not enough to prove
  // that fnOS considers the disk healthy.
  if (passed === true || passed === 1 || passed === "true" || passed === "passed") {
    return { text: "--", tone: "muted" };
  }
  return { text: "--", tone: "muted" };
}

function storageDiskNames(storageGeneral) {
  const result = new Map();
  const pools = firstArray(storageGeneral?.array, storageGeneral?.data?.array, storageGeneral?.stor, storageGeneral?.data?.stor);
  pools.forEach((pool, index) => {
    const poolName = textValue(pool?.displayName, pool?.name) || `存储空间 ${index + 1}`;
    const disks = [
      ...firstArray(pool?.inSyncDisks),
      ...firstArray(pool?.spareDisks)
    ];
    disks.forEach((disk) => {
      const name = textValue(disk?.name, disk?.disk, disk);
      if (name) result.set(name, poolName);
    });
  });
  return result;
}

function enabledFlag(value) {
  return value === true || value === 1 || value === "1";
}

function diskStoragePurposes(item) {
  const purposes = [];
  if (enabledFlag(item?.sys)) purposes.push("系统安装");

  firstArray(item?.storage).forEach((storage) => {
    const id = textValue(storage?.storId, storage?.storUuid);
    if (!id) return;
    const states = (Array.isArray(storage?.arrState) ? storage.arrState : [storage?.arrState])
      .map((state) => textValue(state).toLowerCase())
      .filter(Boolean);
    const suffix = states.includes("cache")
      ? " 缓存"
      : states.includes("hotspare")
        ? " 备用"
        : "";
    purposes.push(`存储空间 ${id}${suffix}`);
  });

  // Match fnOS' “挂载为外接存储” rule: a non-system, non-external-bay
  // disk with a filesystem on the disk or one of its partitions.
  const isMountedAsExternalStorage = !enabledFlag(item?.sys)
    && !enabledFlag(item?.external)
    && Boolean(item?.fstype || firstArray(item?.partitions).some((partition) => partition?.fstype));
  if (isMountedAsExternalStorage) purposes.push("外接存储");

  return [...new Set(purposes)];
}

export function parsePhysicalDisks(diskList, diskHealth, monitorDisks, storageGeneral, diskSmart) {
  const listed = diskItems(diskList);
  const monitored = monitorDiskItems(monitorDisks);
  const base = listed.length ? listed : monitored;
  const healthByName = new Map(healthItems(diskHealth).map((item) => [textValue(item?.disk, item?.name), item]));
  const smartByName = new Map(smartItems(diskSmart).map((item) => [textValue(item?.disk, item?.name), item]));
  const monitorByName = new Map(monitored.map((item) => [textValue(item?.disk, item?.name, item?.device), item]));
  const poolByDisk = storageDiskNames(storageGeneral);

  return base.map((item, index) => {
    const name = textValue(item?.name, item?.disk, item?.device);
    const monitor = monitorByName.get(name) || monitored[index] || {};
    const health = healthByName.get(name) || {};
    const smart = smartByName.get(name) || null;
    const smartData = smartDataFrom(smart);
    const status = diskHealthStatus(item, health, smart);
    const temperature = finiteNumber(smartTemperature(smartData), health?.temperature, item?.temperature, item?.temp, monitor?.temperature, monitor?.temp);
    const powerOnHours = smartPowerOnHours(smartData);
    const capacity = finiteNumber(item?.size, item?.capacity, item?.total, monitor?.size, monitor?.capacity);
    const purposes = diskStoragePurposes(item);
    const fallbackPurpose = textValue(item?.purpose, item?.usage, item?.use, poolByDisk.get(name));
    if (!purposes.length && fallbackPurpose) purposes.push(fallbackPurpose);

    return {
      id: name || textValue(item?.serialNumber, item?.serial) || `disk-${index}`,
      name: textValue(item?.displayName, item?.label) || (name ? `硬盘 ${name}` : `硬盘 ${index + 1}`),
      device: name,
      model: textValue(item?.modelName, item?.model),
      type: textValue(item?.type, item?.diskType),
      capacity,
      temperature: temperature !== null && temperature > 0 ? temperature : null,
      powerOnHours: powerOnHours !== null && powerOnHours >= 0 ? powerOnHours : null,
      health: status.text,
      tone: status.tone,
      purpose: purposes.join("、") || "--"
    };
  });
}

export function diskNamesFromList(diskList) {
  return [...new Set(diskItems(diskList).map((item) => textValue(item?.name, item?.disk, item?.device)).filter(Boolean))];
}
