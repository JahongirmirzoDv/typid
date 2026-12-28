/**
 * The makers of practice tasks (docs/VIM.md, "Practice"): each takes chance as an `Rng` and the skills the learner has
 * met, and gives one item, or null when too little was met for it. The same seed gives the same item.
 */
export { makeHop } from "./make/hop";
export { isSaid, makeSay } from "./make/say";
export { makeEdit } from "./make/edit";
export { makePredict } from "./make/predict";
export { makeSlow } from "./make/slow";
