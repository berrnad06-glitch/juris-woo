-- Phase 21: per-locale name/description for document_catalog.
-- Applied live via the Supabase MCP `apply_migration` tool and mirrored
-- here per the standing file-tracking instruction.
--
-- Client-reported gap: document type names/categories/descriptions in the
-- wizard's catalog browse UI don't translate when platform language
-- changes — name/description are single hardcoded (English, per Phase
-- 20b) columns not wired to the app's EN/FR/ES/AR toggle. name/description
-- stay the English canonical fields (unchanged meaning, still what's
-- written to document_requests.document_type — see catalog.ts). The new
-- _fr/_es/_ar columns are optional overrides the client consumes via
-- getCatalogName/getCatalogDescription, falling back to English when a
-- row has no translation (none should, after this migration, but keeps
-- future additions safe by default).
--
-- Also backfills description for the 7 original Phase R1 rows, which
-- were seeded with name only (description stayed null) — needed so every
-- row has a real English source description to translate from.

alter table public.document_catalog
  add column name_fr text,
  add column name_es text,
  add column name_ar text,
  add column description_fr text,
  add column description_es text,
  add column description_ar text;

-- Backfill missing English descriptions (original 7 rows, Phase R1).
update public.document_catalog set description = 'Formalize a service engagement with an independent freelancer.' where id = 'freelance_agreement';
update public.document_catalog set description = 'Govern the terms of a software or IT development engagement.' where id = 'it_development_agreement';
update public.document_catalog set description = 'Protect confidential information shared between parties.' where id = 'nda_confidentiality';
update public.document_catalog set description = 'Structure the rights and obligations of business partners.' where id = 'partnership_agreement';
update public.document_catalog set description = 'Define the terms of a sale of goods between the parties.' where id = 'sales_agreement';
update public.document_catalog set description = 'Formalize the terms of a service engagement between parties.' where id = 'service_agreement';
update public.document_catalog set description = 'Set out the terms governing use of the company''s products or services.' where id = 'terms_and_conditions';

-- Commercial
update public.document_catalog set
  name_fr = 'Conditions générales de vente', description_fr = 'Définir les règles applicables aux ventes de l''entreprise.',
  name_es = 'Condiciones generales de venta', description_es = 'Definir las reglas aplicables a las ventas de la empresa.',
  name_ar = 'الشروط والأحكام العامة للبيع', description_ar = 'تحديد القواعد المطبقة على مبيعات الشركة.'
  where id = 'cgv';

update public.document_catalog set
  name_fr = 'Contrat fournisseur', description_fr = 'Encadrer les conditions d''une relation commerciale avec un fournisseur.',
  name_es = 'Contrato de proveedor', description_es = 'Regular las condiciones de una relación comercial con un proveedor.',
  name_ar = 'عقد مورد', description_ar = 'تنظيم شروط العلاقة التجارية مع المورّد.'
  where id = 'contrat_fournisseur';

update public.document_catalog set
  name_fr = 'Contrat freelance', description_fr = 'Formaliser une mission avec un freelance indépendant.',
  name_es = 'Contrato de freelance', description_es = 'Formalizar una colaboración con un profesional autónomo.',
  name_ar = 'عقد عمل حر', description_ar = 'إضفاء الطابع الرسمي على تعاون مع عامل مستقل.'
  where id = 'freelance_agreement';

update public.document_catalog set
  name_fr = 'Contrat de développement informatique', description_fr = 'Encadrer les conditions d''une mission de développement logiciel ou informatique.',
  name_es = 'Contrato de desarrollo informático', description_es = 'Regular las condiciones de un proyecto de desarrollo de software o TI.',
  name_ar = 'عقد تطوير تقني', description_ar = 'تنظيم شروط مشروع تطوير برمجي أو تقني.'
  where id = 'it_development_agreement';

update public.document_catalog set
  name_fr = 'NDA – Confidentialité', description_fr = 'Protéger les informations confidentielles échangées entre les parties.',
  name_es = 'Acuerdo de confidencialidad (NDA)', description_es = 'Proteger la información confidencial compartida entre las partes.',
  name_ar = 'اتفاقية عدم إفصاح – السرية', description_ar = 'حماية المعلومات السرية المتبادلة بين الأطراف.'
  where id = 'nda_confidentiality';

