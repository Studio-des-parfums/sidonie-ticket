import "dotenv/config";
import express from "express";
import cors from "cors";
import { demoCustomers } from "./demoData.js";
import { fetchWooCommerceCustomers } from "./woocommerce.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

let cachedCustomers = null;
let cacheTime = 0;
const CACHE_MS = 60_000;

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "sidonie-ticket-api" });
});

app.get("/api/customers", async (req, res) => {
  try {
    const query = String(req.query.q || "").trim().toLowerCase();
    const forceDemo = req.query.demo === "true";

    let customers = demoCustomers;
    let mode = "demo";

    if (!forceDemo) {
      if (!cachedCustomers || Date.now() - cacheTime > CACHE_MS) {
        const wooCustomers = await fetchWooCommerceCustomers();
        if (wooCustomers) {
          cachedCustomers = wooCustomers;
          cacheTime = Date.now();
        }
      }
      if (cachedCustomers) {
        customers = cachedCustomers;
        mode = "woocommerce";
      }
    }

    const filtered = customers.filter(customer => {
      const haystack = [
        customer.firstName, customer.lastName, customer.email,
        customer.phone, customer.orderNumber, customer.perfume
      ].join(" ").toLowerCase();
      return !query || haystack.includes(query);
    });

    res.json({ customers: filtered, mode, total: filtered.length });
  } catch (error) {
    console.error(error);
    res.status(502).json({
      error: "Unable to retrieve WooCommerce customers.",
      detail: error.message
    });
  }
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`API running on http://localhost:${port}`));
