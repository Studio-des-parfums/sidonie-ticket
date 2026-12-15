import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demoOrders } from "./demoData.js";
import { fetchWooCommerceOrders } from "./woocommerce.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

let cachedOrders = null;
let cacheTime = 0;
const CACHE_MS = 60_000;

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "sidonie-ticket-api" });
});

app.get("/api/orders", async (req, res) => {
  try {
    let orders = demoOrders;
    let mode = "demo";

    if (req.query.refresh === "true" || !cachedOrders || Date.now() - cacheTime > CACHE_MS) {
      try {
        const wooOrders = await fetchWooCommerceOrders();
        if (wooOrders) {
          cachedOrders = wooOrders;
          cacheTime = Date.now();
        }
      } catch (error) {
        if (!cachedOrders) throw error;
        console.error("WooCommerce refresh failed; retaining the last successful order data.", error);
        return res.status(503).json({
          error: "WooCommerce est indisponible. Les dernières commandes récupérées sont conservées.",
          detail: error.message,
          stale: true,
          orders: cachedOrders,
          mode: "woocommerce",
          fetchedAt: new Date(cacheTime).toISOString()
        });
      }
    }
    if (cachedOrders) {
      orders = cachedOrders;
      mode = "woocommerce";
    }

    res.json({
      orders,
      mode,
      fetchedAt: new Date(cacheTime || Date.now()).toISOString()
    });
  } catch (error) {
    console.error(error);
    res.status(502).json({
      error: "Unable to retrieve WooCommerce orders.",
      detail: error.message
    });
  }
});

// Serve the built React app (same origin as the API).
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
app.use(express.static(clientDist));
app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(clientDist, "index.html")));

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`API running on http://localhost:${port}`));
