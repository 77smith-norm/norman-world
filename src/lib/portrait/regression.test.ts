/**
 * Regression: the real scorer (sharp decode + outline segmentation + checks
 * 1–3 + the depth proxy) on the originally published 2026-11-29 portrait (preserved as a fixture after the 2026-11-30 round-2 re-run replaced it), where Norm
 * was norm.png pasted front-and-centre at ~half the frame, and on redo v1
 * from the first 2026-11-30 live dry run (7/7 under round 1, rejected by
 * Russell: wrong boat, detached orb, no shadow, Norm nearest the camera).
 * Bounding boxes are the vision judge's
 * (gemini-4-hydrogen) answers for each image, frozen as fixtures so the test
 * needs no model calls.
 */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../paths";
import { scoringTools } from "./command";
import { automaticChecks, computeAutoMetrics, depthProxyOk } from "./score";
import type { Box } from "./mask";

const box = (b: [number, number, number, number]): Box => ({ x0: b[0] / 1000, y0: b[1] / 1000, x1: b[2] / 1000, y1: b[3] / 1000 });

async function autoChecks(file: string, bbox: Box) {
  const tools = await scoringTools(repoRoot);
  const figure = await tools.segment(path.join(repoRoot, file), bbox);
  const metrics = computeAutoMetrics(bbox, figure, tools.reference);
  return { metrics, checks: automaticChecks(metrics, true) };
}

describe("2026-11-29 regression", () => {
  it("the original published 11/29 portrait (round 1) fails checks 1, 2 and 3", async () => {
    const { metrics, checks } = await autoChecks("portrait/fixtures/2026-11-29-published-round1.png", box([152, 108, 850, 900]));
    expect(checks.map((c) => [c.number, c.pass])).toEqual([[1, false], [2, false], [3, false]]);
    expect(metrics.frameShare).toBeGreaterThan(0.4);
    expect(metrics.offCenter).toBeLessThan(0.05);
    expect(metrics.pasteOverlap).toBeGreaterThan(0.75);
  });

  it("the original published 11/29 portrait also fails the depth proxy", () => {
    expect(depthProxyOk(box([152, 108, 850, 900]))).toBe(false);
  });

  it("redo v1 passes checks 1, 2 and 3 but fails the automatic depth proxy", async () => {
    const bbox = box([584, 474, 840, 905]);
    const { metrics, checks } = await autoChecks("portrait/fixtures/2026-11-29-redo-v1.png", bbox);
    expect(checks.every((c) => c.pass)).toBe(true);
    expect(metrics.frameShare).toBeLessThan(0.15);
    expect(metrics.pasteOverlap).toBeLessThan(0.6);
    expect(depthProxyOk(bbox)).toBe(false);
  });

  it("the reference matched against itself is a full paste", async () => {
    const tools = await scoringTools(repoRoot);
    const self = computeAutoMetrics(box([0, 0, 1000, 1000]), tools.reference, tools.reference);
    expect(self.pasteOverlap).toBeCloseTo(1, 5);
  });
});
