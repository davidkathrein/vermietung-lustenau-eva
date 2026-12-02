# Wohnen in Lustenau

Zweisprachige Website (Deutsch und Englisch) mit Payload CMS, Next.js und einem gemeinsamen Kalender für drei Wohnungen. Wohnung 1 ist alternativ als Seminarraum nutzbar. Die Seite verwendet das bestehende Theme und Shadcn-Komponenten. Der Seed nutzt für die unveröffentlichte Vorschau vier generierte Konzeptfotos; sie zeigen nicht die echten Wohnungen.

## Lokal starten

```bash
pnpm install
cp .env.example .env
# PAYLOAD_SECRET in .env setzen
pnpm payload migrate
pnpm seed:content
pnpm dev
```

`/` leitet permanent auf `/de` weiter. Die zweite Sprache liegt unter `/en`. Das CMS ist unter `/admin` erreichbar. Der Seed legt drei Wohnungen, `homepage`, Wohnungs- und Kontaktseite mit DE/EN-Inhalten sowie Medien für die Vorschau an und veröffentlicht sie erst nach Befüllung beider Sprachen. Vorhandene redaktionell bearbeitete Datensätze bleiben unangetastet. Die SQLite- und PostgreSQL-Migrationen liegen getrennt unter `src/migrations/` und `src/postgres-migrations/`. Automatisches Schema-Pushing ist deaktiviert. Der nächste Vercel-Build führt Migration, idempotenten Content-Seed und Build in dieser Reihenfolge aus; Produktionsdaten werden nicht allein durch lokale Änderungen befüllt.

## Redaktion

- Seiten bestehen aus Hero-, Fließtext-, Text/Bild-, CTA-, FAQ-, Wohnungsübersicht-, Instagram- und Anfrage-Blöcken. Die Bilder unter `public/admin/block-previews/` erscheinen nur im Admin als Blockvorschau. Wohnungsübersicht und Instagram laden ihre Inhalte automatisch aus den jeweiligen Collections.
- Seiten und Wohnungen haben Entwürfe, Autosave und sprachspezifische Slugs. Das Seitenformular bietet eine eingebettete Live-Vorschau. Eine Veröffentlichung erfordert beide vollständig ausgefüllten Sprachen einschließlich aller Pflicht-Metadaten. Alte öffentliche Slugs erhalten automatische permanente Weiterleitungen.
- Der Sprachwechsel im Bearbeitungsformular ist unabhängig von der Sprache der Admin-Oberfläche. Die KI-Übersetzung wird erst bei vollständiger Quellsprache angeboten. Sie liefert Vorschläge für Texte, Rich-Text-Formatierung und Slugs; pro Feld kann der bisherige Wert oder der KI-Vorschlag gewählt werden. „Rest übernehmen“ setzt die noch nicht geprüften Felder auf den jeweiligen KI-Vorschlag. Speichern und Veröffentlichen bleiben getrennte, manuelle Schritte. `OPENROUTER_API_KEY` ist nur serverseitig nötig. Standardmäßig wird `google/gemini-3.1-flash-lite` verwendet; OpenRouter weicht bei einem Modellfehler automatisch auf `google/gemini-2.5-flash` aus. `OPENROUTER_MODEL` kann das primäre Übersetzungsmodell überschreiben.
- Medien haben sprachspezifischen Alternativtext und eine optionale sprachspezifische Caption. Für neue Uploads erzeugt Payload eine maximal 768 × 768 Pixel große WebP-Version, aus der im Medienformular ein KI-Vorschlag für die aktuelle Inhaltssprache erstellt werden kann. `OPENROUTER_ALT_TEXT_MODEL` kann das primäre Modell dafür überschreiben. Als dekorativ markierte Medien behalten ihren gepflegten Alternativtext im CMS, werden öffentlich aber mit `alt=""` ausgegeben. Eine gepflegte Caption erscheint immer als Overlay im Bild. Galerien haben keine zweite Caption-Quelle.
- Instagram-Beiträge haben ein eigenes Datenmodell für externe ID, Quellprofil, Permalink, Text, Bild und Veröffentlichungsdatum. Automatisch importierte Instagram-Medien werden als dekorativ und ohne Alternativtext gespeichert. Der öffentliche Feed verwendet deshalb standardmäßig `alt=""`; wird beim verknüpften Medium später ein Alternativtext gepflegt, gibt der Feed diesen aus. Die Listenansicht bietet einen manuellen Bright-Data-Abgleich. Der Instagram-Block kann auf beliebigen Seiten platziert werden und zeigt sichtbare Beiträge des konfigurierten Profils; bestehende redaktionelle Texte, Übersetzungen und Sichtbarkeit werden beim erneuten Abruf nicht überschrieben.
- Interne Links speichern direkte Beziehungen zu Seiten oder Wohnungen; zusätzlich sind Web-, Mail-, Telefon- und Ankerlinks möglich. Die Hauptnavigation wird in Website-Einstellungen gepflegt, der Footer listet alle veröffentlichten Wohnungen automatisch.

## Anfragen und Kalender

Anfragen sind unverbindlich und reservieren nichts. Ein bestätigter Aufenthalt oder Seminartag erzeugt eine aktive Sperre im gemeinsamen Wohnungskalender. Eine Stornierung deaktiviert die Sperre, löscht sie aber nicht. Bekannte Konflikte blockieren eine Zusage; bei fehlender oder ausgefallener Plattform-Verbindung ist dafür eine ausdrücklich gesetzte Admin-Ausnahme nötig. Ein Seminar kollidiert auch mit einem Aufenthalt, der am Seminartag an- oder abreist.

