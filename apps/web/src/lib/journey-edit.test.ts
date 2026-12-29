import {
  insertStop,
  moveStop,
  removeStop,
  setNights,
  timeChange,
} from "./journey-edit";

const stop = (ref: string, nights = 0) => ({ ref, nights });
const refs = (stops: { ref: string }[] | null) =>
  stops && stops.map((s) => s.ref).join("");
const trip = [stop("a"), stop("b", 1), stop("c", 2), stop("d", 1)];

describe("journey edits", () => {
  it("moves a stop, but never the start or past the ends", () => {
    expect(refs(moveStop(trip, 1, 3))).toBe("acdb");
    expect(refs(moveStop(trip, 3, 1))).toBe("adbc");
    expect(moveStop(trip, 0, 2)).toBeNull();
    expect(moveStop(trip, 2, 0)).toBeNull();
    expect(moveStop(trip, 3, 4)).toBeNull();
  });

  it("doesn't move a stop next to another visit to the same place", () => {
    const round = [stop("a"), stop("b"), stop("a")];
    expect(moveStop(round, 1, 2)).toBeNull();
  });

  it("removes a stop and joins two visits that then meet", () => {
    expect(refs(removeStop(trip, 1))).toBe("acd");
    const twice = [stop("a"), stop("b", 1), stop("c"), stop("b", 3)];
    expect(removeStop(twice, 2)).toEqual([stop("a"), stop("b", 3)]);
  });

  it("keeps a start and somewhere to go", () => {
    expect(removeStop(trip, 0)).toBeNull();
    expect(removeStop([stop("a"), stop("b")], 1)).toBeNull();
    expect(removeStop([stop("a"), stop("b"), stop("a")], 1)).toBeNull();
  });

  it("adds stops and keeps nights within reason", () => {
    expect(refs(insertStop(trip, 2, stop("x")))).toBe("abxcd");
    expect(setNights(trip, 1, -1)[1]!.nights).toBe(0);
    expect(setNights(trip, 1, 99)[1]!.nights).toBe(30);
  });

  it("says how the driving time changed", () => {
    expect(timeChange(60, 85)).toBe("Drive time is about 25 min longer.");
    expect(timeChange(85, 60)).toBe("Drive time is about 25 min shorter.");
    expect(timeChange(60, 60)).toBe("Drive time is about the same.");
    expect(timeChange(null, 60)).toBeNull();
  });
});
