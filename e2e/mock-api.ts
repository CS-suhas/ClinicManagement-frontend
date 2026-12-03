import type { Page, Request, Route } from "@playwright/test";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type Reply = { status?: number; body?: unknown };

type Responder = (request: Request, url: URL) => Reply;

type Handler = { method: Method; pattern: RegExp; respond: Responder };

export type ApiCall = {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
};

function toPattern(path: string): RegExp {
  const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped.replace(/:[A-Za-z]+/g, "[^/]+")}$`);
}

function parseBody(request: Request): unknown {
  const raw = request.postData();
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export class MockApi {
  private readonly handlers: Handler[] = [];
  private readonly calls: ApiCall[] = [];
  readonly unhandled: string[] = [];

  on(method: Method, path: string, body: unknown): this {
    return this.respond(method, path, (): Reply => ({ body }));
  }

  fail(method: Method, path: string, status: number, body?: unknown): this {
    return this.respond(method, path, (): Reply => ({ status, body }));
  }

  respond(method: Method, path: string, respond: Responder): this {
    this.handlers.push({ method, pattern: toPattern(path), respond });
    return this;
  }

  callsTo(method: Method, path: string): ApiCall[] {
    const pattern = toPattern(path);
    return this.calls.filter(
      (call) => call.method === method && pattern.test(call.path),
    );
  }

  async attach(page: Page): Promise<void> {
    await page.route("**/api/**", (route) => this.handle(route));
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    this.calls.push({
      method,
      path: url.pathname,
      search: url.searchParams,
      body: parseBody(request),
    });
    const handler = this.handlers.findLast(
      (h) => h.method === method && h.pattern.test(url.pathname),
    );
    if (!handler) {
      this.unhandled.push(`${method} ${url.pathname}${url.search}`);
      await route.fulfill({ status: 501, json: { title: "Not mocked" } });
      return;
    }
    const { status = 200, body } = handler.respond(request, url);
    await route.fulfill(
      body === undefined ? { status } : { status, json: body },
    );
  }
}
