# JurisWoo Technical Specification / Spécification technique

---

## ENGLISH

## 1. Project overview
JurisWoo is a legaltech landing page and front-end wizard designed to help SMEs generate legal documents through a guided workflow. The current prototype includes a premium landing page, a responsive UI, and a multi-step wizard. The production goal is to connect this interface to a backend that can store form data, apply document logic, generate a legal draft, and export final files.

## 2. Main objectives
- Present JurisWoo as a premium cross-border legal document platform
- Let users choose a document type and complete a guided questionnaire
- Generate a structured legal draft from user inputs
- Support later escalation to local legal experts
- Prepare the product for multilingual and multi-jurisdiction expansion

## 3. Current deliverables
- Responsive landing page
- Mobile navigation
- Animated sections
- Multi-step wizard
- Front-end summary and preview
- No backend connection yet

## 4. Recommended front-end stack
- HTML5
- CSS3
- Vanilla JavaScript for MVP
- Optional later migration to React / Next.js / Vue if needed

## 5. Recommended backend stack
Any of the following are suitable:
- Node.js + Express / NestJS
- Laravel / PHP
- Python FastAPI

Recommended MVP backend responsibilities:
- receive form data
- validate user input
- store request in database
- map request to document template / clause engine
- call AI generation layer
- return generated text / DOCX / PDF metadata

## 6. Core modules
### 6.1 Landing page
- Hero section
- Document categories
- Value proposition
- How it works
- International positioning
- CTA block

### 6.2 Wizard module
- Step 1: context
- Step 2: parties
- Step 3: clauses and parameters
- Step 4: review and generate

### 6.3 Document generation module
- input normalization
- business rules by document type
- clause selection logic
- AI drafting prompt builder
- output formatter

### 6.4 Export module
- DOCX export
- PDF export
- optional bilingual export

### 6.5 Review / escalation module
- request expert review
- assign country / practice matching partner
- track review status

## 7. Recommended database entities
- users
- document_types
- jurisdictions
- document_requests
- document_answers
- clauses
- generated_documents
- review_requests
- partners

## 8. Suggested API flow
1. User completes wizard
2. Front end sends data to backend
3. Backend validates payload
4. Backend stores request
5. Backend builds generation context
6. Backend calls AI service
7. Backend stores generated output
8. Backend returns preview / file links / status

## 9. Functional requirements
- Responsive design
- Step persistence during navigation
- Validation before moving forward
- Dynamic summary in final step
- Preview text rendering
- Generate button should trigger API request
- Download links for DOCX / PDF in production

## 10. Non-functional requirements
- Secure input handling
- GDPR-aware architecture
- Modular code organization
- Easy template expansion
- Easy jurisdiction expansion
- Good mobile performance

## 11. MVP scope recommendation
Start with only these document types:
- Service agreement
- Sales agreement
- Partnership agreement
- NDA
- Terms & Conditions
- Freelance agreement

## 12. Production notes
The current prototype is suitable for:
- UX validation
- investor/demo presentation
- developer integration base

Before launch, production implementation should add:
- backend persistence
- AI generation
- file generation
- logs and monitoring
- error handling
- admin editing capability

---

## FRANÇAIS

## 1. Vue d’ensemble du projet
JurisWoo est une landing page legaltech avec un wizard front-end conçu pour aider les PME à générer des documents juridiques via un parcours guidé. Le prototype actuel inclut une landing page premium, une interface responsive et un formulaire multi-étapes. L’objectif de production est de connecter cette interface à un backend capable de stocker les données, d’appliquer une logique documentaire, de générer un brouillon juridique et d’exporter les fichiers finaux.

## 2. Objectifs principaux
- Positionner JurisWoo comme une plateforme premium de documents juridiques transfrontaliers
- Permettre à l’utilisateur de choisir un type de document et de remplir un questionnaire guidé
- Générer un brouillon juridique structuré à partir des données saisies
- Prévoir une escalade vers des experts juridiques locaux
- Préparer le produit à une extension multilingue et multi-juridictionnelle

## 3. Livrables actuels
- Landing page responsive
- Navigation mobile
- Sections animées
- Wizard multi-étapes
- Résumé et aperçu front-end
- Pas encore de connexion backend

## 4. Stack front-end recommandée
- HTML5
- CSS3
- JavaScript natif pour le MVP
- Migration possible plus tard vers React / Next.js / Vue si nécessaire

## 5. Stack backend recommandée
L’une des options suivantes convient :
- Node.js + Express / NestJS
- Laravel / PHP
- Python FastAPI

Responsabilités backend recommandées pour le MVP :
- recevoir les données du formulaire
- valider les entrées utilisateur
- stocker la demande en base de données
- mapper la demande vers un template / moteur de clauses
- appeler la couche de génération IA
- retourner le texte généré / les métadonnées DOCX / PDF

## 6. Modules principaux
### 6.1 Landing page
- Hero section
- Catégories de documents
- Proposition de valeur
- Fonctionnement
- Positionnement international
- Bloc CTA

### 6.2 Module wizard
- Étape 1 : contexte
- Étape 2 : parties
- Étape 3 : clauses et paramètres
- Étape 4 : vérification et génération

### 6.3 Module de génération documentaire
- normalisation des entrées
- règles métier par type de document
- logique de sélection des clauses
- construction du prompt IA
- formatage de sortie

### 6.4 Module d’export
- export DOCX
- export PDF
- export bilingue optionnel

### 6.5 Module de revue / escalade
- demande de relecture expert
- affectation à un partenaire selon pays / domaine
- suivi du statut de revue

## 7. Entités de base de données recommandées
- users
- document_types
- jurisdictions
- document_requests
- document_answers
- clauses
- generated_documents
- review_requests
- partners

## 8. Flux API suggéré
1. L’utilisateur remplit le wizard
2. Le front envoie les données au backend
3. Le backend valide la charge utile
4. Le backend stocke la demande
5. Le backend construit le contexte de génération
6. Le backend appelle le service IA
7. Le backend stocke la sortie générée
8. Le backend retourne l’aperçu / les liens de fichiers / le statut

## 9. Exigences fonctionnelles
- Design responsive
- Persistance des étapes pendant la navigation
- Validation avant passage à l’étape suivante
- Résumé dynamique dans la dernière étape
- Affichage d’un aperçu texte
- Le bouton générer doit déclencher un appel API
- Liens de téléchargement DOCX / PDF en production

## 10. Exigences non fonctionnelles
- Gestion sécurisée des entrées
- Architecture compatible RGPD
- Organisation de code modulaire
- Extension simple des templates
- Extension simple des juridictions
- Bonnes performances mobiles

## 11. Périmètre MVP recommandé
Commencer uniquement avec ces types de documents :
- Contrat de prestation
- Contrat de vente
- Contrat de partenariat
- NDA
- Conditions générales
- Contrat freelance

## 12. Notes de production
Le prototype actuel convient pour :
- validation UX
- démonstration investisseur / démo
- base d’intégration pour le développeur

Avant mise en ligne, l’implémentation de production doit ajouter :
- persistance backend
- génération IA
- génération de fichiers
- logs et monitoring
- gestion d’erreurs
- capacité d’édition côté admin