update public.document_catalog set
  name_fr = 'Contrat de partenariat', description_fr = 'Structurer les droits et obligations des partenaires commerciaux.',
  name_es = 'Acuerdo de asociación', description_es = 'Estructurar los derechos y obligaciones de los socios comerciales.',
  name_ar = 'عقد شراكة', description_ar = 'تنظيم حقوق والتزامات الشركاء التجاريين.'
  where id = 'partnership_agreement';

update public.document_catalog set
  name_fr = 'Contrat de vente', description_fr = 'Définir les modalités d''une vente de biens entre les parties.',
  name_es = 'Contrato de compraventa', description_es = 'Definir las condiciones de una venta de bienes entre las partes.',
  name_ar = 'عقد بيع', description_ar = 'تحديد شروط بيع السلع بين الأطراف.'
  where id = 'sales_agreement';

update public.document_catalog set
  name_fr = 'Contrat de prestation de services', description_fr = 'Formaliser les modalités d''une prestation de services entre les parties.',
  name_es = 'Contrato de prestación de servicios', description_es = 'Formalizar las condiciones de una prestación de servicios entre las partes.',
  name_ar = 'عقد تقديم خدمات', description_ar = 'إضفاء الطابع الرسمي على شروط تقديم الخدمة بين الأطراف.'
  where id = 'service_agreement';

-- Compliance
update public.document_catalog set
  name_fr = 'Accord de sous-traitance des données', description_fr = 'Encadrer la relation avec un sous-traitant qui traite des données personnelles.',
  name_es = 'Acuerdo de tratamiento de datos', description_es = 'Regular la relación con un encargado que trata datos personales.',
  name_ar = 'اتفاقية معالجة البيانات', description_ar = 'تنظيم العلاقة مع جهة تعالج بيانات شخصية نيابة عنك.'
  where id = 'accord_sous_traitance_donnees';

update public.document_catalog set
  name_fr = 'Mentions légales', description_fr = 'Regrouper les informations légales obligatoires du site ou de l''activité.',
  name_es = 'Aviso legal', description_es = 'Reunir la información legal obligatoria del sitio o la actividad.',
  name_ar = 'الإشعار القانوني', description_ar = 'تجميع المعلومات القانونية الإلزامية للموقع أو النشاط.'
  where id = 'mentions_legales';

update public.document_catalog set
  name_fr = 'Politique de confidentialité', description_fr = 'Présenter les traitements de données personnelles et les droits des utilisateurs.',
  name_es = 'Política de privacidad', description_es = 'Presentar los tratamientos de datos personales y los derechos de los usuarios.',
  name_ar = 'سياسة الخصوصية', description_ar = 'عرض عمليات معالجة البيانات الشخصية وحقوق المستخدمين.'
  where id = 'politique_confidentialite';

update public.document_catalog set
  name_fr = 'Politique cookies', description_fr = 'Informer les visiteurs sur l''utilisation des cookies et technologies similaires.',
  name_es = 'Política de cookies', description_es = 'Informar a los visitantes sobre el uso de cookies y tecnologías similares.',
  name_ar = 'سياسة ملفات تعريف الارتباط', description_ar = 'إعلام الزوار باستخدام ملفات تعريف الارتباط والتقنيات المماثلة.'
  where id = 'politique_cookies';

update public.document_catalog set
  name_fr = 'Conditions générales', description_fr = 'Définir les règles régissant l''utilisation des produits ou services de l''entreprise.',
  name_es = 'Términos y condiciones', description_es = 'Establecer las reglas que rigen el uso de los productos o servicios de la empresa.',
  name_ar = 'الشروط والأحكام', description_ar = 'تحديد القواعد التي تحكم استخدام منتجات أو خدمات الشركة.'
  where id = 'terms_and_conditions';

-- Creation
update public.document_catalog set
  name_fr = 'Acte de cession de parts/actions', description_fr = 'Encadrer juridiquement une opération de cession de titres.',
  name_es = 'Acta de cesión de participaciones/acciones', description_es = 'Regular jurídicamente una operación de cesión de títulos.',
  name_ar = 'عقد تنازل عن حصص/أسهم', description_ar = 'تنظيم قانوني لعملية نقل ملكية الحصص أو الأسهم.'
  where id = 'cession_parts_actions';

