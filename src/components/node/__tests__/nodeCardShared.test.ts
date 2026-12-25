import { describe, expect, it } from "vitest";
import type { PingOverviewBucket } from "@/types/komari";
import {
  formatCompactBillingCycle,
  formatCompactCapacity,
  formatCompactExpire,
  formatCompactMemorySpec,
  formatCpuSpecLabel,
  formatShortCpuModel,
  healthBarInteractionModel,
  healthBarSlotModel,
} from "@/components/node/nodeCardShared";

function bucket(value: number | null, loss: number | null = 0): PingOverviewBucket {
  return {
    index: 0,
    value,
    loss,
    total: value == null ? 0 : 1,
    lost: 0,
    startAt: null,
    endAt: null,
  };
}

describe("healthBarSlotModel", () => {
  it("keeps every valid latency bucket at one height while color carries severity", () => {
    const values = [0, 20, 55, 88.5, 151, 400];
    const slots = values.map((value) => healthBarSlotModel(bucket(value), "latency"));

    expect(slots.every((slot) => slot.active)).toBe(true);
    expect(new Set(slots.map((slot) => slot.heightFraction))).toEqual(new Set([0.84]));
    expect(slots.map((slot) => slot.color)).toEqual([
      "var(--latency-excellent)",
      "var(--latency-excellent)",
      "var(--latency-excellent)",
      "var(--latency-good)",
      "var(--latency-moderate)",
      "var(--latency-critical)",
    ]);
  });

  it("renders missing latency as a short neutral gap", () => {
    expect(healthBarSlotModel(bucket(null, null), "latency")).toMatchObject({
      active: false,
      heightFraction: 0.25,
      color: "var(--progress-bg)",
    });
  });

  it("keeps loss buckets on the same fixed-height visual language", () => {
    expect(healthBarSlotModel(bucket(20), "latency")).toMatchObject({
      active: true,
      heightFraction: 0.84,
      alpha: 0.94,
    });
    expect(healthBarSlotModel(bucket(20, 12.5), "loss")).toMatchObject({
      active: true,
      heightFraction: 0.84,
      alpha: 0.94,
    });
  });

  it("uses the shared hover lift and sibling fade for canvas renderers", () => {
    const slot = healthBarSlotModel(bucket(55), "latency");

    expect(healthBarInteractionModel(slot, true, 1)).toMatchObject({
      heightFraction: 1,
      alpha: 1,
    });
    expect(healthBarInteractionModel(slot, false, 1).alpha).toBeCloseTo(slot.alpha * 0.54);
    expect(healthBarInteractionModel(slot, true, 0)).toMatchObject({
      heightFraction: slot.heightFraction,
      alpha: slot.alpha,
    });
  });
});

describe("formatCompactExpire", () => {
  it("formats standard days correctly", () => {
    expect(formatCompactExpire({ value: "30", unit: "天" })).toBe("余 30天");
  });

  it("handles missing expiration sentinel", () => {
    expect(formatCompactExpire({ value: "—", unit: "" })).toBe("余 --");
  });
});

describe("formatCompactBillingCycle", () => {
  it("formats standard cycles correctly", () => {
    expect(formatCompactBillingCycle("month")).toBe("月付");
    expect(formatCompactBillingCycle(30)).toBe("月付");
    expect(formatCompactBillingCycle("quarter")).toBe("季付");
    expect(formatCompactBillingCycle(90)).toBe("季付");
    expect(formatCompactBillingCycle("half_year")).toBe("半年付");
    expect(formatCompactBillingCycle(180)).toBe("半年付");
    expect(formatCompactBillingCycle("year")).toBe("年付");
    expect(formatCompactBillingCycle(365)).toBe("年付");
    expect(formatCompactBillingCycle("two_years")).toBe("两年付");
    expect(formatCompactBillingCycle(730)).toBe("两年付");
    expect(formatCompactBillingCycle("三年付")).toBe("三年付");
    expect(formatCompactBillingCycle("three_years")).toBe("三年付");
    expect(formatCompactBillingCycle(1095)).toBe("三年付");
    expect(formatCompactBillingCycle(92)).toBe("季付");
    expect(formatCompactBillingCycle("four_years")).toBe("四年付");
    expect(formatCompactBillingCycle(1460)).toBe("四年付");
    expect(formatCompactBillingCycle("five_years")).toBe("五年付");
    expect(formatCompactBillingCycle(1825)).toBe("五年付");
    expect(formatCompactBillingCycle("lifetime")).toBe("一次性付费");
    expect(formatCompactBillingCycle(-1)).toBe("一次性付费");
    expect(formatCompactBillingCycle(45)).toBe("45天");
  });

  it("handles free price sentinel", () => {
    expect(formatCompactBillingCycle("year", -1)).toBe("免费");
  });

  it("falls back to 年付 for invalid or empty cycle values", () => {
    expect(formatCompactBillingCycle("")).toBe("年付");
    expect(formatCompactBillingCycle(null)).toBe("年付");
    expect(formatCompactBillingCycle(undefined)).toBe("年付");
  });
});

