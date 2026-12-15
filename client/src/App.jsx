import { useEffect, useMemo, useState } from "react";
import {
  Search, Users, Printer, RefreshCw, FlaskConical, Mail, Phone,
  MapPin, Package, SlidersHorizontal, CheckCircle2, AlertCircle,
  Menu, X, Sparkles
} from "lucide-react";

const initialLabel = {
  brand: "MAISON PARFUM",
  customer: "Camille Martin",
  perfume: "Vanille Noire",
  size: "50 ml",
  reference: "CMD-1001",
  footer: "EAU DE PARFUM"
};

function initials(customer) {
  return `${customer.firstName?.[0] || ""}${customer.lastName?.[0] || ""}`.toUpperCase() || "CL";
}

export default function App() {
  const [customers, setCustomers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("demo");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [label, setLabel] = useState(initialLabel);
  const [width, setWidth] = useState(50);
  const [height, setHeight] = useState(30);
  const [showSettings, setShowSettings] = useState(false);
  const [mobileListOpen, setMobileListOpen] = useState(false);

  async function loadCustomers(search = query) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      const response = await fetch(`/api/customers?${params.toString()}`);
      if (!response.ok) throw new Error("Le serveur n'a pas pu récupérer les clients.");
      const data = await response.json();
      setCustomers(data.customers || []);
      setMode(data.mode || "demo");
      if (selected) {
        const updated = data.customers?.find(c => c.id === selected.id);
        if (updated) setSelected(updated);
      }
    } catch (err) {
      setError(err.message || "Une erreur est survenue.");
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadCustomers(""); }, []);

  useEffect(() => {
    if (!selected) return;
    setLabel(current => ({
      ...current,
      customer: `${selected.firstName || ""} ${selected.lastName || ""}`.trim(),
      reference: selected.orderNumber || selected.id,
      perfume: selected.perfume || current.perfume
    }));
  }, [selected]);

  const resultLabel = useMemo(() => `${customers.length} résultat${customers.length > 1 ? "s" : ""}`, [customers]);

  function chooseCustomer(customer) {
    setSelected(customer);
    setMobileListOpen(false);
  }

  function updateLabel(key, value) {
    setLabel(current => ({ ...current, [key]: value }));
  }

  function printLabel() {
    if (!selected) return;
    window.print();
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-icon"><FlaskConical size={21} /></div>
          <div>
            <div className="brand-name">LABEL STUDIO</div>
            <div className="brand-subtitle">PERFUME WORKSPACE</div>
          </div>
        </div>
        <div className="topbar-right">
          <span className={`connection-pill ${mode === "woocommerce" ? "connected" : ""}`}>
            <span className="status-dot" />
            {mode === "woocommerce" ? "WooCommerce connecté" : "Mode démonstration"}
          </span>
          <button className="icon-button mobile-menu" onClick={() => setMobileListOpen(v => !v)} aria-label="Ouvrir la liste">
            {mobileListOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </header>

      <main className="main-content">
        <section className="page-heading">
          <div>
            <div className="eyebrow"><Sparkles size={14} /> ESPACE DE PERSONNALISATION</div>
            <h1>Étiquettes parfum</h1>
            <p>Recherchez un client, personnalisez son étiquette et imprimez-la.</p>
          </div>
          <button className="secondary-button" onClick={() => setShowSettings(v => !v)}>
            <SlidersHorizontal size={16} /> Paramètres d'étiquette
          </button>
        </section>

        {showSettings && (
          <section className="settings-panel">
            <div className="settings-title">Format d'impression</div>
            <div className="dimension-controls">
              <label>Largeur (mm)<input type="number" min="10" max="200" value={width} onChange={e => setWidth(Math.max(10, Number(e.target.value)))} /></label>
              <label>Hauteur (mm)<input type="number" min="10" max="200" value={height} onChange={e => setHeight(Math.max(10, Number(e.target.value)))} /></label>
            </div>
            <p>Le format choisi sera appliqué à l'impression. Utilisez une échelle de 100 % dans la boîte de dialogue d'impression.</p>
          </section>
        )}

        <div className={`workspace ${mobileListOpen ? "show-mobile-list" : ""}`}>
          <aside className="customer-panel">
            <div className="panel-heading">
              <div>
                <div className="panel-kicker">BASE CLIENTS</div>
                <h2>Clients</h2>
              </div>
              <div className="count-badge"><Users size={14} /> {customers.length}</div>
            </div>

            <form className="search-box" onSubmit={e => { e.preventDefault(); loadCustomers(query); }}>
              <Search size={17} />
              <input value={query} onChange={e => { setQuery(e.target.value); }} placeholder="Nom, e-mail, téléphone..." />
              {query && <button type="button" className="clear-search" onClick={() => { setQuery(""); loadCustomers(""); }} aria-label="Effacer"><X size={15}/></button>}
              <button type="submit" className="search-submit" aria-label="Rechercher"><Search size={16}/></button>
            </form>

            <div className="list-meta">
              <span>{resultLabel}</span>
              <button onClick={() => loadCustomers(query)} title="Actualiser"><RefreshCw size={14}/></button>
            </div>

            <div className="customer-list">
              {loading && <div className="empty-state"><RefreshCw className="spin" size={20}/>Chargement des clients...</div>}
              {!loading && error && <div className="error-state"><AlertCircle size={18}/>{error}</div>}
              {!loading && !error && customers.map(customer => (
                <button key={customer.id} className={`customer-row ${selected?.id === customer.id ? "active" : ""}`} onClick={() => chooseCustomer(customer)}>
                  <span className="avatar">{initials(customer)}</span>
                  <span className="customer-main">
                    <strong>{customer.firstName} {customer.lastName}</strong>
                    <small>{customer.email || customer.phone || "Coordonnées non renseignées"}</small>
                  </span>
                  <span className="row-chevron">›</span>
                </button>
              ))}
              {!loading && !error && customers.length === 0 && <div className="empty-state">Aucun client trouvé.</div>}
            </div>
            <div className="panel-footnote">Les données affichées sont des données de démonstration tant que WooCommerce n'est pas configuré.</div>
          </aside>

          <section className="editor-panel">
            {!selected ? (
              <div className="welcome-state">
                <div className="welcome-icon"><Users size={28}/></div>
                <h2>Sélectionnez un client</h2>
                <p>Choisissez un client dans la liste pour préparer son étiquette de parfum.</p>
                <button className="primary-button" onClick={() => setMobileListOpen(true)}>Afficher les clients</button>
              </div>
            ) : (
              <>
                <div className="editor-heading">
                  <div>
                    <div className="panel-kicker">FICHE CLIENT SÉLECTIONNÉE</div>
                    <h2>{selected.firstName} {selected.lastName}</h2>
                    <span className="customer-id">Référence {selected.orderNumber || selected.id}</span>
                  </div>
                  <button className="primary-button print-top" onClick={printLabel}><Printer size={16}/> Imprimer</button>
                </div>

                <div className="details-grid">
                  <div className="detail-item"><Mail size={16}/><div><small>E-mail</small><strong>{selected.email || "Non renseigné"}</strong></div></div>
                  <div className="detail-item"><Phone size={16}/><div><small>Téléphone</small><strong>{selected.phone || "Non renseigné"}</strong></div></div>
                  <div className="detail-item detail-address"><MapPin size={16}/><div><small>Adresse</small><strong>{selected.address || "Non renseignée"}</strong></div></div>
                  <div className="detail-item"><Package size={16}/><div><small>Commande</small><strong>{selected.orderNumber || "Non renseignée"}</strong></div></div>
                </div>

                <div className="preview-section">
                  <div className="section-title-row">
                    <div><div className="panel-kicker">APERÇU EN DIRECT</div><h3>Votre étiquette</h3></div>
                    <span className="format-tag">{width} × {height} mm</span>
                  </div>

                  <div className="preview-stage">
                    <div className="label-paper" style={{ "--label-width": `${width}mm`, "--label-height": `${height}mm` }}>
                      <div className="label-brand">{label.brand}</div>
                      <div className="label-rule"/>
                      <div className="label-customer">{label.customer || "Nom du client"}</div>
                      <div className="label-perfume">{label.perfume || "Nom du parfum"}</div>
                      <div className="label-size">{label.size || "Contenance"}</div>
                      <div className="label-rule bottom-rule"/>
                      <div className="label-footer">{label.footer}</div>
                      <div className="label-reference">{label.reference}</div>
                    </div>
                  </div>

                  <div className="edit-fields">
                    <div className="section-title-row"><div><div className="panel-kicker">PERSONNALISATION</div><h3>Contenu de l'étiquette</h3></div></div>
                    <div className="field-grid">
                      <label>Marque / enseigne<input value={label.brand} onChange={e => updateLabel("brand", e.target.value)} /></label>
                      <label>Nom affiché<input value={label.customer} onChange={e => updateLabel("customer", e.target.value)} /></label>
                      <label>Nom du parfum<input value={label.perfume} onChange={e => updateLabel("perfume", e.target.value)} /></label>
                      <label>Contenance<input value={label.size} onChange={e => updateLabel("size", e.target.value)} /></label>
                      <label>Référence<input value={label.reference} onChange={e => updateLabel("reference", e.target.value)} /></label>
                      <label>Texte secondaire<input value={label.footer} onChange={e => updateLabel("footer", e.target.value)} /></label>
                    </div>
                  </div>
                </div>

                <div className="action-bar">
                  <div className="ready-indicator"><CheckCircle2 size={16}/> Aperçu prêt à imprimer</div>
                  <button className="primary-button" onClick={printLabel}><Printer size={17}/> Imprimer l'étiquette</button>
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      <footer className="app-footer"><span>LABEL STUDIO</span><span>Version de démarrage · Connexion WooCommerce configurable</span></footer>

      <div className="print-only">
        <div className="print-label" style={{ "--print-width": `${width}mm`, "--print-height": `${height}mm` }}>
          <div className="label-brand">{label.brand}</div>
          <div className="label-rule"/>
          <div className="label-customer">{label.customer}</div>
          <div className="label-perfume">{label.perfume}</div>
          <div className="label-size">{label.size}</div>
          <div className="label-rule bottom-rule"/>
          <div className="label-footer">{label.footer}</div>
          <div className="label-reference">{label.reference}</div>
        </div>
      </div>
    </div>
  );
}
