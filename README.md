# Label Manager — Studio des Parfums

Application interne responsive pour préparer les étiquettes à partir des commandes WooCommerce.

## Requirements

- Node.js 20+
- npm
- A WooCommerce store (optional; the application starts with clearly marked demo orders)

## 1. Install

From the project root:

```bash
npm install
```

## 2. Configure the server (optional)

Create `server/.env` locally for WooCommerce credentials. This file is ignored by Git. Keep real credentials out of `server/.env.example`.

```env
PORT=4000
WOOCOMMERCE_URL=https://your-store.com
WOOCOMMERCE_CONSUMER_KEY=
WOOCOMMERCE_CONSUMER_SECRET=
```

If the WooCommerce URL and both API keys are present, the API retrieves orders with the `processing` status. Otherwise, it uses demonstration orders.

Keep API credentials on the Node.js server. Never put WooCommerce secrets in React environment variables or browser code.

In WooCommerce, create REST API credentials with **Read** permission. The integration only exposes order number, status, recommended product name and quantity, plus `Nom de création :` and `Numéro de création :` line-item metadata. It does not update orders or expose customer details to the browser.

## 3. Run in development

```bash
npm run dev
```

- React app: http://localhost:5173
- Node API: http://localhost:4000/api/health

The interface works immediately with sample data, even without WooCommerce credentials.

## 4. Production build

```bash
npm run build
npm start
```

The Node server serves `client/dist` and the `/api` routes from the same origin.

### Deploy on Railway

Connect the repository and select the `feature/label-manager` branch. Use the repository root as the service root, `npm run build` as the build command, `npm start` as the start command, and `/api/health` as the health-check path. Railway provides `PORT`.

Add `WOOCOMMERCE_URL`, `WOOCOMMERCE_CONSUMER_KEY`, and `WOOCOMMERCE_CONSUMER_SECRET` as private Railway service variables. Do not add credentials to `.env.example`, source files, or GitHub.

Railway's HTTPS domain is suitable for Web Bluetooth in supported browsers. Bluetooth still connects directly from the employee's browser to a nearby printer; Railway does not relay printer traffic.

## Current features and limitations

- Responsive home focused on Recommandés, with print history.
- Read-only WooCommerce order retrieval, filtered to `processing`, refreshed automatically once a minute while the app is open.
- Keeps the last successful order set visible and reports a clear warning when WooCommerce temporarily returns an error.
- Product filtering by the exact WooCommerce category `Recommandez votre parfum`; only matching line items are returned.
- Deduplicated order results and exact-key metadata lookup for creation names and numbers.
- Editable perfume name and creation fields, order quantity, and today's date.
- Original PDF label artwork preserved as vector SVG; the print image keeps its proportions and adds the creation name, number, and date.
- 30 × 40 mm portrait preview and monochrome raster output at the detected printer resolution.
- Direct browser Bluetooth printing through `@mmote/niimbluelib`, with model-specific tasks for the NIIMBOT B1 and B21 Pro.
- Local print history on the current browser/device, recorded only after the printer confirms the print task has finished.
- Coffret preparation is out of scope for the current iteration.

The source PDF artwork is kept unchanged; the overlay uses a matching serif fallback because the source lettering is converted to vector outlines. Printing requires a creation name, creation number, perfume name, and employee name for the print record.

### NIIMBOT B1 / B21 Pro Bluetooth printing

The browser connects directly to the printer; WooCommerce credentials remain on the Node.js server. The integration detects the printer model and uses the matching task from `@mmote/niimbluelib` (`B1` for the B1, `D110M_V4` for the B21 Pro); other models are refused. The app displays the Bluetooth name reported by the selected device but cannot rename the physical device. At 203 dpi, the B1 raster is 240 × 320 pixels (about 30 × 40 mm); at 300 dpi, the B21 Pro raster is 352 × 472 pixels (about 29.8 × 40 mm). Both follow the protocol's 8-pixel byte-width alignment.

Use Chrome or Edge on a computer, or Chrome on Android, with Bluetooth enabled. Web Bluetooth requires HTTPS, except on `localhost`, and asks the user to select a device. Safari and iOS browsers do not provide the required Web Bluetooth support. Bluetooth printing has not been physically verified as part of this software change; a successful build or browser connection alone does not establish that the label prints correctly.

To perform a real-device test:

1. Start the app using `npm run dev` and open `http://localhost:5173` in Chrome or Edge.
2. Select a recommended order and an item with a creation name and number.
3. Turn on the B1 or B21 Pro and click **Connecter l’imprimante**. Select it in the browser's Bluetooth dialog and confirm the UI shows the Bluetooth name and detected model.
4. Inspect the 30 × 40 mm preview and click **Imprimer** with quantity 1.
5. Check the physical orientation, artwork, text legibility, and label edges. Only then test multiple copies and a deliberate disconnect/reconnect.

Do not treat the browser status as confirmation of physical output: confirm the printed label itself. The application adds a history entry only after the library reports the print task as finished.


## Docker development mode

Requirements: Docker Desktop (or Docker Engine) with the Compose plugin.

1. Optional: create `server/.env` locally with your WooCommerce settings. Do not copy real credentials into `server/.env.example`.
2. Start the development containers:

```bash
docker compose up --build
```

3. Open:
- React/Vite: http://localhost:5173
- Node/Express API health: http://localhost:4000/api/health

The source folders are bind-mounted into the containers. React Fast Refresh and Node's `--watch` mode reload changes during development.

Stop the containers with `Ctrl+C`, or run:

```bash
docker compose down
```

To rebuild after changing dependencies:

```bash
docker compose down
docker compose build --no-cache
docker compose up
```

The API credentials stay in `server/.env` and are never sent to the React browser bundle.