describe("CPU and memory hardware formatting", () => {
  it("cleans noisy /proc/cpuinfo model strings while keeping concise model names intact", () => {
    expect(formatShortCpuModel("AMD EPYC 7K62 48-Core Processor")).toBe("EPYC 7K62");
    expect(formatShortCpuModel("AMD Ryzen 9 7950X 16-Core Processor")).toBe("Ryzen 9 7950X");
    expect(formatShortCpuModel("AMD Ryzen 7 5800H with Radeon Graphics")).toBe("Ryzen 7 5800H");
    expect(formatShortCpuModel("Intel(R) Xeon(R) Platinum 8375C CPU @ 2.90GHz")).toBe(
      "Xeon Platinum 8375C",
    );
    expect(formatShortCpuModel("Intel(R) Xeon(R) CPU E5-2680 v4 @ 2.40GHz")).toBe(
      "Xeon E5-2680 v4",
    );
    expect(formatShortCpuModel("13th Gen Intel(R) Core(TM) i9-13900K")).toBe("Core i9-13900K");
    expect(formatShortCpuModel("Intel(R) N100")).toBe("Intel N100");
    expect(formatShortCpuModel("QEMU Virtual CPU version 2.5+")).toBe("QEMU Virtual");
    expect(formatShortCpuModel("Ampere Altra")).toBe("Ampere Altra");
    expect(formatShortCpuModel("unknown")).toBe("");
    expect(formatShortCpuModel("")).toBe("");
  });

  it("formats compact and standard CPU core + model labels", () => {
    expect(formatCpuSpecLabel(1, "AMD EPYC 7K62 48-Core Processor", true)).toBe(
      "1核 · EPYC 7K62",
    );
    expect(formatCpuSpecLabel(8, "AMD EPYC 7763 64-Core Processor", false)).toBe(
      "8 核 · EPYC 7763",
    );
    expect(formatCpuSpecLabel(2, "unknown", true)).toBe("2核");
    expect(formatCpuSpecLabel(0, "EPYC 7K62", true)).toBe("EPYC 7K62");
    expect(formatCpuSpecLabel(0, "", true)).toBe("—");
    expect(formatCpuSpecLabel(0, "", false)).toBe("0 核");
  });

  it("formats compact capacities and memory specs matching marketed VPS tiers", () => {
    const MIB = 1024 ** 2;
    const GIB = 1024 ** 3;
    const TIB = 1024 ** 4;

    // 968 MiB reported by /proc/meminfo on a 1G KVM VPS -> 1G
    expect(formatCompactCapacity(968 * MIB)).toBe("1G");
    expect(formatCompactMemorySpec(968 * MIB, "DDR4")).toBe("1G DDR4");
    // 490 MiB reported on a 512M VPS -> 512M
    expect(formatCompactMemorySpec(490 * MIB, "DDR4")).toBe("512M DDR4");
    // 14.6 GiB reported by statvfs on a 15G disk -> 15G
    expect(formatCompactCapacity(14.6 * GIB)).toBe("15G");
    expect(formatCompactCapacity(1.5 * GIB)).toBe("1.5G");
    expect(formatCompactCapacity(1.88 * TIB)).toBe("1.9T");
    // Unset memType shows capacity only; pre-prefixed memType avoids duplication
    expect(formatCompactMemorySpec(2 * GIB, null)).toBe("2G");
    expect(formatCompactMemorySpec(1 * GIB, "1G DDR4")).toBe("1G DDR4");
  });
});
