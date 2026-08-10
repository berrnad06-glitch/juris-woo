# JurisWoo Backend / API Handoff / Handoff Backend / API

---

## ENGLISH

## 1. Goal
This document explains how to connect the JurisWoo front-end wizard to a backend and AI generation pipeline.

## 2. Product flow
1. User opens the JurisWoo page
2. User completes the multi-step wizard
3. Front end sends structured data to backend
4. Backend validates and stores the request
5. Backend builds document-generation context
6. Backend calls AI drafting service
7. Backend stores generated result
8. Backend returns preview, status, and file metadata
9. User downloads output or requests expert review

## 3. Recommended architecture
### Front end
- landing page
- wizard UI
- summary screen
- API submission logic
- loading / success / error states

### Backend
- API layer
- validation layer
- persistence layer
- generation orchestration layer
- export layer
- review escalation layer

### AI layer
- prompt builder
- clause selection logic
- legal template context
- output post-processing

## 4. Suggested endpoints
### POST /api/document-requests
Create a new generation request.

Suggested payload:
```json
{
  "document_type": "partnership_agreement",
  "jurisdiction": "France",
  "language": "English",
  "relationship_type": "B2B",
  "business_context": "Cross-border B2B revenue-sharing partnership",
  "parties": {
    "party_a": "Alpha SAS",
    "party_b": "Beta Trading LLC",
    "party_a_country": "France",
    "party_b_country": "Morocco"
  },
  "terms": {
    "effective_date": "2026-08-07",
    "duration": "12 months",
    "amount": "EUR 12000",
    "payment_terms": "30 days"
  },
  "clauses": ["confidentiality", "termination", "gdpr"],
  "notes": "Distribution and shared market development"
}
```

### Response example
```json
{
  "request_id": "req_123",
  "status": "received",
  "message": "Request stored successfully"
}
```

### POST /api/document-requests/{id}/generate
Trigger generation for a stored request.

### GET /api/document-requests/{id}
Return request details and current status.

### GET /api/document-requests/{id}/preview
Return generated preview text.

### GET /api/document-requests/{id}/files
Return generated DOCX / PDF file URLs.

### POST /api/review-requests
Create expert review request.

## 5. Suggested status model
- draft
- received
- validating
- generating
- generated
- export_ready
- review_requested
- failed

## 6. Validation rules
Backend should validate:
- required fields present
- supported jurisdiction
- supported language
- safe text input
- valid document type
- valid clauses list

## 7. Database persistence recommendation
Suggested tables:
- document_requests
- document_request_parties
- document_request_terms
- document_request_clauses
- generated_documents
- generation_logs
- review_requests

## 8. AI generation pipeline
### Step A
Normalize the payload.

### Step B
Map request to document template and jurisdiction logic.

### Step C
Select relevant clauses.

### Step D
Build structured AI prompt including:
- document type
- legal context
- selected clauses
- parties
- economic terms
- jurisdiction
- language
- business notes

### Step E
Receive generated draft.

### Step F
Post-process output:
- clean formatting
- insert headings
- mark placeholders if any
- prepare preview version

### Step G
Store generated text and trigger export.

## 9. Export recommendation
Backend should support:
- plain text preview
- DOCX export
- PDF export
- optional bilingual export

Possible tools/libraries depend on stack:
- Node: docx, pdf-lib, puppeteer
- Laravel/PHP: PhpWord, dompdf, Snappy
- Python: python-docx, WeasyPrint, ReportLab

## 10. Front-end integration recommendation
Replace the current demo alert with:
- API request on final submit
- loading state on button
- success state with preview
- failure state with error message
- later: download buttons for final files

## 11. Security considerations
- validate and sanitize all inputs
- rate-limit submission endpoint
- log generation errors safely
- avoid exposing internal prompt logic publicly
- secure file delivery if documents are private

## 12. MVP recommendation
For the first version, do not build every possible legal document. Start with a small set and make generation reliable first.

---

## FRANÇAIS

## 1. Objectif
Ce document explique comment connecter le wizard front-end JurisWoo à un backend et à un pipeline de génération IA.

## 2. Flux produit
1. L’utilisateur ouvre la page JurisWoo
2. L’utilisateur remplit le wizard multi-étapes
3. Le front envoie des données structurées au backend
4. Le backend valide et stocke la demande
5. Le backend construit le contexte de génération documentaire
6. Le backend appelle le service de rédaction IA
7. Le backend stocke le résultat généré
8. Le backend retourne l’aperçu, le statut et les métadonnées de fichier
9. L’utilisateur télécharge la sortie ou demande une relecture expert

