import assert from "node:assert/strict";
import test from "node:test";
import { parsePhysicalDisks, parseStorageVolumes } from "../src/storageMetrics.js";

test("parses storage capacity and normal state", () => {
  const volumes = parseStorageVolumes({
    stor: [{ id: 1, name: "存储空间 1", fssize: 1000, frsize: 250, state: "normal" }]
  });

  assert.deepEqual(volumes[0], {
    id: "1",
    name: "存储空间 1",
    total: 1000,
    free: 250,
    used: 750,
    percent: 75,
    state: "正常",
    tone: "ok",
    filesystem: ""
  });
});

test("joins disk health and uses placeholders for unsupported values", () => {
  const disks = parsePhysicalDisks({
    disk: [
      { name: "sda", size: 1000, type: "HDD", sys: true },
      { name: "mmcblk0", size: 200, type: "SSD", fstype: "ext4" }
    ]
  }, {
    diskHealth: [
      { disk: "sda", temperature: 35, smartStatus: { passed: false } },
      { disk: "mmcblk0" }
    ]
  });

  assert.equal(disks[0].temperature, 35);
  assert.equal(disks[0].health, "警告");
  assert.equal(disks[0].purpose, "系统安装");
  assert.equal(disks[1].temperature, null);
  assert.equal(disks[1].health, "--");
  assert.equal(disks[1].purpose, "外接存储");
});

test("does not turn missing capacity or temperature into zero", () => {
  const volumes = parseStorageVolumes({ stor: [{ name: "空数据" }] });
  const disks = parsePhysicalDisks({ disk: [{ name: "sda" }] }, { diskHealth: [{ disk: "sda", temperature: null }] });

  assert.equal(volumes[0].total, null);
  assert.equal(volumes[0].free, null);
  assert.equal(volumes[0].used, null);
  assert.equal(disks[0].temperature, null);
  assert.equal(disks[0].health, "--");
});

test("shows a warning when SMART passes but critical ATA attributes are non-zero", () => {
  const disks = parsePhysicalDisks(
    { disk: [{ name: "sdc", size: 4000, type: "HDD", sys: true }] },
    null,
    null,
    null,
    [{
      disk: "sdc",
      response: {
        smartData: {
          smart_status: { passed: true },
          smart_support: { available: true },
          temperature: { current: 35 },
          ata_smart_attributes: {
            table: [
              { id: 5, raw: { value: 8 }, when_failed: "" },
              { id: 187, raw: { value: 3 }, when_failed: "" }
            ]
          }
        }
      }
    }]
  );

  assert.equal(disks[0].health, "警告");
  assert.equal(disks[0].temperature, 35);
});

test("shows normal only after detailed SMART data has no critical warning", () => {
  const disks = parsePhysicalDisks(
    { disk: [{ name: "sdb" }] },
    null,
    null,
    null,
    [{
      disk: "sdb",
      response: {
        smartData: {
          smart_status: { passed: true },
          ata_smart_attributes: { table: [{ id: 5, raw: { value: 0 } }] }
        }
      }
    }]
  );

  assert.equal(disks[0].health, "正常");
});

test("parses the top-level smart field returned by fnOS stor.diskSmart", () => {
  const disks = parsePhysicalDisks(
    { disk: [{ name: "sdc" }] },
    null,
    null,
    null,
    [{
      disk: "sdc",
      response: {
        reqid: "redacted",
        result: "succ",
        smart: {
          smart_status: { passed: true },
          power_on_time: { hours: 12345 },
          ata_smart_attributes: {
            table: [
              { id: 5, raw: { value: 8 } },
              { id: 187, raw: { value: 3 } }
            ]
          }
        }
      }
    }]
  );

  assert.equal(disks[0].health, "警告");
  assert.equal(disks[0].powerOnHours, 12345);
});

test("reads storage-space and external-mount usage from the fnOS disk item", () => {
  const disks = parsePhysicalDisks({
    disk: [
      { name: "sda", storage: [{ storId: 1, arrState: ["ONLINE"] }] },
      { name: "sdb", fstype: "ext4", partitions: [] },
      { name: "sdc", storage: [{ storId: 2, arrState: ["cache"] }] }
    ]
  });

  assert.equal(disks[0].purpose, "存储空间 1");
  assert.equal(disks[1].purpose, "外接存储");
  assert.equal(disks[2].purpose, "存储空间 2 缓存");
});