Der öffentliche Verfügbarkeitsstatus kombiniert manuelle Sperren mit Airbnb- und Booking.com-iCal-Feeds. Er behauptet bei fehlenden/fehlerhaften Feeds keine freie Verfügbarkeit. `GET /api/public-availability?locale=de&from=2026-10-01&through=2026-10-31` liefert belegte Tage und je Wohnung `ready`, `not-connected` oder `error`. Die Feed-URLs bleiben privat. `POST /api/public-inquiries` ist erst mit `ENABLE_PUBLIC_INQUIRIES=true` freigeschaltet.

Aktive Sperren werden über einen signierten iCal-Link exportiert, damit Airbnb und Booking.com sie importieren können. Den Link zeigt das jeweilige Wohnungsformular nach Konfiguration von `ICAL_EXPORT_SECRET` an. Er enthält keine Gästedaten und kann durch Wechsel des Secrets ungültig gemacht werden. iCal-Synchronisierung ist verzögert und ersetzt keine manuelle Kontrolle vor einer Zusage.

Vercel Cron prüft verbundene Feeds einmal täglich über `/api/internal/calendar-check`, geplant um 05:07 UTC. Auf Hobby erfolgt der Aufruf innerhalb der betreffenden Stunde. Beide geplanten Endpunkte verwenden dasselbe `CRON_SECRET` (mindestens 32 Zeichen) in der Production-Umgebung; Vercel sendet es automatisch als Bearer-Header. Bei einem Fehler folgt nach einer Sekunde ein erneuter Versuch. Schlägt auch dieser fehl, geht bereits am ersten Tag einmalig eine Warnung an `SUPPORT_EMAIL` und die Kontakt-E-Mail aus Website-Einstellungen; bei Erholung eine Entwarnung. `RESEND_API_KEY` und `EMAIL_FROM` aktivieren den Versand. Solange Resend nicht eingerichtet ist, werden keine E-Mails gesendet. Die tägliche Prüfung überwacht die Erreichbarkeit; die öffentliche Belegungsabfrage lädt Kalender unabhängig davon. Ausfälle können bis zur nächsten täglichen Prüfung unbemerkt bleiben.

## Instagram-Abgleich

Auf dem Server `BRIGHTDATA_API_KEY`, `INSTAGRAM_PROFILE_URL` (eine öffentliche Profil-URL) und das gemeinsame `CRON_SECRET` setzen. Vercel Cron ruft `/api/internal/instagram-sync` einmal täglich auf, geplant um 06:17 UTC, auf Hobby innerhalb dieser Stunde. Der Button in der Instagram-Beitragsliste startet weiterhin sofort einen Abruf oder prüft den laufenden Snapshot. Ein Schutzabstand von sechs Stunden verhindert zusätzliche automatische Abrufe nach einem manuellen Start.

Bright Data liefert Ergebnisse asynchron per authentifiziertem POST an denselben Endpunkt. Die Webhook-URL wird auf Vercel Production aus `VERCEL_PROJECT_PRODUCTION_URL` abgeleitet; optional kann `INSTAGRAM_WEBHOOK_URL` als vollständige HTTPS-URL gesetzt werden. Der Endpunkt muss von Bright Data erreichbar sein. Anhand von `dca-collection-id` wird ausschließlich der laufende Snapshot verarbeitet; alte oder wiederholte Zustellungen starten keinen neuen Abruf. Bei Importfehlern liefert der Endpunkt einen Fehlerstatus für erneute Zustellung. Der tägliche Job kann einen liegengebliebenen Snapshot weiterhin nachladen. Neue Beiträge erscheinen nach dem täglichen Abruf und der Verarbeitung, bei fehlgeschlagener Zustellung gegebenenfalls später.

Aus einem fertigen Snapshot werden höchstens zwölf aktuelle Beiträge importiert; neue Beiträge werden anhand der Instagram-ID eingefügt und Vorschaubilder nach Möglichkeit dauerhaft in Medien gespeichert. Ausgefallene Bilddownloads blockieren den Textimport nicht. Sichtbare Beiträge erscheinen überall dort, wo die Redaktion einen Instagram-Block platziert. Reels laden ihre Instagram-Einbettung erst nach einem Klick. Beim Wechsel von `INSTAGRAM_PROFILE_URL` bleiben ältere Datensätze im Admin erhalten, erscheinen aber nicht mehr im öffentlichen Feed.

Die Zeitpläne stehen in `vercel.json` und werden mit dem nächsten Production-Deployment aktiv. Die bisherigen GitHub-Workflows entfallen; deren Secrets `CALENDAR_CHECK_URL` und `INSTAGRAM_SYNC_URL` werden nicht mehr benötigt. Nach der Umstellung beide Jobs manuell in Vercel auslösen und beim Instagram-Abruf auch die erfolgreiche Webhook-Zustellung prüfen.

## Vor öffentlicher Freigabe

Die generierten Konzeptfotos unter `public/seed-media/` müssen vor der Freigabe durch echte Wohnungsfotos ersetzt werden. Auch Grundrisse, Kontakt-E-Mail und -Telefon, Plattform-iCal-Links sowie die Resend-Domain müssen ergänzt und mit echten Inseraten geprüft werden. Anfragen bleiben bis zur bewussten Freischaltung deaktiviert. Die Beschreibungstexte sind ebenfalls redaktionell zu prüfen.

## Prüfungen

```bash
pnpm tsc --noEmit
pnpm test:int
pnpm build
pnpm lint
```
