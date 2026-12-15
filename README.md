# Sidonie Ticket

Responsive React + Node.js starter application for searching WooCommerce customers and printing perfume bottle labels.

## Requirements

- Node.js 20+
- npm
- A WooCommerce store (optional for the demo)

## 1. Install

From the project root:

```bash
npm install
npm run install:all
```

## 2. Configure the server (optional)

Copy `server/.env.example` to `server/.env`.

```env
PORT=4000
WOOCOMMERCE_URL=https://your-store.com
WOOCOMMERCE_CONSUMER_KEY=
WOOCOMMERCE_CONSUMER_SECRET=
```

If the WooCommerce URL and both API keys are present, the API attempts to retrieve customers and orders from WooCommerce. Otherwise, it uses demo customers.

Keep API credentials on the Node.js server. Never put WooCommerce secrets in React environment variables or browser code.

In WooCommerce, create REST API credentials with **Read** permission.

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

The API currently serves the backend only. Deploy the `client/dist` folder to a static host, or configure your production web server to serve it and proxy `/api` to Node.

## Current features

- Responsive customer search and selection.
- Demo customer data.
- WooCommerce REST API integration scaffold (customers and orders).
- Label preview.
- Editable label text fields.
- Custom label width and height in millimeters.
- Browser print dialog with print CSS sized to the selected label.

## Notes for the next iteration

The exact label content, visual identity, printer model, and WooCommerce data mapping can be customized once those details are provided. For best physical sizing, disable "Fit to page" in the print dialog and use 100% scale when available.


## Docker development mode

Requirements: Docker Desktop (or Docker Engine) with the Compose plugin.

1. Optional: copy `server/.env.example` to `server/.env` and add your WooCommerce settings later.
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
