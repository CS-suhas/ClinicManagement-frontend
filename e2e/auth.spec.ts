import type { MeResponse } from "@/lib/api";
import { buildMe, expect, test } from "./fixtures";
import type { MockApi, Reply } from "./mock-api";
import {
  buildDashboard,
  CLIENT_ID,
  fakeIdToken,
  mockKeycloak,
  seedOidcUser,
  storedOidcUser,
} from "./support/account";

const NOW = new Date("2026-12-10T03:00:00Z");
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000);

const admin = buildMe({
  subject: "user-1",
  roles: ["admin"],
  displayName: "Ada Silva",
});

function mockAccount(api: MockApi, me: MeResponse, token: string): void {
  api
    .respond("GET", "/api/me", (request): Reply => {
      return request.headers().authorization === `Bearer ${token}`
        ? { body: me }
        : { status: 401 };
    })
    .on("GET", "/api/me/dashboard", buildDashboard());
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW });
  await page.clock.resume();
});

test.describe("signing in", () => {
  test("a signed-out visitor is sent to Keycloak with a PKCE request", async ({
    page,
    api,
    baseURL,
  }) => {
    const keycloak = await mockKeycloak(page, baseURL);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign in", exact: true })
      .click();

    await expect(page.getByRole("heading", { name: "Keycloak" })).toBeVisible();
    const url = new URL(page.url());
    expect(url.pathname).toBe(keycloak.authorizePath);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: CLIENT_ID,
      redirect_uri: new URL("/login/callback", baseURL).href,
      response_type: "code",
      scope: "openid profile email",
      code_challenge_method: "S256",
    });
    expect(url.searchParams.get("code_challenge")).toBeTruthy();
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(api.callsTo("GET", "/api/me")).toEqual([]);
  });

  test("create account goes to the Keycloak registration page", async ({
    page,
    api,
    baseURL,
  }) => {
    const keycloak = await mockKeycloak(page, baseURL);

    await page.goto("/login");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("heading", { name: "Keycloak" })).toBeVisible();
    const url = new URL(page.url());
    expect(url.pathname).toBe(keycloak.registrationsPath);
    expect(url.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(api.callsTo("GET", "/api/me")).toEqual([]);
  });

  test("the callback exchanges the code for a stored session", async ({
    page,
    api,
    baseURL,
  }) => {
    const keycloak = await mockKeycloak(page, baseURL);
    keycloak.replyToToken({
      body: {
        access_token: "fresh-access-token",
        refresh_token: "fresh-refresh-token",
        id_token: fakeIdToken("user-1", keycloak.authority),
        token_type: "Bearer",
        expires_in: 300,
        scope: "openid profile email",
      },
    });
    mockAccount(api, admin, "fresh-access-token");

    await page.goto("/login?next=%2Fdashboard");
    await page
      .getByRole("main")
      .getByRole("button", { name: "Sign in", exact: true })
      .click();
    await expect(page.getByRole("heading", { name: "Keycloak" })).toBeVisible();
    const state = new URL(page.url()).searchParams.get("state") ?? "";

    await page.goto(`/login/callback?code=e2e-code&state=${state}`);

    await expect
      .poll(() => storedOidcUser(page, baseURL))
      .toContain("fresh-access-token");
    const [exchange] = keycloak.tokenRequests;
    expect(exchange.get("grant_type")).toBe("authorization_code");
    expect(exchange.get("code")).toBe("e2e-code");
    expect(exchange.get("redirect_uri")).toBe(
      new URL("/login/callback", baseURL).href,
    );
    expect(exchange.get("code_verifier")).toBeTruthy();

    await page.goto("/dashboard");
    await expect(page.getByText("Welcome back, Ada Silva.")).toBeVisible();
  });

  test("a callback that does not match a pending sign-in shows an error", async ({
    page,
    api,
    baseURL,
  }) => {
    await mockKeycloak(page, baseURL);

    await page.goto("/login/callback?code=e2e-code&state=unknown-state");

    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Sign-in did not complete: No matching state found in storage",
    );
    await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(api.callsTo("GET", "/api/me")).toEqual([]);
  });
});

test.describe("session", () => {
  test("signing out ends the Keycloak session and forgets the tokens", async ({
    page,
    api,
    baseURL,
  }) => {
    const keycloak = await mockKeycloak(page, baseURL);
    await seedOidcUser(page, baseURL, {
      subject: "user-1",
      accessToken: "stored-access-token",
      refreshToken: "stored-refresh-token",
      expiresAt: NOW_SECONDS + 3600,
    });
    mockAccount(api, admin, "stored-access-token");

    await page.goto("/dashboard");
    await page
      .getByRole("banner")
      .getByRole("button", { name: /Ada Silva/ })
      .click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();

    await expect(page.getByRole("heading", { name: "Keycloak" })).toBeVisible();
    const url = new URL(page.url());
    expect(url.pathname).toBe(keycloak.endSessionPath);
    expect(url.searchParams.get("id_token_hint")).toBe(
      fakeIdToken("user-1", keycloak.authority),
    );
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe(
      new URL("/", baseURL).href,
    );
    expect(await storedOidcUser(page, baseURL)).toBeNull();
  });

  test("an expiring access token is refreshed before calling the API", async ({
    page,
    api,
    baseURL,
  }) => {
    const keycloak = await mockKeycloak(page, baseURL);
    keycloak.replyToToken({
      body: {
        access_token: "refreshed-access-token",
        refresh_token: "refreshed-refresh-token",
        token_type: "Bearer",
        expires_in: 300,
      },
    });
    await seedOidcUser(page, baseURL, {
      subject: "user-1",
      accessToken: "stale-access-token",
      refreshToken: "stored-refresh-token",
      expiresAt: NOW_SECONDS - 60,
    });
    mockAccount(api, admin, "refreshed-access-token");

    await page.goto("/dashboard");

    await expect(page.getByText("Welcome back, Ada Silva.")).toBeVisible();
    expect(keycloak.tokenRequests).toHaveLength(1);
    const [refresh] = keycloak.tokenRequests;
    expect(refresh.get("grant_type")).toBe("refresh_token");
    expect(refresh.get("refresh_token")).toBe("stored-refresh-token");
  });

  test("a rejected refresh sends the user back to sign in", async ({
    page,
    api,
    baseURL,
  }) => {
    const keycloak = await mockKeycloak(page, baseURL);
    await seedOidcUser(page, baseURL, {
      subject: "user-1",
      accessToken: "stale-access-token",
      refreshToken: "revoked-refresh-token",
      expiresAt: NOW_SECONDS - 60,
    });
    mockAccount(api, admin, "stale-access-token");

    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
    await expect(
      page.getByRole("main").getByRole("button", { name: "Sign in" }),
    ).toBeVisible();
    expect(keycloak.tokenRequests.length).toBeGreaterThan(0);
    expect(api.callsTo("GET", "/api/me")).toEqual([]);
    await expect.poll(() => storedOidcUser(page, baseURL)).toBeNull();
  });

  test("an API 401 clears the session and asks the user to sign in", async ({
    page,
    api,
    baseURL,
  }) => {
    await mockKeycloak(page, baseURL);
    await seedOidcUser(page, baseURL, {
      subject: "user-1",
      accessToken: "revoked-access-token",
      refreshToken: "stored-refresh-token",
      expiresAt: NOW_SECONDS + 3600,
    });
    mockAccount(api, admin, "some-other-token");

    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
    expect(api.callsTo("GET", "/api/me")).toHaveLength(1);
    await expect.poll(() => storedOidcUser(page, baseURL)).toBeNull();
  });
});
