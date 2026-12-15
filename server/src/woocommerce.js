const RECOMMENDED_CATEGORY = "Recommandez votre parfum";
const CREATION_METADATA_KEYS = new Set(["Nom de création :", "Numéro de création :"]);

function clean(value = "") {
  return String(value ?? "").trim();
}

async function fetchAllPages(root, params, auth, resource) {
  const results = [];
  let totalPages = 1;

  for (let page = 1; page <= totalPages; page += 1) {
    const url = new URL(root);
    url.search = new URLSearchParams({
      ...params,
      page: String(page)
    }).toString();
    const response = await fetch(url, {
      headers: { Authorization: `Basic ${auth}` }
    });

    if (!response.ok) {
      const body = await response.text();
      const title = body.match(/<title[^>]*>(.*?)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim();
      const detail = title || response.statusText || body.slice(0, 250);
      throw new Error(`WooCommerce ${resource} error (${response.status})${detail ? `: ${detail}` : ""}`);
    }

    const batch = await response.json();
    if (!Array.isArray(batch)) {
      throw new Error(`WooCommerce returned an invalid ${resource} response.`);
    }

    results.push(...batch);
    totalPages = Number(response.headers.get("x-wp-totalpages")) || 1;
  }

  return results;
}

function mapOrder(order, recommendedProductIds) {
  const lineItems = (order.line_items || [])
    .filter(item => recommendedProductIds.has(String(item.product_id)))
    .map(item => ({
      id: String(item.id),
      name: clean(item.name),
      quantity: Number(item.quantity) || 0,
      meta_data: (item.meta_data || []).flatMap(meta => {
        const key = clean(meta.key);
        const displayKey = clean(meta.display_key);
        const exactKey = CREATION_METADATA_KEYS.has(key) ? key : displayKey;
        if (!CREATION_METADATA_KEYS.has(exactKey)) return [];
        return [{
          key: exactKey,
          value: meta.value,
          display_value: meta.display_value
        }];
      })
    }));

  return {
    id: String(order.id),
    number: String(order.number || order.id),
    status: order.status,
    line_items: lineItems
  };
}

export async function fetchWooCommerceOrders() {
  const baseUrl = process.env.WOOCOMMERCE_URL?.replace(/\/$/, "");
  const key = process.env.WOOCOMMERCE_CONSUMER_KEY;
  const secret = process.env.WOOCOMMERCE_CONSUMER_SECRET;

  if (!baseUrl || !key || !secret) return null;

  const auth = Buffer.from(`${key}:${secret}`).toString("base64");
  const root = `${baseUrl}/wp-json/wc/v3`;
  const categories = await fetchAllPages(
    `${root}/products/categories`,
    { search: RECOMMENDED_CATEGORY, per_page: "100", _fields: "id,name" },
    auth,
    "product categories"
  );
  const category = categories.find(item =>
    clean(item.name).toLocaleLowerCase("fr") === RECOMMENDED_CATEGORY.toLocaleLowerCase("fr")
  );

  if (!category) {
    throw new Error(`WooCommerce product category not found: ${RECOMMENDED_CATEGORY}`);
  }

  const products = await fetchAllPages(
    `${root}/products`,
    { category: String(category.id), per_page: "100", _fields: "id" },
    auth,
    "recommended products"
  );
  const recommendedProductIds = new Set(products.map(product => String(product.id)));
  if (recommendedProductIds.size === 0) return [];

  const orders = await fetchAllPages(
    `${root}/orders`,
    {
      status: "processing",
      per_page: "100",
      orderby: "date",
      order: "asc",
      _fields: "id,number,status,line_items"
    },
    auth,
    "orders"
  );
  const seen = new Set();
  return orders
    .filter(order => {
      const id = String(order.id);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map(order => mapOrder(order, recommendedProductIds))
    .filter(order => order.status === "processing" && order.line_items.length > 0);
}
