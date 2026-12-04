import { expect, it } from "vitest";
import { axisTicks } from "./axis";

it.each([
  [1, [0, 100]],
  [1_310_000, [0, 500_000, 1_000_000, 1_500_000]],
  [1_000_000, [0, 200_000, 400_000, 600_000, 800_000, 1_000_000]],
  [4_600_000, [0, 1_000_000, 2_000_000, 3_000_000, 4_000_000, 5_000_000]],
])("the axis up to %d agorot", (max, ticks) => {
  expect(axisTicks(max)).toEqual(ticks);
});