update public.document_catalog set
  name_fr = 'Pacte d''associés', description_fr = 'Organiser les relations entre associés et anticiper les situations sensibles.',
  name_es = 'Pacto de socios', description_es = 'Organizar las relaciones entre socios y anticipar situaciones sensibles.',
  name_ar = 'اتفاقية الشركاء', description_ar = 'تنظيم العلاقات بين الشركاء واستباق المواقف الحساسة.'
  where id = 'pacte_associes';

update public.document_catalog set
  name_fr = 'Procès-verbal d''assemblée', description_fr = 'Formaliser une décision prise par les associés ou actionnaires.',
  name_es = 'Acta de asamblea', description_es = 'Formalizar una decisión tomada por los socios o accionistas.',
  name_ar = 'محضر اجتماع', description_ar = 'إضفاء الطابع الرسمي على قرار اتخذه الشركاء أو المساهمون.'
  where id = 'pv_assemblee';

update public.document_catalog set
  name_fr = 'Statuts de société', description_fr = 'Pour encadrer juridiquement la création ou la modification d''une société.',
  name_es = 'Estatutos de la sociedad', description_es = 'Para regular jurídicamente la constitución o modificación de una sociedad.',
  name_ar = 'النظام الأساسي للشركة', description_ar = 'لتنظيم تأسيس الشركة أو تعديلها من الناحية القانونية.'
  where id = 'statuts_de_societe';

-- Employment
update public.document_catalog set
  name_fr = 'Accord de télétravail', description_fr = 'Définir les modalités de travail à distance.',
  name_es = 'Acuerdo de teletrabajo', description_es = 'Definir las condiciones del trabajo a distancia.',
  name_ar = 'اتفاقية العمل عن بعد', description_ar = 'تحديد شروط العمل عن بعد.'
  where id = 'accord_teletravail';

update public.document_catalog set
  name_fr = 'Contrat de travail', description_fr = 'Formaliser la relation de travail selon le cadre applicable.',
  name_es = 'Contrato de trabajo', description_es = 'Formalizar la relación laboral según el marco aplicable.',
  name_ar = 'عقد عمل', description_ar = 'إضفاء الطابع الرسمي على علاقة العمل وفق الإطار المعمول به.'
  where id = 'contrat_travail';

update public.document_catalog set
  name_fr = 'Règlement intérieur', description_fr = 'Structurer les règles applicables au fonctionnement interne.',
  name_es = 'Reglamento interno', description_es = 'Estructurar las reglas aplicables al funcionamiento interno.',
  name_ar = 'اللائحة الداخلية', description_ar = 'تنظيم القواعد المطبقة على سير العمل الداخلي.'
  where id = 'reglement_interieur';

-- International
update public.document_catalog set
  name_fr = 'Contrat commercial international', description_fr = 'Structurer une relation commerciale entre entreprises de juridictions différentes.',
  name_es = 'Contrato comercial internacional', description_es = 'Estructurar una relación comercial entre empresas de distintas jurisdicciones.',
  name_ar = 'عقد تجاري دولي', description_ar = 'تنظيم علاقة تجارية بين شركات تابعة لاختصاصات قضائية مختلفة.'
  where id = 'contrat_commercial_international';

update public.document_catalog set
  name_fr = 'Contrat de distribution', description_fr = 'Organiser la commercialisation de produits sur un marché étranger.',
  name_es = 'Contrato de distribución', description_es = 'Organizar la comercialización de productos en un mercado extranjero.',
  name_ar = 'عقد توزيع', description_ar = 'تنظيم تسويق المنتجات في سوق أجنبية.'
  where id = 'contrat_distribution';

update public.document_catalog set
  name_fr = 'NDA international', description_fr = 'Protéger les informations confidentielles dans une relation transfrontalière.',
  name_es = 'NDA internacional', description_es = 'Proteger la información confidencial en una relación transfronteriza.',
  name_ar = 'اتفاقية عدم إفصاح دولية', description_ar = 'حماية المعلومات السرية في علاقة عابرة للحدود.'
  where id = 'nda_international';
