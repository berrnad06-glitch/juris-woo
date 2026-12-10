// Statuts constitutifs (SAS, plusieurs associés) — the client's own
// 29-article text, stored as data rather than built as a string.
//
// Source: "sas_statuts_sans_adresses_persos_modele.pdf" (client, via
// Slack). Lifted from the PDF, not from their HTML prototype: the
// prototype's STATUTS_SASU is the single-associate SASU text and stops at
// 25 articles, so it is missing Comptes courants d'associés, Transmission
// des actions (preemption and agrément), Exclusion d'un associé, and the
// split of the collective-decision article into Domaine and Modalités.
// Those are exactly the clauses a multi-associate company needs, so the
// PDF is the authority here. See statutsSasu.ts for the SASU text.
//
// The wording is the client's lawyer's, reproduced verbatim: do not edit
// it. Every change needs a matching bump of STATUTS_SAS_VERSION so a
// generated PDF can be traced to the wording it came from.
//
// Placeholders are {{key}}. A block whose third element is "associates"
// is emitted once per founder, with {{a.*}} resolved for that founder.

/** One line of the document; `repeat` emits it once per founder. */
export type SasBlock =
  | readonly [tag: "p" | "h2" | "h3" | "li", text: string]
  | readonly [tag: "p" | "h2" | "h3" | "li", text: string, repeat: "associates"];

export const STATUTS_SAS_VERSION = "statuts-sas-client-pdf-2026-12-07";

