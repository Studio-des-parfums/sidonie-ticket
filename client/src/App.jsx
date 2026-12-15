import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, ArrowLeft, ChevronRight, Clock3, FlaskConical,
  History, Package, Printer, RefreshCw,
  Search, ShoppingBag
} from "lucide-react";
import { assertLabelData, renderLabelCanvas } from "./printer/labelRenderer.js";
import {
  getBluetoothSupportMessage,
  getPrinterErrorMessage,
  NiimbotPrinter
} from "./printer/niimbotPrinter.js";

const HISTORY_KEY = "label-manager-print-history";
const USER_KEY = "label-manager-user";
const CREATION_NAME_KEY = "Nom de création :";
const CREATION_NUMBER_KEY = "Numéro de création :";

function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function getCreationValue(item, expectedKey) {
  const creation = item.meta_data?.find(({ key }) => key === expectedKey);
  const value = creation?.display_value || creation?.value;
  if (Array.isArray(value)) return value.join(", ").trim();
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function getRecommendedItems(order) {
  return order.line_items || [];
}

function formatDate(date) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit", month: "long", year: "numeric"
  }).format(date);
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short", timeStyle: "short"
  }).format(new Date(value));
}

export default function App() {
  const [page, setPage] = useState("home");
  const [orders, setOrders] = useState([]);
  const [mode, setMode] = useState("demo");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [perfume, setPerfume] = useState("");
  const [creationName, setCreationName] = useState("");
  const [creationNumber, setCreationNumber] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [history, setHistory] = useState(readHistory);
  const [historyQuery, setHistoryQuery] = useState("");
  const [user, setUser] = useState(() => localStorage.getItem(USER_KEY) || "");
  const [currentDate, setCurrentDate] = useState(() => formatDate(new Date()));
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [printerConnected, setPrinterConnected] = useState(false);
  const [printerName, setPrinterName] = useState("");
  const [printerModelName, setPrinterModelName] = useState("");
  const [printerDpi, setPrinterDpi] = useState(300);
  const [printerBusy, setPrinterBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printerError, setPrinterError] = useState("");
  const [printError, setPrintError] = useState("");
  const [printMessage, setPrintMessage] = useState("");
  const printerRef = useRef(null);
  const orderFetchInFlight = useRef(false);
  const bluetoothSupportMessage = getBluetoothSupportMessage();

  async function loadOrders() {
    if (orderFetchInFlight.current) return;
    orderFetchInFlight.current = true;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/orders");
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error(`L’API des commandes a renvoyé une réponse invalide (HTTP ${response.status}).`);
      }
      if (!data || typeof data !== "object") {
        throw new Error("L’API des commandes a renvoyé une réponse invalide.");
      }

      if (!response.ok) {
        if (data.stale === true && Array.isArray(data.orders)) {
          setOrders(data.orders);
          setMode(data.mode || "woocommerce");
        }
        const detail = data.detail || data.error || `Erreur HTTP ${response.status}`;
        if (/503/i.test(detail) && /maintenance/i.test(detail)) {
          throw new Error("WooCommerce est en maintenance (HTTP 503).");
        }
        throw new Error(`Échec de récupération WooCommerce : ${detail}`);
      }
      if (!Array.isArray(data.orders)) {
        throw new Error("L’API des commandes a renvoyé une liste invalide.");
      }

      setOrders(data.orders);
      setMode(data.mode || "demo");
    } catch (loadError) {
      setError(
        loadError instanceof TypeError && loadError.message === "Failed to fetch"
          ? "Le serveur des commandes est injoignable. Les commandes déjà affichées sont conservées."
          : loadError.message || "Une erreur est survenue pendant la récupération des commandes."
      );
    } finally {
      orderFetchInFlight.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrders();
    const updateDate = () => setCurrentDate(formatDate(new Date()));
    const refreshVisibleOrders = () => {
      if (document.visibilityState === "visible") void loadOrders();
    };
    const handleVisibilityChange = () => {
      updateDate();
      refreshVisibleOrders();
    };
    const timer = window.setInterval(updateDate, 60_000);
    const ordersTimer = window.setInterval(refreshVisibleOrders, 60_000);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(ordersTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const printer = new NiimbotPrinter(() => {
      setPrinterConnected(false);
      setPrinterName("");
      setPrinterModelName("");
      setPrinterDpi(300);
      setPrinterError("La connexion Bluetooth a été interrompue. Reconnectez l’imprimante.");
    });
    printerRef.current = printer;
    return () => {
      printer.disconnect().catch(disconnectError => {
        console.error("La déconnexion de l’imprimante a échoué.", disconnectError);
      });
      printerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selectedItem) {
      setPreviewUrl("");
      setPreviewError("");
      return undefined;
    }

    let cancelled = false;
    setPreviewUrl("");
    setPreviewError("");
    renderLabelCanvas({ creationName, creationNumber, currentDate, dpi: printerDpi })
      .then(canvas => {
        if (!cancelled) setPreviewUrl(canvas.toDataURL("image/png"));
      })
      .catch(renderError => {
        if (!cancelled) setPreviewError(getPrinterErrorMessage(renderError));
      });

    return () => {
      cancelled = true;
    };
  }, [selectedItem, creationName, creationNumber, currentDate, printerDpi]);

  const recommendedOrders = useMemo(
    () => orders.filter(order =>
      order.status === "processing" && getRecommendedItems(order).length > 0
    ),
    [orders]
  );
  const filteredHistory = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    return history.filter(entry =>
      !query || [entry.orderNumber, entry.productName, entry.creationName, entry.creationNumber, entry.user]
        .join(" ").toLowerCase().includes(query)
    );
  }, [history, historyQuery]);

  function openOrders() {
    setPage("recommended");
    setSelectedOrder(null);
    setSelectedItem(null);
  }

  function selectOrder(order) {
    setSelectedOrder(order);
    const items = getRecommendedItems(order);
    if (items.length === 1) {
      selectItem(items[0]);
      return;
    }
    setSelectedItem(null);
    setPerfume("");
    setCreationName("");
    setCreationNumber("");
    setQuantity(1);
  }

  function selectItem(item) {
    setSelectedItem(item);
    setPerfume(item.name || "");
    setCreationName(getCreationValue(item, CREATION_NAME_KEY));
    setCreationNumber(getCreationValue(item, CREATION_NUMBER_KEY));
    setQuantity(Math.max(1, Number(item.quantity) || 1));
  }

  function updateUser(value) {
    setUser(value);
    localStorage.setItem(USER_KEY, value);
  }

  async function connectPrinter() {
    setPrinterBusy(true);
    setPrinterError("");
    setPrintError("");
    setPrintMessage("");
    try {
      const printer = printerRef.current;
      if (!printer) throw new Error("Le service Bluetooth n’est pas prêt.");
      const connectedName = await printer.connect();
      setPrinterName(connectedName);
      setPrinterModelName(printer.getModelName());
      setPrinterDpi(printer.getDpi() || 300);
      setPrinterConnected(true);
    } catch (connectError) {
      setPrinterConnected(false);
      setPrinterName("");
      setPrinterModelName("");
      setPrinterDpi(300);
      setPrinterError(getPrinterErrorMessage(connectError));
    } finally {
      setPrinterBusy(false);
    }
  }

  async function disconnectPrinter() {
    setPrinterBusy(true);
    setPrinterError("");
    setPrintError("");
    setPrintMessage("");
    try {
      await printerRef.current?.disconnect();
      setPrinterConnected(false);
      setPrinterName("");
      setPrinterModelName("");
      setPrinterDpi(300);
    } catch (disconnectError) {
      const stillConnected = printerRef.current?.isConnected() ?? false;
      setPrinterConnected(stillConnected);
      if (!stillConnected) {
        setPrinterName("");
        setPrinterModelName("");
        setPrinterDpi(300);
      }
      setPrinterError(getPrinterErrorMessage(disconnectError));
    } finally {
      setPrinterBusy(false);
    }
  }

  async function printLabel() {
    setPrintError("");
    setPrintMessage("");
    if (!selectedOrder || !selectedItem) {
      setPrintError("Sélectionnez une commande et un parfum avant d’imprimer.");
      return;
    }
    const printer = printerRef.current;
    if (!printer?.isConnected()) {
      setPrintError("Connectez l’imprimante Bluetooth avant d’imprimer.");
      return;
    }
    try {
      assertLabelData({ creationName, creationNumber });
      if (!perfume.trim()) throw new Error("Le nom du parfum est absent.");
      if (!user.trim()) throw new Error("Indiquez votre nom pour l’historique.");
    } catch (validationError) {
      setPrintError(getPrinterErrorMessage(validationError));
      return;
    }

    setPrinting(true);
    try {
      const canvas = await renderLabelCanvas({ creationName, creationNumber, currentDate, dpi: printerDpi });
      await printer.printCanvas(canvas, quantity);
    } catch (printingError) {
      setPrintError(
        `${getPrinterErrorMessage(printingError)} Vérifiez l’étiquette avant de réessayer si l’imprimante a commencé à imprimer.`
      );
      setPrinting(false);
      return;
    }
    setPrinting(false);

    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      orderNumber: String(selectedOrder.number || selectedOrder.id),
      productName: perfume.trim(),
      creationName: creationName.trim(),
      creationNumber: creationNumber.trim(),
      quantity,
      printedAt: new Date().toISOString(),
      user: user.trim()
    };
    const nextHistory = [entry, ...history];
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
      setHistory(nextHistory);
    } catch (historyError) {
      console.error("L’impression est terminée mais l’historique local n’a pas pu être enregistré.", historyError);
      setPrintError("L’imprimante a confirmé l’impression, mais l’historique local n’a pas pu être enregistré.");
      return;
    }
    setPrintMessage("Impression confirmée par l’imprimante.");
  }

  const canPrint = Boolean(
    selectedItem && perfume.trim() && creationName.trim() && creationNumber.trim() && user.trim()
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand-lockup" onClick={() => setPage("home")} aria-label="Accueil">
          <span className="brand-icon"><FlaskConical size={20} /></span>
          <span><strong>STUDIO DES PARFUMS</strong><small>PRÉPARATION DES ÉTIQUETTES</small></span>
        </button>
        <div className="topbar-right">
          <span className={`connection-pill ${mode === "woocommerce" ? "connected" : ""}`}>
            <span className="status-dot" />
            {mode === "woocommerce" ? "WooCommerce connecté" : "Données de démonstration"}
          </span>
          <button className="nav-history" onClick={() => setPage("history")}>
            <History size={16} /><span>Historique</span>
          </button>
        </div>
      </header>

      <main className="main-content">
        {page === "home" ? (
          <>
            <section className="page-heading">
              <div><div className="eyebrow">ESPACE DE TRAVAIL</div><h1>Préparation des étiquettes</h1>
                <p>Retrouvez les commandes en cours et préparez les étiquettes de parfum. Mise à jour automatique toutes les minutes.</p></div>
            </section>
            <div className="home-cards">
              <button className="home-card" onClick={openOrders}>
                <span className="home-card-icon"><FlaskConical size={23} /></span>
                <span className="card-kicker">ÉTIQUETTES PARFUM</span><strong>Recommandés</strong>
                <span className="card-description">Préparer les parfums commandés et leurs étiquettes.</span>
                <span className="card-bottom"><span>{recommendedOrders.length} commande{recommendedOrders.length > 1 ? "s" : ""}</span><ChevronRight size={18} /></span>
              </button>
              <button className="home-card" disabled aria-label="Coffrets, bientôt disponible">
                <span className="home-card-icon"><Package size={23} /></span>
                <span className="card-kicker">ÉTIQUETTES COFFRET</span><strong>Coffrets</strong>
                <span className="card-description">La préparation des coffrets sera disponible prochainement.</span>
                <span className="card-bottom"><span>Bientôt disponible</span></span>
              </button>
            </div>
            <div className="home-history">
              <button className="history-card" onClick={() => setPage("history")}>
                <History size={19} /><span><strong>Historique des impressions</strong><small>{history.length} impression{history.length > 1 ? "s" : ""} enregistrée{history.length > 1 ? "s" : ""} sur cet appareil</small></span><ChevronRight size={18} />
              </button>
            </div>
            {error && <div className="notice error-notice"><AlertCircle size={17} />{error}{orders.length > 0 ? " Les commandes déjà récupérées restent visibles." : ""}</div>}
          </>
        ) : page === "history" ? (
          <section className="history-page">
            <button className="back-button" onClick={() => setPage("home")}><ArrowLeft size={16} /> Accueil</button>
            <div className="page-heading">
              <div><div className="eyebrow">TRAÇABILITÉ</div><h1>Historique des impressions</h1>
                <p>Impressions lancées depuis cet appareil.</p></div>
            </div>
            <label className="history-search"><Search size={17} /><input value={historyQuery} onChange={event => setHistoryQuery(event.target.value)} placeholder="Filtrer par commande, parfum ou utilisateur" /></label>
            {filteredHistory.length ? <div className="history-list">
              {filteredHistory.map(entry => <article className="history-row" key={entry.id}>
                <span className="history-icon"><Printer size={17} /></span>
                <div className="history-main"><strong>{entry.productName}</strong><span>Commande #{entry.orderNumber} · {entry.creationName ? `Nom de création : ${entry.creationName} · ` : ""}Numéro : ${entry.creationNumber}</span></div>
                <span className="history-quantity">× {entry.quantity}</span>
                <span className="history-meta"><span>{entry.user}</span><small><Clock3 size={13} />{formatDateTime(entry.printedAt)}</small></span>
              </article>)}
            </div> : <div className="empty-panel"><History size={24} /><strong>Aucune impression trouvée</strong><span>Les impressions enregistrées apparaîtront ici.</span></div>}
          </section>
        ) : (
          <section className="orders-page">
            <button className="back-button" onClick={() => setPage("home")}><ArrowLeft size={16} /> Accueil</button>
            <div className="page-heading">
              <div><div className="eyebrow">COMMANDES EN COURS</div><h1>Recommandés</h1>
                <p>Cliquez sur une commande. S’il y a plusieurs parfums, choisissez celui à préparer. Mise à jour automatique toutes les minutes.</p></div>
            </div>
            <div className="order-workspace">
              <section className="orders-panel">
                <div className="panel-title"><span><ShoppingBag size={17} /> Commandes</span><span className="order-count">{recommendedOrders.length}</span></div>
                {loading && !orders.length ? <div className="empty-panel"><RefreshCw className="spin" size={20} />Chargement des commandes…</div>
                  : error && !recommendedOrders.length ? <div className="empty-panel error-notice"><AlertCircle size={17} />{error}</div>
                    : <>
                      {error && <div className="notice error-notice order-refresh-warning"><AlertCircle size={16} />{error} Les commandes déjà récupérées sont conservées ; nouvelle tentative automatique dans une minute.</div>}
                      {recommendedOrders.length ? recommendedOrders.map(order => (
                        <button key={order.id} className={`order-card ${selectedOrder?.id === order.id ? "active" : ""}`} onClick={() => selectOrder(order)}>
                          <span className="order-card-top"><strong>Commande #{order.number || order.id}</strong><ChevronRight size={16} /></span>
                          <span className="order-card-meta">{getRecommendedItems(order).length} article{getRecommendedItems(order).length === 1 ? "" : "s"} · En cours</span>
                        </button>
                      )) : <div className="empty-panel"><Package size={23} /><strong>Aucune commande</strong><span>Aucune commande correspondante au statut « En cours ».</span></div>}
                    </>}
                <span className="panel-footnote">{mode === "demo" ? "Exemples de démonstration — configurez WooCommerce pour charger les commandes réelles." : "Les commandes sont consultées en lecture seule."}</span>
              </section>

              <section className="prepare-panel">
                {!selectedOrder ? <div className="empty-panel prepare-empty"><ShoppingBag size={27} /><strong>Sélectionnez une commande</strong><span>Son étiquette s’ouvrira directement si elle contient un seul parfum.</span></div> : (
                  <>
                    <div className="selected-order-heading"><div><div className="panel-kicker">COMMANDE SÉLECTIONNÉE</div><h2>#{selectedOrder.number || selectedOrder.id}</h2></div>
                      <span className="processing-tag"><span className="status-dot" /> En cours</span></div>
                    <div className="product-list">
                      {getRecommendedItems(selectedOrder).map(item => (
                        <button key={item.id} className={`product-row ${selectedItem?.id === item.id ? "active" : ""}`} onClick={() => selectItem(item)}>
                          <span className="product-icon"><FlaskConical size={17} /></span>
                          <span className="product-main"><strong>{item.name}</strong><small>Quantité commandée : {item.quantity}</small></span>
                          <ChevronRight size={16} />
                        </button>
                      ))}
                      {!getRecommendedItems(selectedOrder).length &&
                        <div className="empty-panel">Aucun article dans cet espace pour cette commande.</div>}
                    </div>

                    {selectedItem && (
                      <div className="label-editor">
                        <div className="section-title"><span><FlaskConical size={17} /> Étiquette du flacon</span><span className="format-tag">30 × 40 mm</span></div>
                        <div className="editor-grid">
                          <label>Nom du parfum <span className="required">*</span><input value={perfume} onChange={event => setPerfume(event.target.value)} /></label>
                          <label>Nom de création <span className="required">*</span><input value={creationName} onChange={event => setCreationName(event.target.value)} placeholder="Absent des métadonnées WooCommerce" /></label>
                          <label>Numéro de création <span className="required">*</span><input value={creationNumber} onChange={event => setCreationNumber(event.target.value)} placeholder="Absent des métadonnées WooCommerce" /></label>
                          <label>Quantité d’étiquettes<input type="number" min="1" max="99" value={quantity} onChange={event => setQuantity(Math.min(99, Math.max(1, Number(event.target.value) || 1)))} /></label>
                          <label>Date de création (aujourd’hui)<input value={currentDate} readOnly /></label>
                        </div>
                        <div className="preview-heading"><span>Aperçu avant impression</span><span>Graphisme original · 30 × 40 mm</span></div>
                        <div className="label-preview-stage">
                          {previewError ? <div className="notice error-notice"><AlertCircle size={16} />{previewError}</div>
                            : previewUrl ? <img className="label-preview-image" src={previewUrl} alt="Aperçu de l’étiquette 30 × 40 mm" />
                              : <span>Chargement de l’aperçu…</span>}
                        </div>
                        <div className="printer-panel">
                          <div className={`printer-state ${printerConnected ? "connected" : ""}`}>
                            <span className="status-dot" />
                            <span>
                              <strong>{printerConnected ? printerName || "Nom Bluetooth non communiqué" : "Imprimante Bluetooth"}</strong>
                              <small>{printerConnected ? `Connectée · ${printerModelName || "modèle reconnu"}` : "Non connectée"}</small>
                            </span>
                          </div>
                          <button
                            className="secondary-button"
                            onClick={printerConnected ? disconnectPrinter : connectPrinter}
                            disabled={printerBusy || (!printerConnected && Boolean(bluetoothSupportMessage))}
                          >
                            <Printer size={16} />
                            {printerBusy ? "Connexion…" : printerConnected ? "Déconnecter l’imprimante" : "Connecter l’imprimante"}
                          </button>
                        </div>
                        {bluetoothSupportMessage && <p className="printer-note">{bluetoothSupportMessage}</p>}
                        {printerError && <p className="print-blocker error-notice"><AlertCircle size={15} />{printerError}</p>}
                        <div className="editor-bottom">
                          <label className="user-field">Utilisateur pour l’historique<input value={user} onChange={event => updateUser(event.target.value)} placeholder="Votre nom" /></label>
                          <button className="primary-button" disabled={!canPrint || printing} onClick={printLabel}>
                            {printing ? <RefreshCw size={17} className="spin" /> : <Printer size={17} />}
                            {printing ? "Impression en cours…" : `Imprimer · ${quantity}`}
                          </button>
                        </div>
                        {printError && <p className="print-blocker error-notice"><AlertCircle size={15} />{printError}</p>}
                        {printMessage && <p className="print-blocker success-notice"><Printer size={15} />{printMessage}</p>}
                        {!canPrint && <p className="print-blocker"><AlertCircle size={15} />
                          {!creationName.trim() ? "Renseignez le nom de création. " : ""}
                          {!creationNumber.trim() ? "Renseignez le numéro de création. " : ""}
                          {!perfume.trim() ? "Renseignez le nom du parfum. " : ""}
                          {!user.trim() ? "Indiquez votre nom pour l’historique." : ""}
                        </p>}
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </section>
        )}
      </main>
      <footer className="app-footer"><span>STUDIO DES PARFUMS</span><span>{mode === "woocommerce" ? "Commandes WooCommerce · Lecture seule" : "Mode démonstration"}</span></footer>
    </div>
  );
}
