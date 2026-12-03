require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 10000;
const PRO_PASSWORD = process.env.PRO_PASSWORD || 'SAP-PRO-2027';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'SAP-ADMIN-2027';

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost')
    ? { rejectUnauthorized: false }
    : false
});

async function initDb() {
  try {
    const sqlPath = path.join(__dirname, 'db', 'init.sql');
    if (fs.existsSync(sqlPath)) {
      const sql = fs.readFileSync(sqlPath, 'utf8');
      await pool.query(sql);
    }
    console.log('Base de données SAP prête !');
  } catch (err) {
    console.error('Erreur initialisation DB:', err.message);
  }
}

app.post('/api/pro/verify', (req, res) => {
  const { password } = req.body || {};
  if (password && password === PRO_PASSWORD) return res.json({ ok: true });
  return res.status(401).json({ error: 'Code Pro invalide' });
});

app.post('/api/admin/verify', (req, res) => {
  const { password } = req.body || {};
  if (password && password === ADMIN_PASSWORD) return res.json({ ok: true });
  return res.status(401).json({ error: 'Mot de passe Admin invalide' });
});

app.get('/api/guides', async (req, res) => {
  try {
    const isPro = req.headers['x-pro-password'] === PRO_PASSWORD || req.headers['x-admin-password'] === ADMIN_PASSWORD;
    const { rows } = await pool.query('SELECT * FROM sap_troubleshooting_guides ORDER BY id ASC');
    const result = rows.map((row, idx) => {
      if (isPro || idx < 20) return { ...row, locked: false };
      return {
        ...row,
        resolution: '🔒 Résolution réservée aux membres Pro.',
        code_snippet: null,
        locked: true
      };
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/guides/import', async (req, res) => {
  if (req.headers['x-admin-password'] !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Non autorisé' });
  }
  const items = Array.isArray(req.body) ? req.body : (req.body.guides || []);
  if (!items.length) return res.status(400).json({ error: 'Aucune fiche fournie' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const g of items) {
      await client.query(
        `INSERT INTO sap_troubleshooting_guides
          (id, composant, section, titre, code_erreur, symptome, cause, resolution, code_snippet, sap_notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO UPDATE SET
          composant = EXCLUDED.composant,
          section = EXCLUDED.section,
          titre = EXCLUDED.titre,
          code_erreur = EXCLUDED.code_erreur,
          symptome = EXCLUDED.symptome,
          cause = EXCLUDED.cause,
          resolution = EXCLUDED.resolution,
          code_snippet = EXCLUDED.code_snippet,
          sap_notes = EXCLUDED.sap_notes`,
        [
          String(g.id || '').slice(0, 50),
          String(g.composant || 'Général').slice(0, 100),
          String(g.section || '1.0').slice(0, 20),
          String(g.titre || 'Sans titre').slice(0, 255),
          g.code_erreur ? String(g.code_erreur).slice(0, 100) : null,
          String(g.symptome || ''),
          String(g.cause || ''),
          String(g.resolution || ''),
          g.code_snippet || null,
          g.sap_notes ? String(g.sap_notes).slice(0, 100) : null
        ]
      );
    }
    await client.query('COMMIT');
    res.json({ imported: items.length });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

initDb().then(() => {
  app.listen(PORT, () => console.log(`Port ${PORT}`));
});
