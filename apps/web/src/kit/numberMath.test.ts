import { describe, expect, it } from "vitest";
import { evalNumber, onStep } from "./numberMath";

describe("number fields", () => {
  it("reads plain numbers and sums", () => {
    expect(evalNumber("12", 0)).toBe(12);
    expect(evalNumber("-10", 5)).toBe(-10);
    expect(evalNumber("10+5*2", 0)).toBe(20);
    expect(evalNumber("(3+1)/2", 0)).toBe(2);
    expect(evalNumber("1,5", 0)).toBe(1.5);
  });

  it("changes the value there now", () => {
    expect(evalNumber("+10", 5)).toBe(15);
    expect(evalNumber("*2", 5)).toBe(10);
    expect(evalNumber("/2", 5)).toBe(2.5);
    expect(evalNumber("-=3", 5)).toBe(2);
    expect(evalNumber("+=1+1", 5)).toBe(7);
  });

  it("refuses what isn't a number", () => {
    expect(evalNumber("", 1)).toBeNull();
    expect(evalNumber("abc", 1)).toBeNull();
    expect(evalNumber("2+", 1)).toBeNull();
    expect(evalNumber("1/0", 1)).toBeNull();
  });

  it("lands on steps without float dust", () => {
    expect(onStep(0.30000000000000004, 0.05)).toBe(0.3);
    expect(onStep(1.234, 0.01)).toBe(1.23);
    expect(onStep(7.6, 1)).toBe(8);
  });
});