export const STATUTS_SAS: readonly SasBlock[] = [
  ["p", "Les soussignés :"],
  ["li", "{{a.name}}, de nationalité {{a.nat}}, né(e) le {{a.naiss}} à {{a.lieu}} ;", "associates"],
  ["p", "(ci-après ensemble les « Associés » et individuellement un « Associé »)"],
  [
    "p",
    "Ont établi ainsi qu'il suit les statuts d'une Société par actions simplifiée devant exister entre eux et entre toute personne qui deviendrait ultérieurement propriétaire d'actions, et ont désigné les premiers dirigeants de ladite société (la « Société »).",
  ],
  ["h2", "Article 1 - Forme de la Société"],
  [
    "p",
    "Il est constitué par les présentes, sous la forme d'une société par actions simplifiée, une société qui sera régie par les dispositions législatives et réglementaires en vigueur, notamment les dispositions des articles L. 227-1 et suivants du code de commerce, ainsi que par les présents statuts (les « Statuts »).",
  ],
  [
    "p",
    "La Société fonctionne indifféremment sous la même forme avec un ou plusieurs associés. En cas de réunion de toutes les actions en une seule main, l'associé unique exerce seul les pouvoirs dévolus à la collectivité des associés par les Statuts ; les clauses relatives à la transmission des actions, au droit de préemption, à l'agrément et à l'exclusion sont alors sans objet.",
  ],
  ["p", "Elle ne peut procéder à une offre au public de titres financiers."],
  ["h2", "Article 2 - Objet"],
  ["p", "La Société a pour objet, tant en France qu'à l'étranger :"],
  [
    "p",
    "L'objet social inclut également, plus généralement, toutes opérations économiques, juridiques, industrielles, commerciales, civiles, financières, mobilières ou immobilières se rapportant directement ou indirectement à son objet social (y compris toute activité de conseil se rapportant directement ou indirectement à l'objet social), ou à tous objets similaires, connexes ou complémentaires ou susceptibles d'en favoriser l'extension ou le développement. La Société peut agir, tant en France qu'à l'étranger, pour son compte ou pour le compte de tiers, soit seule, soit en participation, association, groupement d'intérêt économique ou société, avec toutes autres sociétés ou personnes et réaliser, sous quelque forme que ce soit, directement ou indirectement, les opérations rentrant dans son objet.",
  ],
  [
    "p",
    "La Société peut également prendre, sous toutes formes, tous intérêts et participations dans toutes affaires et entreprises françaises et étrangères, quel que soit leur objet.",
  ],
  ["h2", "Article 3 - Dénomination"],
  ["p", "La dénomination sociale de la Société est {{denom}}"],
  [
    "p",
    "Tous les actes et documents émanant de la Société et destinés aux tiers doivent indiquer la dénomination sociale précédée ou suivie immédiatement et lisiblement des mots « société par actions simplifiée » ou des initiales « SAS », et de l'énonciation du montant du capital social, du lieu et du numéro d'immatriculation de la Société au registre du commerce et des sociétés.",
  ],
  ["h2", "Article 4 - Siège social"],
  ["p", "Le siège social est fixé au {{siege}}"],
  [
    "p",
    "Il peut être transféré par simple décision du Président en tout autre lieu en France métropolitaine si le siège social est fixé en France métropolitaine, et dans le même département, région ou collectivité d'outre-mer si le siège social est fixé dans un département, une région ou une collectivité d'outre-mer, sous réserve de ratification par la plus prochaine décision collective des Associés.",
  ],
  [
    "p",
    "Le siège social peut également être transféré en tout lieu en vertu d'une décision collective extraordinaire des Associés prise dans les conditions de l'Article 17.",
  ],
  [
    "p",
    "Lors d'un transfert décidé par le Président, celui-ci est autorisé à modifier les Statuts en conséquence.",
  ],
  [
    "p",
    "Des agences, succursales et dépôts peuvent être créés en tous lieux et en tous pays par simple décision du Président, qui peut ensuite les transférer et les supprimer comme il l'entend.",
  ],
  ["h2", "Article 5 - Durée"],
  [
    "p",
    "La durée de la Société est fixée à quatre-vingt-dix-neuf (99) années, à compter de la date de son immatriculation au registre du commerce et des sociétés, sauf décision de dissolution anticipée ou de prorogation.",
  ],
  [
    "p",
    "Un an au moins avant la date d'expiration de la Société, le Président provoque une décision collective des Associés à l'effet de décider si la Société doit être prorogée.",
  ],
  ["h2", "Article 6 - Exercice social"],
  [
    "p",
    "L'exercice social a une durée de douze (12) mois, commence le {{debut}} et se termine le {{fin}} de chaque année.",
  ],
  [
    "p",
    "Exceptionnellement, le premier exercice commencera à courir à compter du jour de l'immatriculation de la Société au registre du commerce et des sociétés et sera clos le {{premier}}",
  ],
  ["h2", "Article 7 - Apports"],
  [
    "p",
    "A la constitution de la Société, les Associés font apport à la Société des sommes suivantes :",
  ],
  [
    "li",
    "{{a.name}}, la somme de {{a.amount}}, en rémunération de laquelle il lui est attribué {{a.shares}} actions ;",
    "associates",
  ],
  [
    "p",
    "Soit un montant total d'apports en numéraire de {{capital}} euros, correspondant à {{nb}} actions d'une valeur nominale de {{nominal}} € chacune.",
  ],
  ["p", "Les actions ont été souscrites en totalité et libérées intégralement."],
  [
    "p",
    "Les fonds correspondant aux apports en numéraire ont été déposés par {{deposant}}, dûment mandaté(e) à cet effet par chacun des Associés, sur le compte ouvert au nom de la Société en formation auprès de {{banque}}, ainsi qu'il résulte du certificat établi par le dépositaire des fonds, sur présentation notamment de la liste des souscripteurs mentionnant, pour chaque Associé, la somme versée. Cette liste, jointe aux présents Statuts, est certifiée sincère et véritable par le représentant légal de la Société.",
  ],
  ["h2", "Article 8 - Capital social"],
  ["p", "Le capital social est fixé à la somme de {{capital}} euros."],
  [
    "p",
    "Il est divisé en {{nb}} actions de {{nominal}} € de valeur nominale chacune, toutes de même catégorie, intégralement souscrites et libérées à la constitution, et attribuées aux Associés en proportion de leurs apports respectifs, à savoir :",
  ],
  ["li", "{{a.name}} : {{a.shares}} actions, soit {{a.pct}} % du capital ;", "associates"],
  ["li", "capital ;"],
  ["li", "capital ;"],
  ["p", "Total : {{nb}} actions."],
  ["h2", "Article 9 - Modifications du capital social"],
  [
    "p",
    "Le capital social peut être augmenté, réduit ou amorti dans les conditions prévues par la loi, par décision collective extraordinaire des Associés prise dans les conditions visées à l'Article 17 ci-après.",
  ],
  [
    "p",
    "Les Associés peuvent déléguer au Président les pouvoirs nécessaires à l'effet de réaliser, dans le délai légal, l'augmentation de capital en une ou plusieurs fois, d'en fixer les modalités, d'en constater la réalisation et de procéder à la modification corrélative des Statuts.",
  ],
  [
    "p",
    "Le capital doit être intégralement libéré avant toute émission d'actions nouvelles à libérer en numéraire, à peine de nullité de l'opération.",
  ],
  [
    "p",
    "En cas d'émission d'actions nouvelles, les actions sont émises soit à leur montant nominal, soit à ce montant majoré d'une prime d'émission.",
  ],
  [
    "p",
    "Les actions nouvelles sont libérées soit en espèces, soit par compensation avec des créances certaines, liquides et exigibles sur la Société, soit par incorporation de réserves, bénéfices ou primes d'émission, soit par apport en nature, soit par fusion ou scission, soit par tout autre mode prévu par la loi.",
  ],
  [
    "p",
    "Les Associés ont, proportionnellement au nombre de leurs actions, un droit de préférence à la souscription des actions de numéraire émises pour réaliser une augmentation de capital. Ils peuvent renoncer à titre individuel à ce droit. La collectivité des Associés peut le supprimer en faveur d'une ou plusieurs personnes dénommées dans le respect des conditions prévues par la loi.",
  ],
  [
    "p",
    "L'admission de tout nouvel associé à l'occasion d'une augmentation de capital est soumise à la procédure d'agrément prévue à l'Article 13.4, la décision d'augmentation de capital emportant agrément des souscripteurs qui y sont dénommés.",
  ],
  ["h2", "Article 10 - Forme des actions"],
  ["p", "Les actions ont la forme nominative."],
  [
    "p",
    "Elles donnent lieu à une inscription en compte ouvert par la Société au nom de chaque Associé, dans les conditions et selon les modalités prévues par la loi et les règlements en vigueur. Ces comptes sont tenus chronologiquement dans un registre coté et paraphé dénommé « registre des mouvements de titres ».",
  ],
  [
    "p",
    "Une attestation d'inscription en compte est délivrée par la Société à tout Associé qui en fait la demande.",
  ],
  [
    "p",
    "Il peut être créé des actions de préférence, avec ou sans droit de vote, assorties de droits particuliers de toute nature, à titre temporaire ou permanent, dans le respect des dispositions légales en vigueur.",
  ],
  ["h2", "Article 11 - Droits et obligations attachés aux"],
  ["h2", "actions"],
  [
    "p",
    "Chaque action donne droit dans les bénéfices, l'actif social et le boni de liquidation à une part proportionnelle à la quotité du capital qu'elle représente.",
  ],
  [
    "p",
    "Elle donne en outre le droit au vote et à la représentation lors des décisions collectives, ainsi que le droit d'être informé sur la marche de la Société et d'obtenir communication de certains documents sociaux aux époques et dans les conditions prévues par la loi et les Statuts. Chaque action donne droit à son propriétaire à une voix lors des décisions collectives.",
  ],
  ["p", "Les Associés ne sont responsables du passif social qu'à concurrence de leurs apports."],
  ["p", "Les droits et obligations suivent l'action quel qu'en soit le titulaire."],
  [
    "p",
    "Les actions sont indivisibles à l'égard de la Société. Les copropriétaires indivis d'actions sont représentés par l'un d'eux ou par un mandataire commun de leur choix. A défaut d'accord entre eux sur le choix du mandataire, celui-ci est désigné par ordonnance du Président du tribunal de commerce statuant en référé à la demande du copropriétaire le plus diligent.",
  ],
  [
    "p",
    "Le droit de vote attaché à l'action appartient au nu-propriétaire, sauf pour les décisions collectives relatives à l'affectation des bénéfices de la Société où il appartient à l'usufruitier. Dans tous les cas, le nu-propriétaire peut participer aux décisions collectives même à celles pour lesquelles il ne jouit pas du droit de vote.",
  ],
  [
    "p",
    "Chaque fois qu'il est nécessaire de posséder plusieurs actions pour exercer un droit quelconque, les propriétaires d'actions isolées ou en nombre inférieur à celui requis ne peuvent exercer ce droit qu'à la condition de faire leur affaire personnelle du groupement et, éventuellement, de l'achat ou de la vente d'actions nécessaires.",
  ],
  [
    "p",
    "La propriété d'une action comporte de plein droit adhésion aux Statuts de la Société et aux décisions collectives des Associés.",
  ],
  ["h2", "Article 12 - Comptes courants d'associés"],
  [
    "p",
    "Les Associés peuvent mettre ou laisser à la disposition de la Société toutes sommes dont celle-ci peut avoir besoin, sous forme d'avances en compte courant.",
  ],
  [
    "p",
    "Les conditions et modalités de ces avances, notamment leur rémunération éventuelle et les conditions de leur retrait, sont déterminées d'un commun accord entre le Président et l'Associé intéressé, dans le respect de la procédure des conventions réglementées visée à l'Article 18 lorsqu'elle est applicable.",
  ],
  [
    "p",
    "Sauf convention contraire, le remboursement d'une avance en compte courant ne peut être exigé qu'avec un préavis de trois (3) mois notifié à la Société.",
  ],
  ["h2", "Article 13 - Transmission des actions"],
  ["h3", "Article 13.1 - Définitions"],
  [
    "p",
    "Pour l'application du présent article, le terme « Cession » désigne toute opération, à titre onéreux ou gratuit, entraînant le transfert de la propriété, de la nue-propriété ou de l'usufruit d'actions ou de valeurs mobilières donnant accès au capital de la Société, y compris par voie d'apport, d'échange, de donation, de fusion, de scission, de liquidation de communauté ou de vente aux enchères publiques.",
  ],
  ["h3", "Article 13.2 - Modalités de la transmission"],
  [
    "p",
    "La transmission des actions s'opère à l'égard de la Société et des tiers par un virement du compte du cédant au compte du cessionnaire, sur production d'un ordre de mouvement signé par le cédant ou son mandataire. Ce mouvement est inscrit sur le registre des mouvements de titres.",
  ],
  ["p", "Toute Cession effectuée en violation des dispositions du présent article est nulle."],
  ["h3", "Article 13.3 - Droit de préemption"],
  [
    "p",
    "Tout Associé qui envisage de céder tout ou partie de ses actions (le « Cédant ») doit notifier son projet au Président et à chacun des autres Associés, par lettre recommandée avec demande d'avis de réception ou par courrier électronique avec accusé de réception, en indiquant : l'identité du cessionnaire envisagé (ou, s'il s'agit d'une personne morale, sa dénomination, son siège, son numéro d'immatriculation et l'identité de ses dirigeants et des personnes qui la contrôlent), le nombre d'actions concernées, le prix ou la valeur retenue et les conditions de la Cession (la « Notification »).",
  ],
  [
    "p",
    "Les autres Associés disposent d'un droit de préemption sur les actions dont la Cession est projetée, qu'ils peuvent exercer dans un délai de trente (30) jours à compter de la réception de la Notification, par lettre recommandée avec demande d'avis de réception adressée au Cédant et au Président.",
  ],
  [
    "p",
    "Si plusieurs Associés exercent leur droit de préemption et que le total des demandes excède le nombre d'actions offertes, les actions sont réparties entre eux au prorata de leur participation au capital, dans la limite de leurs demandes. Le droit de préemption ne peut être exercé que sur la totalité des actions offertes ; à défaut, le Cédant est libre de poursuivre la Cession, sous réserve de l'agrément prévu ci-après.",
  ],
  [
    "p",
    "La préemption s'exerce au prix et aux conditions figurant dans la Notification. En cas de désaccord sur le prix, notamment en cas de Cession à titre gratuit ou de rémunération autre qu'en numéraire, celui-ci est fixé à dire d'expert dans les conditions prévues à l'article 1843-4 du code civil. La Cession au profit des Associés préempteurs doit être régularisée dans un délai de trente (30) jours suivant l'exercice du droit de préemption ou, le cas échéant, la remise du rapport de l'expert.",
  ],
  ["h3", "Article 13.4 - Agrément"],
  [
    "p",
    "A défaut d'exercice du droit de préemption sur la totalité des actions offertes, toute Cession d'actions au profit d'un tiers non associé, à quelque titre que ce soit, est soumise à l'agrément préalable de la collectivité des Associés statuant à la majorité des deux tiers (2/3) des voix des Associés disposant du droit de vote, le Cédant ne prenant pas part au vote et ses actions n'étant pas prises en compte pour le calcul de la majorité.",
  ],
  [
    "p",
    "Le Président consulte la collectivité des Associés dans un délai de quinze (15) jours suivant l'expiration du délai de préemption. La décision, qui n'a pas à être motivée, est notifiée au Cédant dans les huit (8) jours. A défaut de notification dans un délai de trois (3) mois à compter de la Notification, l'agrément est réputé acquis.",
  ],
  [
    "p",
    "En cas de refus d'agrément, la Société est tenue, dans un délai de trois (3) mois à compter de la notification du refus, d'acquérir ou de faire acquérir les actions par un ou plusieurs Associés ou tiers agréés, à un prix fixé d'un commun accord ou, à défaut, à dire d'expert dans les conditions de l'article 1843-4 du code civil. Si la Société procède au rachat, elle est tenue de céder les actions dans un délai de six (6) mois ou de les annuler. Si, à l'expiration du délai de trois (3) mois, l'achat n'est pas réalisé, l'agrément est considéré comme donné. Le Cédant peut à tout moment renoncer à son projet de Cession.",
  ],
  ["h3", "Article 13.5 - Transmission par décès ou liquidation de"],
  ["h3", "communauté"],
  [
    "p",
    "En cas de décès d'un Associé ou de liquidation de la communauté de biens ayant existé entre un Associé et son conjoint, la transmission des actions au profit d'héritiers, d'ayants droit ou du conjoint non associé est soumise à l'agrément prévu à l'Article 13.4. A défaut d'agrément, les actions sont rachetées dans les conditions prévues audit article.",
  ],
  ["h3", "Article 13.6 - Cessions libres"],
  [
    "p",
    "Par dérogation à ce qui précède, les Cessions entre Associés sont libres et ne sont soumises ni au droit de préemption ni à l'agrément ; elles doivent toutefois être notifiées au Président dans les huit (8) jours de leur réalisation.",
  ],
  ["h2", "Article 14 - Exclusion d'un associé"],
  ["p", "Un Associé peut être exclu de la Société dans les cas suivants :"],
  ["p", "violation grave des dispositions des Statuts ou des décisions collectives des Associés ;"],
  [
    "p",
    "exercice, directement ou par personne interposée, d'une activité concurrente de celle de la",
  ],
  ["li", "Société sans l'accord préalable de la collectivité des Associés ;"],
  ["p", "comportement de nature à porter gravement atteinte aux intérêts ou à la réputation de la"],
  ["li", "Société ;"],
  ["p", "ouverture à son encontre d'une procédure de redressement ou de liquidation judiciaire ;"],
  [
    "p",
    "pour un Associé personne morale, changement de son contrôle au sens de l'article L. 233-3",
  ],
  [
    "li",
    "du code de commerce, sauf agrément du nouveau contrôle par la collectivité des Associés. L'exclusion est prononcée par décision collective des Associés statuant à la majorité des deux tiers (2/3) des voix des Associés disposant du droit de vote, l'Associé dont l'exclusion est envisagée ne prenant pas part au vote et ses actions n'étant pas prises en compte pour le calcul de la majorité.",
  ],
  [
    "p",
    "L'Associé concerné est informé, au moins quinze (15) jours avant la date de la décision, par lettre recommandée avec demande d'avis de réception, des motifs de l'exclusion envisagée ; il est invité à présenter ses observations, oralement ou par écrit, préalablement à la décision.",
  ],
  [
    "p",
    "La décision d'exclusion emporte obligation pour l'Associé exclu de céder la totalité de ses actions, dans un délai de trois (3) mois, aux Associés ou tiers désignés par la décision, ou à la Société en vue de leur annulation. Le prix est fixé d'un commun accord ou, à défaut, à dire d'expert dans les conditions de l'article 1843-4 du code civil. A compter de la décision, les droits non pécuniaires de l'Associé exclu sont suspendus.",
  ],
  ["h2", "Article 15 - Dirigeants"],
  ["h3", "Article 15.1 - Le Président"],
  [
    "p",
    "La Société est dirigée et administrée par un Président personne morale ou personne physique, associé ou non de la Société.",
  ],
  [
    "p",
    "Lorsqu'une personne morale est nommée Président, ses dirigeants sont soumis aux mêmes conditions et obligations et encourent les mêmes responsabilités civile et pénale que s'ils étaient Président en leur propre nom, sans préjudice de la responsabilité solidaire de la personne morale qu'ils dirigent.",
  ],
  [
    "p",
    "Les règles fixant la responsabilité des membres du conseil d'administration des sociétés anonymes sont applicables au Président.",
  ],
  [
    "p",
    "En cours de vie sociale, le Président est désigné par décision collective ordinaire des Associés, le premier Président étant nommé à l'Article 29 des présents Statuts.",
  ],
  [
    "p",
    "La collectivité des Associés détermine la durée du mandat du Président et fixe, le cas échéant, sa rémunération. Le mandat du Président est renouvelable indéfiniment.",
  ],
  [
    "p",
    "Les fonctions du Président prennent fin (i) par l'arrivée du terme de son mandat, (ii) par l'incapacité, la faillite personnelle ou l'interdiction de gérer, (iii) par le décès ou, (iv) s'il s'agit d'une personne morale, en cas d'ouverture à son encontre d'une procédure de redressement ou de liquidation judiciaire, d'interdiction de gérer de son président et en cas de transformation ou de dissolution amiable.",
  ],
  [
    "p",
    "Tout Président peut démissionner de son mandat sous réserve de respecter un préavis de trois (3) mois, lequel pourra être réduit lors de la décision collective des Associés qui aura à statuer sur son remplacement.",
  ],
  [
    "p",
    "Le Président est révocable à tout moment par décision collective ordinaire des Associés. A défaut de règles particulières fixées par décision des Associés en accord avec le Président, la révocation n'a pas à être motivée et ne peut donner lieu à quelque indemnité que ce soit.",
  ],
  [
    "p",
    "Le Président représente la Société à l'égard des tiers au sens de l'article L. 227-6 du code de commerce. Il est investi des pouvoirs les plus étendus pour agir en toutes circonstances au nom de la Société dans la limite de l'objet social, sous réserve des pouvoirs que la loi et les présents Statuts attribuent expressément à la collectivité des Associés.",
  ],
  [
    "p",
    "La Société est engagée même par les actes du Président qui ne relèvent pas de l'objet social, à moins qu'elle ne prouve que le tiers savait que l'acte dépassait cet objet ou qu'il ne pouvait l'ignorer compte tenu des circonstances, la seule publication des Statuts ne suffisant pas à constituer cette preuve.",
  ],
  [
    "p",
    "A titre de mesure d'ordre interne, inopposable aux tiers, la collectivité des Associés peut à tout moment soumettre certaines décisions du Président à son autorisation préalable.",
  ],
  [
    "p",
    "Dans ces limites, le Président peut déléguer certains de ses pouvoirs pour l'exercice de fonctions spécifiques ou l'accomplissement de certains actes à toute personne de son choix, avec ou sans faculté de subdélégation.",
  ],
  ["h3", "Article 15.2 - Directeurs Généraux et Directeurs Généraux"],
  ["h3", "Délégués"],
  [
    "p",
    "Sur proposition du Président, la collectivité des Associés peut nommer un ou plusieurs Directeurs Généraux ou Directeurs Généraux Délégués, personnes physiques ou morales, associés ou non de la Société.",
  ],
  [
    "p",
    "Lorsqu'une personne morale est nommée Directeur Général ou Directeur Général Délégué, ses dirigeants sont soumis aux mêmes conditions et obligations et encourent les mêmes responsabilités civile et pénale que s'ils étaient Directeur Général ou Directeur Général Délégué en leur propre nom, sans préjudice de la responsabilité solidaire de la personne morale qu'ils dirigent.",
  ],
  [
    "p",
    "La durée du mandat et la rémunération d'un Directeur Général ou d'un Directeur Général Délégué sont fixées par décision collective ordinaire des Associés. Le mandat est renouvelable indéfiniment. Ses fonctions prennent fin dans les mêmes conditions que celles du Président ; il peut démissionner moyennant un préavis de trois (3) mois et est révocable à tout moment par décision collective ordinaire des Associés, sans motif ni indemnité sauf règles particulières.",
  ],
  [
    "p",
    "Les Directeurs Généraux et Directeurs Généraux Délégués disposent des mêmes pouvoirs que le Président et peuvent engager seuls la Société à l'égard des tiers, dans les mêmes limites. Toute limitation de leurs pouvoirs est inopposable aux tiers. Ils peuvent déléguer certains de leurs pouvoirs dans les mêmes conditions que le Président.",
  ],
  ["h2", "Article 16 - Domaine des décisions collectives"],
  [
    "p",
    "Relèvent de la compétence de la collectivité des Associés statuant par décision ordinaire :",
  ],
  [
    "p",
    "l'approbation des comptes annuels (sociaux et, le cas échéant, consolidés) et l'affectation",
  ],
  ["li", "du résultat dans les six (6) mois de la clôture de l'exercice social ;"],
  [
    "p",
    "la nomination, le renouvellement et la révocation du Président, des Directeurs Généraux et",
  ],
  ["li", "des Directeurs Généraux Délégués, ainsi que la fixation de leur rémunération ;"],
  ["p", "la nomination des commissaires aux comptes ;"],
  ["p", "l'approbation des conventions visées à l'Article 18 ;"],
  ["p", "la ratification du transfert du siège social décidé par le Président ;"],
  ["p", "toute décision qui ne relève pas d'une décision extraordinaire ou unanime."],
  [
    "p",
    "Relèvent de la compétence de la collectivité des Associés statuant par décision extraordinaire :",
  ],
  ["p", "l'extension ou la modification de l'objet social ;"],
  [
    "p",
    "l'augmentation, la réduction ou l'amortissement du capital, ainsi que l'émission de valeurs",
  ],
  ["li", "mobilières ou de titres donnant accès au capital ;"],
  [
    "p",
    "la fusion, la scission, la transmission universelle du patrimoine ou les apports partiels",
  ],
  ["li", "d'actifs réalisés par ou au profit de la Société ;"],
  ["p", "la prorogation de la durée de la Société, sa dissolution anticipée et sa liquidation ;"],
  ["p", "la décision de poursuivre ou non l'activité lorsque les capitaux propres deviennent"],
  ["li", "inférieurs à la moitié du capital social ;"],
  [
    "p",
    "l'agrément des cessionnaires d'actions et l'exclusion d'un Associé, dans les conditions des",
  ],
  ["li", "Articles 13 et 14 ;"],
  [
    "p",
    "plus généralement, toute modification directe ou indirecte des Statuts, sauf lorsque cette",
  ],
  ["li", "compétence a été expressément dévolue au Président."],
  ["p", "Sont soumises à l'unanimité des Associés :"],
  ["p", "la transformation de la Société en société d'une autre forme ;"],
  [
    "p",
    "l'adoption ou la modification de toute clause prévoyant (i) l'inaliénabilité temporaire des",
  ],
  [
    "li",
    "actions, (ii) la nécessité d'un agrément en cas de cession d'actions, (iii) la possibilité d'exclure un associé ou (iv) des règles particulières en cas de changement du contrôle d'une société associée ;",
  ],
  ["p", "toute décision ayant pour effet d'augmenter les engagements des Associés."],
  [
    "p",
    "Toutes les autres décisions relèvent de la compétence du Président, ou des Directeurs Généraux et des Directeurs Généraux Délégués.",
  ],
  ["h2", "Article 17 - Modalités des décisions collectives"],
  ["h3", "Article 17.1 - Initiative et formes"],
  [
    "p",
    "Les décisions collectives sont prises à l'initiative du Président, d'un Directeur Général, d'un Directeur Général Délégué, du commissaire aux comptes le cas échéant, ou d'un ou plusieurs Associés détenant seul ou ensemble plus de cinq pour cent (5 %) du capital social et des droits de vote (le « Demandeur »).",
  ],
  [
    "p",
    "Les décisions collectives, de quelque nature qu'elles soient, sont prises, au choix du Demandeur, soit en assemblée générale, soit par consultation écrite, soit dans un acte sous seing privé signé par tous les Associés. Les Associés sont appelés à statuer au moins une fois par an, dans les six (6) mois de la clôture de l'exercice, sur les comptes de l'exercice écoulé.",
  ],
  ["h3", "Article 17.2 - Assemblées générales"],
  [
    "p",
    "L'assemblée générale est convoquée par le Demandeur, huit (8) jours au moins avant la date de la réunion, par tous moyens écrits (y compris par courrier électronique) mentionnant le jour, l'heure, le lieu et l'ordre du jour de la réunion. Toutefois, lorsque tous les Associés sont présents ou représentés, l'assemblée se réunit valablement sur convocation verbale et sans délai.",
  ],
  [
    "p",
    "L'assemblée peut se tenir en tout lieu indiqué dans la convocation, en France ou à l'étranger. La réunion peut être organisée par visioconférence ou tout autre moyen de télécommunication permettant l'identification des participants. Elle est présidée par le Président ou, à défaut, par l'Associé présent détenant le plus grand nombre d'actions.",
  ],
  [
    "p",
    "Chaque Associé peut se faire représenter par un autre Associé ou par toute personne de son choix, le mandat pouvant être donné par tout moyen écrit. Il est tenu une feuille de présence.",
  ],
  ["h3", "Article 17.3 - Consultation écrite"],
  [
    "p",
    "En cas de consultation écrite (y compris par voie électronique), le texte des résolutions proposées, un bulletin de vote et les documents nécessaires à l'information des Associés sont adressés par le Demandeur à chaque Associé par tous moyens écrits. Les Associés disposent d'un délai de quinze (15) jours à compter de la réception pour retourner leur vote. Tout Associé n'ayant pas répondu dans ce délai est considéré comme s'étant abstenu. Si les votes de tous les Associés sont reçus avant l'expiration du délai, la décision est réputée prise à la date de réception du dernier vote.",
  ],
  ["h3", "Article 17.4 - Acte sous seing privé"],
  [
    "p",
    "La décision des Associés peut aussi s'exprimer sous forme d'un acte sous seing privé, y compris sous forme électronique, signé par tous les Associés ou leurs mandataires.",
  ],
  ["h3", "Article 17.5 - Quorum et majorité"],
  [
    "p",
    "Les décisions ordinaires ne sont valablement prises en assemblée que si les Associés présents ou représentés possèdent, sur première convocation, au moins la moitié des actions ayant le droit de vote ; aucun quorum n'est requis sur seconde convocation. Elles sont adoptées à la majorité simple des voix dont disposent les Associés présents, représentés ou ayant voté par écrit.",
  ],
  [
    "p",
    "Les décisions extraordinaires ne sont valablement prises en assemblée que si les Associés présents ou représentés possèdent, sur première convocation, au moins la moitié et, sur seconde convocation, au moins le quart des actions ayant le droit de vote. Elles sont adoptées à la majorité des deux tiers (2/3) des voix dont disposent les Associés présents, représentés ou ayant voté par écrit.",
  ],
  [
    "p",
    "Les décisions devant être prises à l'unanimité en vertu de la loi ou des Statuts requièrent le consentement de tous les Associés.",
  ],
  ["h3", "Article 17.6 - Procès-verbaux"],
  [
    "p",
    "Toute décision collective fait l'objet d'un procès-verbal indiquant le mode de consultation, la date (et, le cas échéant, le lieu et l'heure de l'assemblée), l'identité des Associés présents, représentés, absents ou ayant répondu, la liste des documents transmis, un exposé des débats le cas échéant, ainsi que le texte des résolutions et le résultat des votes. Les procès-verbaux sont signés par le président de séance ou le Demandeur et, pour les actes sous seing privé, par tous les Associés. Ils sont établis sur un registre spécial ou sur des feuillets mobiles numérotés, tenus au siège social.",
  ],
  ["h3", "Article 17.7 - Droit d'information des Associés"],
  [
    "p",
    "Quel que soit le mode de consultation, toute décision des Associés doit faire l'objet d'une information préalable comprenant l'ordre du jour, le texte des résolutions et tous documents et informations leur permettant de se prononcer en connaissance de cause. Les rapports établis par le Président doivent être communiqués aux Associés huit (8) jours au moins avant la date de la décision.",
  ],
  [
    "p",
    "En outre, tout Associé a le droit, à toute époque, de prendre connaissance ou copie, au siège social, des Statuts, des procès-verbaux des décisions collectives et des comptes annuels des trois derniers exercices.",
  ],
  ["h2", "Article 18 - Conventions réglementées"],
  [
    "p",
    "Le Président ou, s'il en existe un, le commissaire aux comptes présente aux Associés un rapport sur les conventions intervenues directement ou par personne interposée entre la Société et son Président, l'un de ses dirigeants, l'un de ses Associés disposant d'une fraction des droits de vote supérieure à dix pour cent (10 %) ou, s'il s'agit d'une société associée, la société la contrôlant au sens de l'article L. 233-3 du code de commerce, conformément à l'article L. 227-10 du code de commerce.",
  ],
  [
    "p",
    "Les Associés statuent sur ce rapport lors de la décision collective statuant sur les comptes de l'exercice écoulé, l'Associé intéressé ne prenant pas part au vote.",
  ],
  [
    "p",
    "Les conventions non approuvées produisent néanmoins leurs effets, à charge pour la personne intéressée et éventuellement pour le Président et les autres dirigeants d'en supporter les conséquences dommageables pour la Société. Ces dispositions ne s'appliquent pas aux conventions portant sur des opérations courantes conclues à des conditions normales.",
  ],
  ["h2", "Article 19 - Comptes annuels"],
  ["p", "Il est tenu une comptabilité régulière des opérations sociales conformément à la loi."],
  [
    "p",
    "A la clôture de chaque exercice, le Président établit l'inventaire, les comptes annuels sociaux (et le cas échéant consolidés) et le rapport de gestion, le cas échéant, conformément aux lois et usages du commerce.",
  ],
  [
    "p",
    "Il les soumet pour approbation à la collectivité des Associés dans le délai de six (6) mois à compter de la date de clôture de l'exercice.",
  ],
  ["h2", "Article 20 - Affectation et répartition du"],
  ["h2", "résultat"],
  [
    "p",
    "Le compte de résultat qui récapitule les produits et charges de l'exercice fait apparaître par différence, après déduction des amortissements et des provisions, le bénéfice ou la perte de l'exercice.",
  ],
  [
    "p",
    "Sur le bénéfice de l'exercice diminué, le cas échéant, des pertes antérieures, il est prélevé cinq pour cent (5 %) au moins pour constituer le fonds de réserve légale. Ce prélèvement cesse d'être obligatoire lorsque le fonds de réserve atteint le dixième du capital social ; il reprend son cours lorsque, pour une cause quelconque, la réserve légale est descendue au-dessous de ce dixième.",
  ],
  [
    "p",
    "Le bénéfice distribuable est constitué par le bénéfice de l'exercice, diminué des pertes antérieures et des sommes portées en réserve en application de la loi, et augmenté du report bénéficiaire. La collectivité des Associés peut décider de l'inscrire à un ou plusieurs postes de réserves dont elle règle l'affectation ou l'emploi, de le reporter à nouveau ou de le distribuer. Les dividendes sont répartis entre les Associés proportionnellement au nombre d'actions détenues par chacun d'eux.",
  ],
  [
    "p",
    "Hors le cas de réduction du capital, aucune distribution ne peut être faite aux Associés lorsque les capitaux propres sont ou deviendraient à la suite de celle-ci inférieurs au montant du capital augmenté des réserves que la loi ou les Statuts ne permettent pas de distribuer.",
  ],
  [
    "p",
    "Les modalités de mise en paiement des dividendes sont fixées par la collectivité des Associés ou, à défaut, par le Président. La mise en paiement doit avoir lieu dans un délai maximal de neuf (9) mois après la clôture de l'exercice, sauf prorogation de ce délai par décision de justice. La collectivité des Associés peut accorder une option entre le paiement du dividende en numéraire ou en actions dans les conditions légales.",
  ],
  [
    "p",
    "Les pertes, s'il en existe, sont, après l'approbation des comptes, imputées sur les comptes de réserves de la Société ou reportées à nouveau pour être imputées sur les bénéfices des exercices ultérieurs jusqu'à extinction.",
  ],
  ["h2", "Article 21 - Capitaux propres inférieurs à la"],
  ["h2", "moitié du capital social"],
  [
    "p",
    "Si, du fait des pertes constatées dans les documents comptables, les capitaux propres de la Société deviennent inférieurs à la moitié du capital social, le Président est tenu, dans les quatre (4) mois qui suivent l'approbation des comptes ayant fait apparaître ces pertes, de provoquer une décision collective des Associés à l'effet de décider s'il y a lieu à dissolution anticipée de la Société.",
  ],
  [
    "p",
    "Si la dissolution n'est pas prononcée, la Société est tenue, dans le délai fixé par la loi, de reconstituer ses capitaux propres ou de réduire son capital dans les conditions prévues par les dispositions légales en vigueur.",
  ],
  ["h2", "Article 22 - Commissaires aux comptes"],
  [
    "p",
    "Pour le cas où la Société réunit les conditions visées à l'article L. 227-9-1 du code de commerce, le contrôle de la Société est effectué par un ou plusieurs commissaires aux comptes titulaires, nommés pour une durée de six (6) exercices et exerçant leur mission conformément à la loi.",
  ],
  [
    "p",
    "Lorsque ces conditions ne sont pas remplies, un commissaire aux comptes peut néanmoins être nommé par décision collective ordinaire ou à la demande d'un ou plusieurs Associés représentant au moins le tiers du capital social ; il est alors nommé pour une durée de trois (3) exercices.",
  ],
  [
    "p",
    "Le commissaire aux comptes est avisé des consultations des Associés en même temps et dans les mêmes formes que ceux-ci et est convoqué à toutes les assemblées.",
  ],
  ["h2", "Article 23 - Comité social et économique"],
  [
    "p",
    "Lorsqu'il a été constitué un comité social et économique, ses délégués, désignés conformément aux dispositions du code du travail, exercent leurs droits auprès du Président. Le comité est informé des décisions collectives des Associés en même temps et selon les mêmes formes que les Associés.",
  ],
  ["h2", "Article 24 - Transformation"],
  [
    "p",
    "La Société peut se transformer en société de toute autre forme par décision unanime des Associés. La transformation n'entraîne pas la création d'une personne morale nouvelle.",
  ],
  ["h2", "Article 25 - Dissolution / Liquidation"],
  [
    "p",
    "La Société est dissoute à l'arrivée du terme statutaire de sa durée, sauf prorogation régulière, ou s'il survient une cause de dissolution prévue par la loi, ou par décision collective extraordinaire des Associés.",
  ],
  [
    "p",
    "Si la Société ne comprend qu'un seul associé personne morale, la dissolution pour quelque cause que ce soit entraîne la transmission universelle du patrimoine à l'associé unique, sans qu'il y ait lieu à liquidation.",
  ],
  [
    "p",
    "Si, au jour de la dissolution, la Société comprend au moins deux associés, la dissolution entraîne sa liquidation. La collectivité des Associés nomme un ou plusieurs liquidateurs, dont elle fixe les pouvoirs et la rémunération. Le liquidateur représente la Société et dispose des pouvoirs les plus étendus pour réaliser l'actif et apurer le passif.",
  ],
  [
    "p",
    "Après remboursement du nominal des actions, le boni de liquidation est réparti entre les Associés proportionnellement au nombre de leurs actions.",
  ],
  [
    "p",
    "La dissolution met fin aux fonctions des dirigeants ; le commissaire aux comptes conserve son mandat sauf décision contraire des Associés.",
  ],
  ["h2", "Article 26 - Contestations"],
  [
    "p",
    "Toutes les contestations qui, pendant la durée de la Société ou lors de sa liquidation, s'élèveraient soit entre la Société et les Associés, soit entre les Associés eux-mêmes à propos des affaires sociales, seront soumises à la juridiction des tribunaux compétents du ressort du siège social.",
  ],
  ["h2", "Article 27 - Jouissance de la personnalité"],
  ["h2", "morale de la Société"],
  [
    "p",
    "Conformément à la loi, la Société ne jouira de la personnalité morale qu'à dater de son immatriculation au registre du commerce et des sociétés. Le Président est tenu, dès à présent, de remplir toutes les formalités nécessaires pour que cette immatriculation soit accomplie dans les plus courts délais.",
  ],
  [
    "p",
    "L'état des actes accomplis au nom et pour le compte de la Société en formation, avec l'indication pour chacun d'eux de l'engagement qui en résulte pour la Société, est annexé aux Statuts (Annexe 1) dont la signature emportera reprise desdits engagements par la Société lorsque celle-ci aura été immatriculée. Cet état a en outre été tenu à la disposition des Associés dans les délais légaux à l'adresse prévue du siège social.",
  ],
  [
    "p",
    "En outre, les Associés donnent mandat au Président de prendre, pour le compte de la Société en formation, les engagements nécessaires à son démarrage jusqu'à son immatriculation ; ces engagements seront réputés repris par la Société dès son immatriculation.",
  ],
  ["h2", "Article 28 - Publicité"],
  [
    "p",
    "Tous pouvoirs sont donnés au porteur d'un original, d'un extrait ou d'une copie des présentes pour effectuer les formalités de publicité relatives à la constitution de la Société et notamment :",
  ],
  [
    "p",
    "pour signer et faire publier l'avis de constitution dans un journal d'annonces légales dans le",
  ],
  ["li", "département du siège social ;"],
  [
    "p",
    "pour faire procéder à toutes formalités en vue de l'immatriculation de la Société au registre",
  ],
  ["li", "du commerce et des sociétés ;"],
  ["p", "et plus généralement pour accomplir les formalités prescrites par la loi."],
  ["h2", "Article 29 - Désignation du Premier Président"],
  [
    "p",
    "Le premier Président de la Société est {{pres}}, de nationalité {{nat}}, né(e) le {{naiss}} à {{lieu}} Le premier Président est nommé pour une durée indéterminée. Les Associés décident que son mandat prendra effet à la date d'immatriculation de la Société.",
  ],
  [
    "p",
    "La rémunération éventuelle de {{pres}} au titre de ses fonctions de Président sera fixée ultérieurement par décision collective ordinaire des Associés, étant entendu qu'il aura droit au remboursement de ses frais raisonnables de représentation et de déplacement sur présentation de justificatifs appropriés.",
  ],
  [
    "p",
    "{{pres}} déclare accepter les fonctions de Président et satisfaire à toutes les conditions requises par la loi, les règlements et les présents Statuts pour l'exercice de ce mandat.",
  ],
];

export const STATUTS_SAS_ANNEXE: readonly SasBlock[] = [
  ["p", "Dépôt du capital social auprès d'une étude notariale."],
  [
    "p",
    "Ouverture d'un compte de transit aux noms des Associés auprès de {{banque}}, établissement de paiement agréé auprès de l'ACPR.",
  ],
  [
    "p",
    "Ouverture d'un compte de paiement au nom de la Société auprès de {{banque}}, établissement de paiement agréé auprès de l'ACPR.",
  ],
  ["p", "Contrat de domiciliation pour un montant mensuel de {{domiciliation}} euros."],
  ["p", "Autres actes accomplis pour le compte de la société en formation :"],
];
