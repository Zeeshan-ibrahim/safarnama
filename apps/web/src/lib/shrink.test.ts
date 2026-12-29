import { fitWithin } from "./shrink";

it("shrinks the longest side and never enlarges", () => {
  expect(fitWithin(4000, 3000)).toEqual({ width: 2000, height: 1500 });
  expect(fitWithin(3000, 6000)).toEqual({ width: 1000, height: 2000 });
  expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  expect(fitWithin(9000, 1)).toEqual({ width: 2000, height: 1 });
});
