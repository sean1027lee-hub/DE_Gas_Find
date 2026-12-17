import { legalValue } from "@/lib/legal-config.mjs";
import { Operator } from "../Operator";

export const metadata = { title: "Datenschutzerklärung · Tankpreis" };

export default function Datenschutz() {
  const hobby = legalValue(process.env.LEGAL_PROFILE) === "private-hobby";
  const shared = !!process.env.UPSTASH_REDIS_REST_URL;
  const route = process.env.NEXT_PUBLIC_OSRM_URL;
  return <>
    <h1>Datenschutzerklärung</h1>
    <p>Tankpreis zeigt Kraftstoffpreise in Deutschland an. Sie können ohne Konto und ohne GPS nach einem Ort oder einer Postleitzahl suchen. Die App verwendet keine Werbe- oder Analyse-Cookies.</p>
    {(!hobby || process.env.PRICE_ALERTS === "enabled") && <aside>Entwurf – Hosting und aktivierte Dienste müssen vor der Veröffentlichung geprüft werden.</aside>}
    <h2>1. Verantwortlicher</h2>
    <Operator />
    <p>Bei Fragen oder zur Ausübung Ihrer Rechte können Sie sich direkt an mich wenden. Für den E-Mail-Kontakt verwende ich Gmail von Google. Wenn Sie mir schreiben, verarbeite ich Ihre Adresse und Nachricht zur Beantwortung und lösche sie nach Abschluss der Anfrage, soweit keine gesetzlichen Pflichten oder erforderlichen Nachweise entgegenstehen. Grundlage ist Art. 6 Abs. 1 lit. f DSGVO, bei gesetzlichen Pflichten lit. c.</p>

    <h2>2. Aufruf und Betrieb</h2>
    <p>Die Website wird über Vercel bereitgestellt. Beim Aufruf erhält Vercel insbesondere IP-Adresse, Zeitpunkt, angeforderte URL einschließlich Suchparametern, Browserangaben und technische Fehlerdaten. Diese Angaben dienen der Auslieferung, Fehlerbehebung und Begrenzung übermäßiger Anfragen. Das berechtigte Interesse ist ein sicherer, verlässlicher Betrieb gemäß Art. 6 Abs. 1 lit. f DSGVO.</p>
    <p>Die App begrenzt Anfragen in Zeitfenstern von einer Minute. Die IP-Zähler liegen im Arbeitsspeicher der Serverinstanz und werden bei Erneuerung, Verdrängung oder Beendigung der Instanz entfernt.</p>
    {hobby && <p>Ich verwende Vercel Hobby ohne externe Protokollweiterleitung. Im Dashboard kann ich die <a href="https://vercel.com/docs/logs/runtime">Laufzeitprotokolle der letzten Stunde</a> einsehen. Dieses Zeitfenster bezieht sich nicht auf alle Daten, die Vercel für eigene Betriebs- und Sicherheitszwecke verarbeitet. Vercel kann aus der IP-Adresse auch Stadt und Land ableiten.</p>}

    <h2>3. Standort, Suche und Kraftstoffpreise</h2>
    <p>Wenn Sie die Standortfunktion wählen und den Zugriff erlauben, nutzt die App Ihre Position für die Umgebungssuche und zur Berechnung der Entfernungen. Bei erteilter Berechtigung kann sie die Position beim erneuten Öffnen aktualisieren. Rechtsgrundlage ist Ihre Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO. Sie können die Berechtigung in den Browser- oder Geräteeinstellungen jederzeit entziehen und stattdessen einen Ort auswählen.</p>
    <p>Für die Preissuche sendet die App Koordinaten auf zwei Nachkommastellen gerundet an den App-Server. Dieser fragt bei Tankerkönig die Umgebungspreise ab. Bei Favoriten und Stationsdetails werden Stationskennungen übermittelt. Für die Ortssuche und die Benennung des Standorts übergibt der Server Suchtext oder gerundete Koordinaten an Nominatim der OpenStreetMap Foundation. Geben Sie im Suchfeld bitte nur Ortsnamen oder Postleitzahlen ein.</p>
    <p>Für die Bearbeitung Ihrer Suchanfragen und eine sparsame Nutzung der Schnittstellen gilt Art. 6 Abs. 1 lit. f DSGVO. Ergebnisse werden zwischengespeichert. Die regulären Fristen betragen fünf Minuten für Preise, eine Stunde für Stationsdetails und einen Tag für Ortsabfragen. Das Auslieferungsnetz kann Antworten während der Aktualisierung für eine weitere solche Frist bereitstellen.</p>
    {shared && <p>Upstash verarbeitet als gemeinsamer Zwischenspeicher gerundete Suchgebiete, Preisantworten und technische Zähler. Preisantworten werden fünf Minuten lang gespeichert.</p>}

    <h2>4. Speicherung auf Ihrem Gerät</h2>
    <p>Die App nutzt den lokalen Browserspeicher für Ihre Einstellungen, Favoriten, gespeicherten Orte und das letzte Suchergebnis. Dazu können genaue Koordinaten, Zielpreise, Tankmenge und Verbrauch gehören. Das letzte Ergebnis wird bei einer neuen erfolgreichen Suche ersetzt. Ihre übrigen Angaben bleiben bis zur Änderung, zum Zurücksetzen oder zum Löschen der Websitedaten gespeichert.</p>
    <p>Bei manueller Sprachwahl speichert die App das Cookie <code>tp-lang</code> für ein Jahr. Die automatische Sprachwahl entfernt es. Ein Service Worker speichert Dateien für den Offline-Start. Alte Dateiversionen werden bei der Aktivierung eines Updates entfernt. Sie können die Websitedaten in Ihrem Browser löschen.</p>
    <p>Für die technisch erforderliche Speicherung der von Ihnen angeforderten Funktionen gilt § 25 Abs. 2 Nr. 2 TDDDG. Die Verarbeitung stützt sich auf Art. 6 Abs. 1 lit. f DSGVO mit dem Interesse, die gewählten Einstellungen und die Offline-Funktion bereitzustellen. Bei deaktiviertem Speicher können diese Funktionen eingeschränkt sein.</p>
    <p>Nur mit Ihrer Einwilligung speichert die App für die lokale Preisprognose zusätzlich das gerundete Suchgebiet, den Zeitpunkt, die Kraftstoffart und den jeweiligen Tiefstpreis. Bei neuen Einträgen werden Werte außerhalb des 14-Tage-Fensters entfernt. Ohne neue Abfragen können sie auf dem Gerät verbleiben. Sie können die Funktion unter Einstellungen → Datenschutz ausschalten und damit die Aufzeichnungen löschen. Rechtsgrundlagen sind § 25 Abs. 1 TDDDG und Art. 6 Abs. 1 lit. a DSGVO.</p>

    <h2>5. Karte und Navigation</h2>
    <p>Wenn die Karte angezeigt wird, auch in der Desktopansicht, lädt Ihr Browser Kartenmaterial bei OpenFreeMap. Der Anbieter erhält dabei die IP-Adresse, technische Anfragedaten und den angeforderten Kartenausschnitt. Das berechtigte Interesse nach Art. 6 Abs. 1 lit. f DSGVO ist die räumliche Darstellung der Stationen.</p>
    <p>GPX-Dateien werden auf Ihrem Gerät ausgewertet. Wenn Sie die Navigation öffnen, erhält Apple Karten oder Google Maps das Ziel, bei Apple ggf. auch die Bezeichnung. Bei Navigation mit Zwischenstopp erhält Google Maps Start, Tankstelle und Ziel. Die jeweiligen Anbieter verarbeiten diese Angaben nach ihren eigenen Datenschutzbestimmungen.</p>
    {route?.startsWith("https://") && <p>Bei einer ausdrücklich angeforderten Straßenroute erhält der angezeigte Routingdienst Ihre IP-Adresse sowie Start und Ziel auf drei Nachkommastellen gerundet. Die Abfrage dient der von Ihnen gewünschten Routenanzeige nach Art. 6 Abs. 1 lit. f DSGVO.</p>}
    <p>Weitere Informationen bei <a href="https://osmfoundation.org/wiki/Privacy_Policy">OpenStreetMap Foundation</a>, <a href="https://www.apple.com/legal/privacy/de-ww/">Apple</a> und <a href="https://policies.google.com/privacy?hl=de">Google</a>.</p>

    <h2>6. Internationale Datenübermittlungen</h2>
    <p>Je nach Standort der Dienstleister können Daten außerhalb des Europäischen Wirtschaftsraums verarbeitet werden, insbesondere in den USA. Vercel Inc. erklärt in seinen <a href="https://vercel.com/legal/privacy-policy">Datenschutzhinweisen</a> die Teilnahme am EU-US Data Privacy Framework. Für Übermittlungen an zertifizierte US-Unternehmen im Geltungsbereich der Zertifizierung gilt der Angemessenheitsbeschluss der Europäischen Kommission nach Art. 45 DSGVO. Google erläutert die für seine Dienste eingesetzten <a href="https://policies.google.com/privacy/frameworks?hl=de">Übermittlungsmechanismen</a>. Informationen zu den jeweils geltenden Garantien und gegebenenfalls eine Kopie erhalten Sie über die oben genannte Kontaktadresse.</p>

    <h2>7. Ihre Rechte</h2>
    <p>Sie haben im Rahmen der gesetzlichen Voraussetzungen das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit. Eine erteilte Einwilligung können Sie jederzeit mit Wirkung für die Zukunft widerrufen. Die bisherige Verarbeitung bleibt davon unberührt.</p>
    <p><strong>Widerspruch nach Art. 21 DSGVO.</strong> Soweit die Verarbeitung auf berechtigten Interessen beruht, können Sie ihr aus Gründen Ihrer besonderen Situation jederzeit widersprechen. Ich verarbeite die Daten dann nur weiter, wenn zwingende schutzwürdige Gründe überwiegen oder die Verarbeitung der Geltendmachung, Ausübung oder Verteidigung von Rechtsansprüchen dient.</p>
    <p>Sie können sich bei einer Datenschutzaufsichtsbehörde beschweren, insbesondere an Ihrem Wohnort, Ihrem Arbeitsplatz oder am Ort des mutmaßlichen Verstoßes. In Hessen erreichen Sie <a href="https://datenschutz.hessen.de/service/beschwerde-uebermitteln">den Hessischen Beauftragten für Datenschutz und Informationsfreiheit</a>.</p>
    <p>Es besteht keine gesetzliche oder vertragliche Pflicht, Daten bereitzustellen. Ohne technische Verbindungsdaten ist der Aufruf nicht möglich. Die Preisprognosen führen zu keiner automatisierten Entscheidung mit rechtlicher oder vergleichbarer Wirkung.</p>
  </>;
}