## 3. Architecture recommandée
### Front end
- landing page
- interface wizard
- écran de résumé
- logique de soumission API
- états de chargement / succès / erreur

### Backend
- couche API
- couche de validation
- couche de persistance
- couche d’orchestration de génération
- couche d’export
- couche d’escalade expert

### Couche IA
- constructeur de prompt
- logique de sélection des clauses
- contexte template juridique
- post-traitement de sortie

## 4. Endpoints suggérés
### POST /api/document-requests
Créer une nouvelle demande de génération.

Charge utile suggérée :
```json
{
  "document_type": "partnership_agreement",
  "jurisdiction": "France",
  "language": "English",
  "relationship_type": "B2B",
  "business_context": "Cross-border B2B revenue-sharing partnership",
  "parties": {
    "party_a": "Alpha SAS",
    "party_b": "Beta Trading LLC",
    "party_a_country": "France",
    "party_b_country": "Morocco"
  },
  "terms": {
    "effective_date": "2026-08-07",
    "duration": "12 months",
    "amount": "EUR 12000",
    "payment_terms": "30 days"
  },
  "clauses": ["confidentiality", "termination", "gdpr"],
  "notes": "Distribution and shared market development"
}
```

### Exemple de réponse
```json
{
  "request_id": "req_123",
  "status": "received",
  "message": "Request stored successfully"
}
```

### POST /api/document-requests/{id}/generate
Déclencher la génération pour une demande déjà stockée.

### GET /api/document-requests/{id}
Retourner les détails de la demande et son statut.

### GET /api/document-requests/{id}/preview
Retourner l’aperçu texte généré.

### GET /api/document-requests/{id}/files
Retourner les URL des fichiers DOCX / PDF générés.

### POST /api/review-requests
Créer une demande de relecture expert.

## 5. Modèle de statuts suggéré
- draft
- received
- validating
- generating
- generated
- export_ready
- review_requested
- failed

## 6. Règles de validation
Le backend doit valider :
- présence des champs obligatoires
- juridiction supportée
- langue supportée
- texte sûr
- type de document valide
- liste de clauses valide

## 7. Recommandation de persistance en base
Tables suggérées :
- document_requests
- document_request_parties
- document_request_terms
- document_request_clauses
- generated_documents
- generation_logs
- review_requests

## 8. Pipeline de génération IA
### Étape A
Normaliser la charge utile.

### Étape B
Mapper la demande vers le template documentaire et la logique juridictionnelle.

### Étape C
Sélectionner les clauses pertinentes.

### Étape D
Construire un prompt IA structuré incluant :
- type de document
- contexte juridique
- clauses sélectionnées
- parties
- conditions économiques
- juridiction
- langue
- notes métier

### Étape E
Recevoir le brouillon généré.

### Étape F
Post-traiter la sortie :
- nettoyage du format
- insertion des titres
- marquage des placeholders si besoin
- préparation de la version aperçu

### Étape G
Stocker le texte généré et déclencher l’export.

## 9. Recommandation d’export
Le backend doit supporter :
- aperçu texte brut
- export DOCX
- export PDF
- export bilingue optionnel

Outils / bibliothèques possibles selon la stack :
- Node : docx, pdf-lib, puppeteer
- Laravel/PHP : PhpWord, dompdf, Snappy
- Python : python-docx, WeasyPrint, ReportLab

## 10. Recommandation d’intégration front-end
Remplacer l’alerte de démo actuelle par :
- une requête API lors de la soumission finale
- un état de chargement sur le bouton
- un état de succès avec aperçu
- un état d’échec avec message d’erreur
- plus tard : boutons de téléchargement des fichiers finaux

## 11. Considérations sécurité
- valider et assainir toutes les entrées
- limiter le débit de l’endpoint de soumission
- journaliser les erreurs de génération de façon sûre
- éviter d’exposer publiquement la logique interne des prompts
- sécuriser la livraison des fichiers si les documents sont privés

## 12. Recommandation MVP
Pour la première version, ne pas construire tous les documents juridiques possibles. Commencer avec un petit ensemble et fiabiliser la génération avant d’élargir.
