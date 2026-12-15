const clean = (value = "") => String(value ?? "").trim();

function fromOrder(order) {
  const billing = order.billing || {};
  const shipping = order.shipping || {};
  const address = [
    shipping.address_1 || billing.address_1,
    shipping.address_2 || billing.address_2,
    shipping.postcode || billing.postcode,
    shipping.city || billing.city,
    shipping.country || billing.country
  ].filter(Boolean).join(", ");

  const firstItem = order.line_items?.[0];
  return {
    id: `order-${order.id}`,
    firstName: clean(billing.first_name),
    lastName: clean(billing.last_name),
    email: clean(billing.email),
    phone: clean(billing.phone),
    address,
    orderNumber: String(order.number || order.id || ""),
    perfume: clean(firstItem?.name),
    size: "",
    source: "woocommerce"
  };
}

function fromCustomer(customer) {
  const address = [
    customer.shipping?.address_1 || customer.billing?.address_1,
    customer.shipping?.postcode || customer.billing?.postcode,
    customer.shipping?.city || customer.billing?.city,
    customer.shipping?.country || customer.billing?.country
  ].filter(Boolean).join(", ");

  return {
    id: `customer-${customer.id}`,
    firstName: clean(customer.first_name || customer.billing?.first_name),
    lastName: clean(customer.last_name || customer.billing?.last_name),
    email: clean(customer.email || customer.billing?.email),
    phone: clean(customer.billing?.phone),
    address,
    orderNumber: "",
    perfume: "",
    size: "",
    source: "woocommerce"
  };
}

export async function fetchWooCommerceCustomers() {
  const baseUrl = process.env.WOOCOMMERCE_URL?.replace(/\/$/, "");
  const key = process.env.WOOCOMMERCE_CONSUMER_KEY;
  const secret = process.env.WOOCOMMERCE_CONSUMER_SECRET;

  if (!baseUrl || !key || !secret) return null;

  const auth = Buffer.from(`${key}:${secret}`).toString("base64");
  const headers = { Authorization: `Basic ${auth}` };
  const root = `${baseUrl}/wp-json/wc/v3`;

  const [ordersResponse, customersResponse] = await Promise.all([
    fetch(`${root}/orders?per_page=100&orderby=date&order=desc`, { headers }),
    fetch(`${root}/customers?per_page=100`, { headers })
  ]);

  if (!ordersResponse.ok) {
    const message = await ordersResponse.text();
    throw new Error(`WooCommerce orders error (${ordersResponse.status}): ${message.slice(0, 250)}`);
  }

  const orders = await ordersResponse.json();
  const orderCustomers = orders.map(fromOrder).filter(c => c.email || c.firstName || c.lastName);

  // Merge registered customers with order billing details; order records preserve guest customers.
  let registered = [];
  if (customersResponse.ok) {
    registered = (await customersResponse.json()).map(fromCustomer);
  }

  const merged = new Map();
  for (const customer of registered) {
    const key = customer.email.toLowerCase() || customer.id;
    merged.set(key, customer);
  }
  for (const customer of orderCustomers) {
    const key = customer.email.toLowerCase() || customer.id;
    const previous = merged.get(key);
    merged.set(key, previous ? {
      ...previous,
      ...Object.fromEntries(Object.entries(customer).filter(([, value]) => value))
    } : customer);
  }

  return [...merged.values()].sort((a, b) =>
    `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, "fr")
  );
}
