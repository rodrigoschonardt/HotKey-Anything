import { matchLocator, type LocatorMatch } from "./locator";
import type { Binding } from "./storage";

export interface BindingMatch extends LocatorMatch {
  binding: Binding;
}

/**
 * Finds which bindings have their element on the page. Confirmed matches win
 * over weak ones, so an unrelated element that merely sits where a bound one
 * does on another page never competes with an element that really is bound.
 * Several entries may share the same element.
 */
export function matchBindings(bindings: Binding[], doc: Document = document): BindingMatch[] {
  const matches = bindings.flatMap((binding) => {
    const match = matchLocator(binding.locator, doc);
    return match ? [{ binding, ...match }] : [];
  });
  const confirmed = matches.filter((m) => m.confirmed);
  return confirmed.length ? confirmed : matches;
}

/** Labels for messages: “A”, “B” and “C”. */
export function labelList(bindings: Binding[]): string {
  const labels = bindings.map((b) => `“${b.label}”`);
  const last = labels.pop() ?? "";
  return labels.length ? `${labels.join(", ")} and ${last}` : last;
}
