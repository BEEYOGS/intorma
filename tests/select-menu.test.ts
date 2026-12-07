import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { SelectMenu } from "../src/components/SelectMenu";

test("custom dropdown renders accessible options and submits its selected form value", () => {
  const markup = renderToStaticMarkup(
    createElement(
      SelectMenu,
      { name: "category", defaultValue: "print", "aria-label": "Kategori" },
      createElement("option", { value: "design" }, "Desain"),
      createElement("option", { value: "print" }, "Cetak"),
    ),
  );

  assert.match(markup, /type="hidden" name="category" value="print"/);
  assert.match(markup, /role="combobox"/);
  assert.match(markup, /aria-label="Kategori"/);
  assert.match(markup, /Cetak/);
  assert.doesNotMatch(markup, /<select/);
});
