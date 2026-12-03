import test from "node:test";
import assert from "node:assert/strict";
import {
  newMember,
  chooseProduct,
  memberArt,
  needsTextReview,
} from "../../src/lib/matchingStudio";
import {
  recipientEligible,
  productDemographics,
} from "../../src/lib/matchingDemographics";

test("explicit demographics and known neutral categories only", () => {
  const apparel = { category: "tshirts", gender: "unisex", age_group: "adult" };
  for (const role of ["father", "mother", "grandfather", "grandmother"])
    assert.ok(recipientEligible(apparel, newMember(role)));
  for (const role of ["child", "son", "daughter", "baby"])
    assert.equal(recipientEligible(apparel, newMember(role)), false);
  for (const [role, gender] of [
    ["father", "male"],
    ["mother", "female"],
    ["son", "male"],
    ["daughter", "female"],
  ]) {
    const m = newMember(role);
    assert.ok(
      recipientEligible({ ...apparel, gender, age_group: m.ageGroup }, m),
    );
    assert.equal(
      recipientEligible(
        {
          ...apparel,
          gender: gender === "male" ? "female" : "male",
          age_group: m.ageGroup,
        },
        m,
      ),
      false,
    );
    assert.equal(recipientEligible({ category: "tshirts" }, m), false);
  }
  assert.ok(recipientEligible({ category: "phone_cases" }, newMember("baby")));
  assert.ok(recipientEligible({ category: "mugs" }, newMember("child")));
  assert.ok(
    recipientEligible({ ...apparel, age_group: "baby" }, newMember("baby")),
  );
  assert.equal(
    recipientEligible({ category: "unknown" }, newMember("baby")),
    false,
  );
  assert.deepEqual(productDemographics({ audience: "kids" }), {
    gender: "unknown",
    age_group: "child",
  });
  assert.deepEqual(productDemographics({ audience: "women" }), {
    gender: "female",
    age_group: "adult",
  });
  assert.deepEqual(
    productDemographics({ audience: "kids", age_group: "unknown" }),
    { gender: "unknown", age_group: "unknown" },
  );
});

test("an unavailable size requires a customer selection and a second member keeps their variant", () => {
  const target = { image: "blank", face: "front", placementId: "full_front" };
  const black = {
    docId: "black",
    sizes: { S: 2, M: 1 },
    color: "#000000",
    targets: [target],
    revision: "r",
  };
  const blue = {
    ...black,
    docId: "blue",
    color: "#0000ff",
    sizes: { S: 0, M: 2 },
  };
  const shirt: any = {
    id: "shirt",
    category: "tshirts",
    gender: "unisex",
    age_group: "child",
    variants: [black, blue],
  };
  const one = chooseProduct(newMember("son"), shirt, null),
    two = chooseProduct(newMember("daughter"), shirt, null, blue as any);
  const switched = chooseProduct(one, shirt, null, blue as any);
  assert.equal(switched.size, "");
  assert.equal(one.size, "S");
  assert.equal(two.size, "M");
  assert.notEqual(one.id, two.id);
  assert.equal(chooseProduct(newMember("father"), shirt, null).productId, "");
});

test("stable overrides follow shared geometry and reject unverified text", () => {
  const layer = {
    id: "line",
    type: "textbox",
    text: "Team",
    fontFamily: "Cairo",
    fontSize: 74,
    width: 720,
    height: 84,
    left: 500,
    top: 500,
    fill: "#000000",
  };
  const m = {
    ...newMember("child"),
    personalName: "Recipient",
    personalization: {
      mode: "text" as const,
      values: { line: "عمر" },
      colors: { line: "#aa0000" },
    },
  };
  assert.equal(needsTextReview([layer], m), false);
  const [final] = memberArt([{ ...layer, angle: 22, text: "New" }], m);
  assert.equal(final.text, "عمر");
  assert.equal(final.fill, "#aa0000");
  assert.equal(final.angle, 22);
  assert.equal(needsTextReview([{ ...layer, fontFamily: "Arial" }], m), true);
  assert.equal(needsTextReview([{ ...layer, width: 40 }], m), true);
  assert.equal(needsTextReview([], m), true);
  assert.equal(
    memberArt([layer], { ...m, personalization: { mode: "shared" } })[0].text,
    "Team",
  );
});
