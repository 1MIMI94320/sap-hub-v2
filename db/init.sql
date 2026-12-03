CREATE TABLE IF NOT EXISTS sap_troubleshooting_guides (
  id VARCHAR(50) PRIMARY KEY,
  composant VARCHAR(100) NOT NULL,
  section VARCHAR(20) NOT NULL,
  titre VARCHAR(255) NOT NULL,
  code_erreur VARCHAR(100),
  symptome TEXT NOT NULL,
  cause TEXT NOT NULL,
  resolution TEXT NOT NULL,
  code_snippet TEXT,
  sap_notes VARCHAR(100),
  votes INTEGER DEFAULT 0
);
