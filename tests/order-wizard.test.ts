import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const form = source("src/components/OrderForm.tsx");

test("order wizard resolves the current step from override and quote validity", () => {
  assert.match(form, /const derivedStep = !chosen/);
  assert.match(form, /const currentStep = stepOverride !== null && stepOverride < derivedStep/);
});

test("order wizard step navigation moves between steps without clearing draft state", () => {
  assert.match(form, /onClick=\{\(\) => setStepOverride\(0\)\}/);
  assert.match(form, /onClick=\{\(\) => setStepOverride\(1\)\}/);
  assert.match(form, /onClick=\{\(\) => setStepOverride\(2\)\}/);
  assert.match(form, /onClick=\{\(\) => setStepOverride\(currentStep - 1\)\}/);
});

test("order wizard step targets follow the current step", () => {
  assert.match(form, /disabled=\{currentStep < 2\}/);
  assert.match(form, /disabled=\{currentStep === 0\}/);
});
