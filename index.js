export default class Scenarist {
  static #signature = Symbol("scenarist/signature");

  #scenario;
  #head;
  #senior;
  #stamp;
  #map = new WeakMap();

  get scenario() {
    return this.#scenario;
  }

  get head() {
    return this.#head;
  }

  get senior() {
    return this.#senior;
  }

  constructor(
    scenario = {},
    signature = this.constructor.#signature,
    details = { head: this, stamp: new Map() }
  ) {
    if (typeof scenario !== "object" || scenario === null) {
      throw new TypeError(
        `Scenarist.prototype.constructor: Expected "scenario" to be a non-null object; got ${scenario === null ? "null" : typeof scenario}.`
      );
    }

    this.#scenario = scenario;

    if (signature !== this.constructor.#signature) {
      throw new RangeError(
        "Scenarist.prototype.constructor: Invalid internal signature. Construct Scenarist with only the optional scenario argument; nested scenarists are created internally."
      );
    }

    if (!(details.head instanceof this.constructor)) {
      throw new TypeError(
        `Scenarist.prototype.constructor: Invalid details.head; expected a Scenarist instance, got ${details.head === null ? "null" : typeof details.head}.`
      );
    }

    this.#head = details.head;

    if (
      details.senior !== undefined &&
      !(details.senior instanceof this.constructor)
    ) {
      throw new TypeError(
        `Scenarist.prototype.constructor: Invalid details.senior; expected a Scenarist instance or undefined, got ${details.senior === null ? "null" : typeof details.senior}.`
      );
    }

    this.#senior = details.senior;
    this.#stamp = details.stamp;
  }

  play(...input) {
    return this.#play(
      new this.constructor.#Story({
        scenarist: this,
        input,
      })
    );
  }

  story(...input) {
    return this.#play(
      new this.constructor.#Story({
        scenarist: this,
        input,
        narrate: true,
      })
    );
  }

  #play(story) {
    const { cue, direction, key, location, input, narrate } = story.advance();

    if (key === undefined || location === undefined) {
      const directorStamp = this.stamp("director");
      const directorKey = this.key(directorStamp);
      const directorLocation = this.#scenario[directorKey];

      if (direction === directorStamp || typeof directorLocation !== "function") {
        const cueLabel = `cue ${cue}/${input.length}`;
        const inputPreview = input
          .map((d) =>
            typeof d === "symbol"
              ? `Symbol(${String(this.stamp(d) ?? d.description ?? "?")})`
              : String(d)
          )
          .join(" -> ");

        const error = new ReferenceError(
          cue >= input.length
            ? `Scenarist.prototype.play: Reached the end of the input (${cueLabel}) but no further location exists and no usable director is defined. Expected scenario to provide a function at key ${directorKey}. Input: [${inputPreview}]`
            : `Scenarist.prototype.play: No location found for direction at ${cueLabel}. Direction: ${
                typeof direction === "symbol"
                  ? `Symbol(${String(this.stamp(direction) ?? direction.description ?? "?")})`
                  : String(direction)
              }. Resolved key: ${String(key)}. If you intended a fallback, define a "director" function at key ${directorKey}. Input: [${inputPreview}]`
        );

        Object.defineProperty(error, "story", {
          value: story,
          enumerable: true,
        });

        throw error;
      }

      story.insert(directorStamp);
      return this.#play(story);
    }

    const step = story.add({
      scenarist: this,
      cue,
      direction,
      key,
      location,
    });
    let resolution;

    switch (typeof step.location) {
      case "object": {
        if (step.location === null) {
          resolution = null;
          break;
        }

        if (!this.#map.has(step.location)) {
          this.#map.set(
            step.location,
            new this.constructor(step.location, this.constructor.#signature, {
              head: this.#head,
              senior: this,
              stamp: this.#stamp,
            })
          );
        }

        resolution = this.#map.get(step.location).#play(story.next());
        break;
      }

      case "function": {
        resolution = step.location.call(this.#scenario, story);
        break;
      }

      default: {
        resolution = step.location;
      }
    }

    Object.defineProperty(step, "resolution", {
      value: resolution,
      enumerable: true,
    });

    Object.freeze(step);

    return narrate === false ? resolution : story;
  }

  stamp(direction) {
    if (typeof direction === "symbol") {
      if (!this.#stamp.has(direction)) {
        throw ReferenceError(/* #TaskForAI write descriptive error */);
      }

      return this.#stamp.get(direction);
    }

    if (typeof direction !== "string" && typeof direction !== "number") {
      throw new TypeError(
        `Scenarist.prototype.stamp: Expected direction to be a string, number, or symbol; got ${typeof direction}:${String(direction)}.`
      );
    }

    if (!this.#stamp.has(direction)) {
      const stamp = Symbol(direction);

      this.#stamp.set(direction, stamp);
      this.#stamp.set(stamp, direction);
    }

    return this.#stamp.get(direction);
  }

  key(direction) {
    if (
      typeof direction !== "string" &&
      typeof direction !== "number" &&
      typeof direction !== "symbol"
    ) {
      throw new TypeError(
        `Scenarist.prototype.key: Expected direction to be a string, number, or symbol; got ${typeof direction}:${String(direction)}.`
      );
    }

    let accessor = "$";

    if (typeof direction === "symbol") {
      direction = this.stamp(direction);
      accessor += "_";
    }

    return accessor + direction;
  }

  static #Story = class Story {
    #scenarist;
    #input;
    #query;
    #path = [];
    #narrate = false;

    constructor(details) {
      const { scenarist, input, narrate = false } = details ?? {};
      this.#scenarist = scenarist;
      this.#input = input;
      this.#query = [...input];
      this.#narrate = narrate;
    }

    get cue() {
      return this.#path.length;
    }

    get input() {
      return [...this.#input];
    }

    get path() {
      return [...this.#path];
    }

    get query() {
      return [...this.#query];
    }

    get step() {
      return this.#query[0];
    }

    get scenarist() {
      return this.step?.scenarist || this.#scenarist;
    }

    insert(direction) {
      this.#query.unshift(direction);

      return this;
    }

    advance() {
      const { scenarist, cue } = this;
      const direction = this.#query.shift();
      const key = cue < this.#input.length ? scenarist.key(direction) : undefined;
      const location = key === undefined ? undefined : scenarist.scenario[key];

      this.#path.push(new this.constructor.#Step({ scenarist, cue, direction, key, location }));

      return this;
    }

    static #Step = class Step {
      #scenarist;
      #cue;
      #direction;
      #key;
      #location;
    };
  };
}
