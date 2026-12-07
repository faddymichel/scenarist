import test from "node:test";
import assert from "node:assert/strict";
import Scenarist from "./index.js";

test("key encoding for string and number", () => {
  const s = new Scenarist({});
  assert.equal(s.key("home"), "$home");
  assert.equal(s.key(0), "$0");
  assert.equal(s.key(-12), "$-12");
});

test("stamping is stable per head chain, and reverse-resolution works", () => {
  const rootScenario = {
    $child: {
$_director({ story:{ currentStep: { scenarist } } }) { return scenarist }

},
  };

  const root = new Scenarist(rootScenario);

  const a1 = root.stamp("alpha");
  const a2 = root.stamp("alpha");
  assert.equal(a1, a2, "same direction should yield same symbol in a head chain");

  assert.equal(root.stamp(a1), "alpha", "symbol should reverse-resolve to original direction");

  // From a nested scenarist, stamps should come from the same shared map (same head chain)
  const { currentStep: { cenarist: child  } } = root.story("child");
  const a3 = child.stamp("alpha");
  assert.equal(a1, a3, "nested scenarist should share stamp map with head");
  assert.equal(child.stamp(a3), "alpha");

  // Unknown symbol reverse-resolution returns undefined
  assert.equal(root.stamp(Symbol("unknown")), undefined);
});

test("routing to leaf values, including null", () => {
  const s = new Scenarist({
    $v: 123,
    $n: null,
  });

  assert.equal(s.play("v"), 123);
  assert.equal(s.play("n"), null);
});

test("routing to functions uses scenario object as this and passes remaining order", () => {
  const scenario = {
    value: 41,
    $inc({ order }) {
      // `this` must be the scenario object
      assert.equal(this, scenario);
      assert.deepEqual(order, ["done"]);
      return this.value + 1;
    },
    $done: "ignored",
  };

  const s = new Scenarist(scenario);
  assert.equal(s.play("inc", "done"), 42);
});

test("routing to nested objects: caching, senior/head wiring", () => {
  const scenario = {
    $child: {
      $grand: {
        $value: "ok",
      },
    },
  };

  const root = new Scenarist(scenario);

  const child1 = root.play("child");
  const child2 = root.play("child");

  assert.ok(child1 instanceof Scenarist);
  assert.equal(child1, child2, "nested wrapper should be cached per parent instance");

  assert.equal(child1.senior, root);
  assert.equal(child1.head, root);

  const grand1 = root.play("child", "grand");
  const grand2 = root.play("child", "grand");
  assert.equal(grand1, grand2, "grandchild wrapper should be cached on child scenarist");
  assert.equal(grand1.senior, child1);
  assert.equal(grand1.head, root);

  assert.equal(root.play("child", "grand", "value"), "ok");
});

test("director fallback insertion: missing direction triggers director function", () => {
  const s = new Scenarist({});

  // Director is located at the stamped key "$_director"
  const directorStamp = s.stamp("director");
  const directorKey = s.key(directorStamp);

  let seen;
  s.scenario[directorKey] = function ({ order }) {
    // When director is inserted at the missing cue, it should receive the original
    // missing direction as the first remaining direction.
    seen = order;
    return "directed:" + String(order[0]);
  };

  const result = s.play("nope", "later");
  assert.equal(result, "directed:nope");
  assert.deepEqual(seen, ["nope", "later"]);
});

test("error messages and error.story.steps are present and useful", () => {
  const s = new Scenarist({
    $a: {
      $b: 1,
    },
  });

  // Cause an error after taking at least one successful step to ensure steps are recorded.
  assert.throws(
    () => s.play("a", "missing"),
    (err) => {
      assert.ok(err instanceof ReferenceError);
      assert.equal(typeof err.message, "string");
      assert.match(err.message, /No location found|Reached the end/);

      assert.ok(err.story, "error.story should exist");
      assert.ok(Array.isArray(err.story.steps), "error.story.steps should be an array");
      assert.ok(err.story.steps.length >= 1, "should include prior successful steps");

      const first = err.story.steps[0];
      assert.equal(first.cue, 0);
      assert.equal(first.direction, "a");
      assert.equal(first.key, "$a");
      assert.ok(first.scenarist instanceof Scenarist);
      assert.ok("resolution" in first, "step should expose resolution");

      return true;
    }
  );
});
