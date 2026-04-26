// api/notion.js
// Proxy Vercel per evitare il CORS tra GitHub Pages e Notion API
// Il token NON va mai nel codice — si mette nelle variabili d'ambiente di Vercel

export default async function handler(req, res) {
  // Permetti richieste dal tuo dominio GitHub Pages
  // Cambia con il tuo URL esatto, es: https://tuonome.github.io
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  // Gestione preflight OPTIONS
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const NOTION_TOKEN = process.env.NOTION_TOKEN;
  const DATABASE_ID = process.env.NOTION_DATABASE_ID;

  if (!NOTION_TOKEN || !DATABASE_ID) {
    return res.status(500).json({
      error: "Variabili d'ambiente mancanti: NOTION_TOKEN e NOTION_DATABASE_ID",
    });
  }

  try {
    // Parametri di filtro/ordinamento opzionali passati dal frontend
    const body = req.method === "POST" ? req.body : {};

    const notionResponse = await fetch(
      `https://api.notion.com/v1/databases/${DATABASE_ID}/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${NOTION_TOKEN}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );

    if (!notionResponse.ok) {
      const error = await notionResponse.json();
      return res.status(notionResponse.status).json({ error });
    }

    const data = await notionResponse.json();

    // Trasforma i risultati in un formato più semplice per il frontend
    const progetti = data.results.map((page) => parseNotionPage(page));

    return res.status(200).json({ progetti, raw: data });
  } catch (err) {
    console.error("Errore proxy Notion:", err);
    return res.status(500).json({ error: err.message });
  }
}

// Funzione helper: estrae le proprietà comuni di Notion
// Adatta i nomi delle proprietà in base al tuo database
function parseNotionPage(page) {
  const props = page.properties;

  return {
    id: page.id,
    url: page.url,
    creato: page.created_time,
    modificato: page.last_edited_time,

    // ── Adatta questi nomi alle tue colonne Notion ──
    nome: getTitle(props["Nome"] || props["Name"] || props["Titolo"]),
    stato: getSelect(props["Stato"] || props["Status"]),
    cliente: getText(props["Cliente"]),
    indirizzo: getText(props["Indirizzo"] || props["Luogo"]),
    data_inizio: getDate(props["Data inizio"] || props["Start"]),
    data_fine: getDate(props["Data fine"] || props["End"] || props["Scadenza"]),
    budget: getNumber(props["Budget"]),
    note: getText(props["Note"]),
    responsabile: getPerson(props["Responsabile"] || props["Assegnato a"]),
  };
}

// ── Helper per i tipi di proprietà Notion ──

function getTitle(prop) {
  if (!prop) return "";
  return prop.title?.map((t) => t.plain_text).join("") || "";
}

function getText(prop) {
  if (!prop) return "";
  return prop.rich_text?.map((t) => t.plain_text).join("") || "";
}

function getSelect(prop) {
  if (!prop) return "";
  return prop.select?.name || "";
}

function getDate(prop) {
  if (!prop) return null;
  return prop.date?.start || null;
}

function getNumber(prop) {
  if (!prop) return null;
  return prop.number ?? null;
}

function getPerson(prop) {
  if (!prop) return "";
  return prop.people?.map((p) => p.name).join(", ") || "";
}
