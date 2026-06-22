const assert = require("node:assert/strict");
const test = require("node:test");

const Course = require("../src/models/Course");

test("scopes active course order uniqueness to each path", () => {
  const coursePathOrderIndex = Course.schema
    .indexes()
    .find(([, options]) => options.name === "active_course_path_order_unique");

  assert.ok(coursePathOrderIndex);
  assert.deepEqual(coursePathOrderIndex[0], { path: 1, order: 1 });
  assert.equal(coursePathOrderIndex[1].unique, true);
  assert.deepEqual(coursePathOrderIndex[1].partialFilterExpression, {
    isActive: true,
    path: { $type: "number" },
    order: { $type: "number" },
  });
});

test("does not define a unique active order-only index", () => {
  const orderOnlyUniqueIndex = Course.schema
    .indexes()
    .find(([keys, options]) => {
      const keyNames = Object.keys(keys);
      return options.unique && keyNames.length === 1 && keys.order === 1;
    });

  assert.equal(orderOnlyUniqueIndex, undefined);
});
