import type { Provider } from "./schemas";

export function providerFullName(
  provider: Pick<Provider, "firstName" | "lastName">,
): string {
  return `${provider.firstName} ${provider.lastName}`.trim();
}
