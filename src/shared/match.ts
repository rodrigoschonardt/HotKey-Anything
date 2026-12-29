import { copiesOf, matchLocator, type LocatorMatch } from "./locator";
import type { Binding } from "./storage";

export interface BindingMatch extends LocatorMatch {
  binding: Binding;
  /** True for the element the user picked, false for a copy of it in a repeated component. */
  exact: boolean;
}

/**
 * Finds every element the bindings could click on the page: each picked element
 * plus its copies. Confirmed matches win over weak ones, so an unrelated element
 * that merely sits where a bound one does on another page never competes with an
 * element that really is bound. Several bindings may share the same element.
 */
export function matchBindings(bindings: Binding[], doc: Document = document): BindingMatch[] {
  const matches = bindings.flatMap((binding): BindingMatch[] => {
    const match = matchLocator(binding.locator, doc);
    const copies = copiesOf(binding.locator, doc).filter((el) => el !== match?.el);
    return [
      ...(match ? [{ binding, ...match, exact: true }] : []),
      ...copies.map((el) => ({ binding, el, confirmed: true, exact: false })),
    ];
  });
  const confirmed = matches.filter((m) => m.confirmed);
  return confirmed.length ? confirmed : matches;
}

/** The element to show for a binding: the picked one, or else its first copy on the page. */
export function elementToShow(binding: Binding, doc: Document = document): Element | null {
  const matches = matchBindings([binding], doc);
  return (matches.find((m) => m.exact) ?? matches[0])?.el ?? null;
}

/** Labels for messages: “A”, “B” and “C”. */
export function labelList(bindings: Binding[]): string {
  const labels = bindings.map((b) => `“${b.label}”`);
  const last = labels.pop() ?? "";
  return labels.length ? `${labels.join(", ")} and ${last}` : last;
}
