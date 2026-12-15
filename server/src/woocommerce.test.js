import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchWooCommerceOrders } from "./woocommerce.js";

function jsonResponse(data, totalPages = 1) {
  return new Response(JSON.stringify(data), {
    headers: { "content-type": "application/json", "x-wp-totalpages": String(totalPages) }
  });
}

function configureWooCommerce(t, mockFetch) {
  const originalEnvironment = {
    url: process.env.WOOCOMMERCE_URL,
    key: process.env.WOOCOMMERCE_CONSUMER_KEY,
    secret: process.env.WOOCOMMERCE_CONSUMER_SECRET
  };
  const originalFetch = globalThis.fetch;
  process.env.WOOCOMMERCE_URL = "https://store.example";
  process.env.WOOCOMMERCE_CONSUMER_KEY = "test-key";
  process.env.WOOCOMMERCE_CONSUMER_SECRET = "test-secret";
  globalThis.fetch = mockFetch;

  t.after(() => {
    if (originalEnvironment.url === undefined) delete process.env.WOOCOMMERCE_URL;
    else process.env.WOOCOMMERCE_URL = originalEnvironment.url;
    if (originalEnvironment.key === undefined) delete process.env.WOOCOMMERCE_CONSUMER_KEY;
    else process.env.WOOCOMMERCE_CONSUMER_KEY = originalEnvironment.key;
    if (originalEnvironment.secret === undefined) delete process.env.WOOCOMMERCE_CONSUMER_SECRET;
    else process.env.WOOCOMMERCE_CONSUMER_SECRET = originalEnvironment.secret;
    globalThis.fetch = originalFetch;
  });
}

test("returns only processing order items in the recommended product category", async t => {
  const requests = [];
  configureWooCommerce(t, async input => {
    const url = new URL(input);
    requests.push(url);

    if (url.pathname.endsWith("/products/categories")) {
      return jsonResponse([{ id: 114, name: "Recommandez votre parfum" }]);
    }
    if (url.pathname.endsWith("/products")) {
      const page = Number(url.searchParams.get("page"));
      return jsonResponse([{ id: page === 1 ? 21 : 22 }], 2);
    }
    if (url.pathname.endsWith("/orders")) {
      const order = {
        id: 501,
        number: "1042",
        status: "processing",
        line_items: [
          {
            id: 1,
            product_id: 21,
            name: "Parfum recommandé",
            quantity: 2,
            meta_data: [
              { key: "Nom de création :", value: "Jardin de nuit" },
              { key: "Numéro de création :", value: "A-1" },
              { key: "creation_number", value: "Must not be used" }
            ]
          },
          { id: 2, product_id: 99, name: "Autre article", quantity: 1, meta_data: [] }
        ]
      };
      return Number(url.searchParams.get("page")) === 1
        ? jsonResponse([order], 2)
        : jsonResponse([order, { ...order, id: 502, number: "1043", line_items: [{ ...order.line_items[0], id: 3, product_id: 22 }] }], 2);
    }
    throw new Error(`Unexpected WooCommerce endpoint: ${url.pathname}`);
  });

  const orders = await fetchWooCommerceOrders();

  assert.deepEqual(orders.map(order => order.id), ["501", "502"]);
  assert.equal(orders[0].line_items.length, 1);
  assert.equal(orders[0].line_items[0].name, "Parfum recommandé");
  assert.equal(orders[0].line_items[0].quantity, 2);
  assert.deepEqual(orders[0].line_items[0].meta_data, [
    { key: "Nom de création :", value: "Jardin de nuit", display_value: undefined },
    { key: "Numéro de création :", value: "A-1", display_value: undefined }
  ]);
  assert.ok(requests.some(url =>
    url.pathname.endsWith("/products/categories") &&
    url.searchParams.get("search") === "Recommandez votre parfum"
  ));
  assert.ok(requests.filter(url => url.pathname.endsWith("/orders"))
    .every(url => url.searchParams.get("status") === "processing"));
});

test("reports a missing recommended category instead of returning unfiltered orders", async t => {
  configureWooCommerce(t, async () => jsonResponse([]));

  await assert.rejects(fetchWooCommerceOrders(), /product category not found/);
});

test("reports a concise maintenance message when WooCommerce returns an HTML error page", async t => {
  configureWooCommerce(t, async () => new Response("<html><head><title>Maintenance</title></head></html>", {
    status: 503,
    statusText: "Service Unavailable"
  }));

  await assert.rejects(fetchWooCommerceOrders(), /product categories error \(503\): Maintenance/);
});
