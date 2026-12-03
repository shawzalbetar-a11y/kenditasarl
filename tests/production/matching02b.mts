import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  newMember,
  canAdd,
  canRemove,
  studioSchema,
  memberArt,
  projectStudioArt,
  importLegacyArt,
  chooseProduct,
  memberSelection,
  permitsPersonalization,
  memberRoles,
} from "../../src/lib/matchingStudio";
const text = {
  id: "line-one",
  type: "textbox",
  text: "Together",
  width: 500,
  height: 100,
  originX: "center",
  originY: "center",
  left: 500,
  top: 500,
  scaleX: 1,
  scaleY: 1,
};
const other = { ...text, id: "line-two", text: "2026" };
const tpl: any = {
  allowedProductIds: ["shirt"],
  designMode: "shared",
  suggestedRoles: [
    {
      id: "guardian",
      required: true,
      minQuantity: 1,
      maxQuantity: 1,
      productIds: ["shirt"],
    },
    {
      id: "extra",
      required: false,
      repeatable: true,
      minQuantity: 0,
      maxQuantity: 2,
    },
  ],
};
const target = {
  face: "front",
  placementId: "full_front",
  rect: { x: 20, y: 40, width: 300, height: 200 },
  image: "https://example.com/blank",
  width: 500,
  height: 500,
  method: "DTF",
};
const variant = {
  docId: "white",
  color: "#fff",
  sizes: { S: 1, M: 5 },
  price: 100,
  targets: [target, { ...target, face: "back", placementId: "full_back" }],
  revision: "a".repeat(64),
};
const product: any = {
  id: "shirt",
  category: "tshirts",
  variants: [
    variant,
    { ...variant, docId: "black", color: "#000", sizes: { M: 3 } },
  ],
};
test("roles retain individual identities and personal names do not create artwork", () => {
  const family = ["son", "son", "daughter", "daughter", "custom"].map((role) =>
    newMember(role),
  );
  assert.equal(new Set(family.map((m) => m.id)).size, 5);
  assert.deepEqual(memberArt([], { ...family[0], personalName: "Mira" }), []);
  assert.ok(memberRoles.includes("grandmother"));
  assert.ok(canAdd([], "guardian", tpl));
  assert.ok(!canAdd([newMember("guardian")], "guardian", tpl));
  assert.ok(!canRemove(newMember("guardian"), [], tpl));
  assert.ok(canAdd([newMember("extra")], "extra", tpl));
  assert.ok(!canAdd([newMember("extra"), newMember("extra")], "extra", tpl));
});
test("variant and placement selection remain independent, constrained by real targets", () => {
  const first = chooseProduct(newMember("guardian"), product, tpl),
    second = chooseProduct(
      newMember("extra"),
      product,
      tpl,
      product.variants[1],
    );
  assert.notEqual(first.id, second.id);
  assert.deepEqual(
    [first.size, second.size, first.variantDocId, second.variantDocId],
    ["S", "M", "white", "black"],
  );
  const constrained = {
    ...tpl,
    suggestedRoles: [
      {
        ...tpl.suggestedRoles[0],
        placements: [
          { productId: "shirt", face: "back", placementId: "full_back" },
        ],
      },
    ],
  };
  const rear = chooseProduct(first, product, constrained);
  assert.equal(
    memberSelection(rear, [product], constrained).target?.face,
    "back",
  );
});
test("stable text substitutions follow shared style changes, detached art survives later edits and reset", () => {
  const m = newMember("son"),
    edited = {
      ...m,
      personalization: { mode: "text" as const, values: { "line-one": "عمر" } },
    };
  const updates = [
    { ...other, fill: "red" },
    { ...text, fill: "purple" },
  ];
  assert.deepEqual(
    memberArt(updates, edited).map((o) => [o.text, o.fill]),
    [
      ["2026", "red"],
      ["عمر", "purple"],
    ],
  );
  const own = {
    ...m,
    personalization: { mode: "independent" as const, layers: [text] },
  };
  assert.deepEqual(memberArt(updates, own), [text]);
  assert.deepEqual(memberArt(updates, m), updates);
  assert.equal(permitsPersonalization(tpl, edited), false);
  assert.equal(
    permitsPersonalization({ ...tpl, designMode: "adjusted" }, edited),
    false,
  );
  assert.equal(
    permitsPersonalization({ ...tpl, designMode: "personalized" }, edited),
    true,
  );
  assert.equal(
    permitsPersonalization({ ...tpl, designMode: "personalized" }, own),
    false,
  );
  assert.equal(
    permitsPersonalization({ ...tpl, designMode: "individual" }, own),
    true,
  );
});
test("studio checks rotated origins, brush stroke, clipped phone overlap and the actual layer", () => {
  const rect = { x: 0, y: 0, width: 1000, height: 1000 };
  const layer = {
    id: "stroke",
    type: "path",
    originX: "left",
    originY: "top",
    left: 100,
    top: 50,
    width: 80,
    height: 40,
    angle: 90,
    strokeWidth: 12,
  };
  assert.deepEqual(projectStudioArt([layer], rect).issues, []);
  const edge = { ...layer, left: 40 };
  assert.equal(projectStudioArt([edge], rect).issues[0].layerId, "stroke");
  assert.equal(projectStudioArt([edge], rect, true).validationStatus, "valid");
  assert.equal(
    projectStudioArt([{ ...edge, left: -10 }], rect, true).issues[0].reason,
    "outside",
  );
  assert.equal(
    projectStudioArt([{ ...layer, angle: 0, left: 915 }], rect).issues[0]
      .reason,
    "edge",
  );
});
test("canonical frame preserves position and aspect ratio across actual placement shapes", () => {
  const projected = projectStudioArt([text], target.rect);
  const obj = projected.adaptedObjects[0];
  assert.deepEqual(
    [obj.left, obj.top, obj.scaleX, obj.scaleY],
    [170, 140, 0.2, 0.2],
  );
  assert.equal(projected.validationStatus, "valid");
  assert.equal(
    projectStudioArt([{ ...text, left: 5000 }], target.rect).validationStatus,
    "out_of_bounds",
  );
  const legacy = importLegacyArt({
    referenceBounds: { width: 500, height: 250 },
    objects: [{ ...text, id: undefined }],
  });
  assert.equal(legacy[0].id, "legacy-0");
  assert.equal(text.scaleX, 1);
});
test("versioned draft preserves recipients and rejects duplicate identities, oversized art and embedded images", () => {
  const m = {
      ...newMember("custom"),
      roleLabel: "Coach",
      personalName: "Lina",
    },
    s = {
      version: 2,
      id: "draft",
      slug: "",
      templateId: null,
      revision: 0,
      title: "Group",
      layers: [text],
      members: [m],
    };
  assert.deepEqual(studioSchema.parse(JSON.parse(JSON.stringify(s))), s);
  assert.ok(!studioSchema.safeParse({ ...s, members: [m, m] }).success);
  for (const src of [
    "data:image/png;base64,aaaa",
    "blob:https://example.com/image",
    "a".repeat(245000),
  ]) {
    assert.equal(
      studioSchema.safeParse({
        ...s,
        layers: [{ id: "image", type: "image", src }],
      }).success,
      false,
    );
  }
});
test("locale keys and interpolation variables match across all studio messages", () => {
  const sets = ["ar", "tr", "en"].map(
    (l) =>
      JSON.parse(readFileSync("messages/" + l + ".json", "utf8"))
        .MatchingStudio,
  );
  for (const set of sets.slice(1)) {
    assert.deepEqual(Object.keys(set).sort(), Object.keys(sets[0]).sort());
    for (const k of Object.keys(set))
      assert.deepEqual(set[k].match(/\{\w+\}/g), sets[0][k].match(/\{\w+\}/g));
  }
});
