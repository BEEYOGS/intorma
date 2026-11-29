import assert from "node:assert/strict";
import test from "node:test";
import { calculateQuote, formatQty, priceLabel } from "../src/lib/pricing";
import type { Service, ServiceOption, ServiceOptionGroup } from "../src/lib/db";

function service(overrides: Partial<Service> = {}): Service {
  return {
    id: "test",
    name: "Test",
    blurb: "Test service",
    price_from: 100_000,
    days: 3,
    sort: 0,
    active: true,
    pricing_mode: "flat",
    pricing_model: "flat",
    unit_label: "",
    min_qty: 1,
    max_qty: 10_000,
    category: "design",
    min_price: 0,
    round_to: 0,
    min_area_m2: 1,
    requires_file: false,
    price_note: "",
    option_groups: [],
    ...overrides,
  };
}

function option(overrides: Partial<ServiceOption> = {}): ServiceOption {
  return {
    id: 1,
    code: "opt",
    label: "Opsi",
    description: "",
    price_delta: 0,
    delta_basis: "unit",
    is_default: false,
    active: true,
    sort: 0,
    ...overrides,
  };
}

function group(overrides: Partial<ServiceOptionGroup> = {}): ServiceOptionGroup {
  return {
    id: 1,
    code: "group",
    label: "Grup",
    help: "",
    select_type: "single",
    required: false,
    active: true,
    sort: 0,
    options: [option()],
    ...overrides,
  };
}

test("flat service uses the package rate", () => {
  const quote = calculateQuote(service({ price_from: 350_000 }));
  assert.equal(quote.error, undefined);
  assert.equal(quote.price, 350_000);
  assert.equal(quote.qty, null);
  assert.equal(quote.snapshot?.total, 350_000);
});

test("per-unit service multiplies quantity and enforces bounds", () => {
  const svc = service({
    pricing_model: "per_unit",
    pricing_mode: "per_unit",
    unit_label: "lembar",
    price_from: 5_000,
    min_qty: 2,
    max_qty: 10,
  });
  assert.equal(calculateQuote(svc, { qty: 3 }).price, 15_000);
  assert.match(calculateQuote(svc, { qty: 1 }).error ?? "", /Minimal/);
  assert.match(calculateQuote(svc, { qty: 11 }).error ?? "", /Maksimal/);
});

test("area service uses square metres and the minimum billable area", () => {
  const svc = service({
    pricing_model: "area",
    pricing_mode: "per_unit",
    price_from: 50_000,
    min_area_m2: 1,
  });
  const quote = calculateQuote(svc, { widthCm: 100, heightCm: 200 });
  assert.equal(quote.area, 2);
  assert.equal(quote.price, 100_000);
  assert.equal(quote.snapshot?.summary, "Ukuran: 100 × 200 cm (2 m²)");

  const small = calculateQuote(svc, { widthCm: 50, heightCm: 50 });
  assert.equal(small.area, 0.25);
  assert.equal(small.price, 50_000);
});

test("options can be charged per unit or once per order", () => {
  const perUnit = service({
    pricing_model: "area",
    pricing_mode: "per_unit",
    price_from: 50_000,
    option_groups: [
      group({
        code: "finishing",
        options: [option({ code: "laminate", price_delta: 2_000, delta_basis: "unit" })],
      }),
    ],
  });
  const quote = calculateQuote(perUnit, {
    widthCm: 100,
    heightCm: 200,
    selected: { finishing: ["laminate"] },
  });
  assert.equal(quote.price, 104_000);

  const perOrder = service({
    option_groups: [
      group({
        code: "extra",
        options: [option({ code: "rush", price_delta: 25_000, delta_basis: "order" })],
      }),
    ],
  });
  const rush = calculateQuote(perOrder, { selected: { extra: ["rush"] } });
  assert.equal(rush.price, 125_000);
});

test("default options are applied when no selection is sent", () => {
  const svc = service({
    option_groups: [
      group({
        options: [
          option({ code: "basic", price_delta: 0, is_default: true }),
          option({ code: "premium", price_delta: 50_000 }),
        ],
      }),
    ],
  });
  const quote = calculateQuote(svc);
  assert.equal(quote.price, 100_000);
  assert.deepEqual(
    quote.options.map((item) => item.code),
    ["basic"],
  );
});

test("single-choice groups reject multiple selections", () => {
  const svc = service({
    option_groups: [
      group({
        select_type: "single",
        options: [option({ code: "a" }), option({ code: "b" })],
      }),
    ],
  });
  assert.match(
    calculateQuote(svc, { selected: { group: ["a", "b"] } }).error ?? "",
    /Pilih satu opsi/,
  );
});

test("required groups and unknown options are rejected", () => {
  const required = service({
    option_groups: [group({ required: true, options: [option({ code: "a" })] })],
  });
  assert.match(calculateQuote(required).error ?? "", /Pilih/);

  const known = service({
    option_groups: [group({ options: [option({ code: "a" })] })],
  });
  assert.match(
    calculateQuote(known, { selected: { group: ["missing"] } }).error ?? "",
    /tidak dikenal/,
  );
});

test("minimum price and rounding are applied after options", () => {
  const min = service({ min_price: 150_000 });
  const minQuote = calculateQuote(min);
  assert.equal(minQuote.price, 150_000);
  assert.equal(minQuote.snapshot?.min_adjustment, 50_000);

  const rounded = service({ price_from: 104_000, round_to: 10_000 });
  const roundQuote = calculateQuote(rounded);
  assert.equal(roundQuote.price, 110_000);
  assert.equal(roundQuote.snapshot?.rounding_adjustment, 6_000);
});

test("a zero rate fails closed instead of producing a free order", () => {
  const quote = calculateQuote(service({ price_from: 0 }));
  assert.equal(quote.price, null);
  assert.match(quote.error ?? "", /Harga layanan belum diatur/);
});

test("price labels and quantity formatting stay readable", () => {
  assert.equal(priceLabel(service({ price_from: 350_000 })), "Mulai Rp350.000");
  assert.equal(
    priceLabel(service({ pricing_model: "area", price_from: 50_000 })),
    "Rp50.000/m²",
  );
  assert.equal(formatQty(1234.5), "1.234,5");
});
