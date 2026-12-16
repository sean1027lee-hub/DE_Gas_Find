import { Operator } from "../Operator";

export const metadata = { title: "Impressum · Tankpreis" };

export default function Impressum() {
  return <>
    <h1>Impressum</h1>
    <p>Tankpreis ist ein privat betriebenes, kostenloses Angebot zum Vergleich von Kraftstoffpreisen in Deutschland.</p>
    <h2>Anbieter und Kontakt gemäß § 18 Abs. 1 MStV</h2>
    <Operator />
    <h2>Hinweise zu den Preisen</h2>
    <p>Die deutschen Stationspreise stammen von der Markttransparenzstelle für Kraftstoffe (MTS-K) über <a href="https://creativecommons.tankerkoenig.de/">Tankerkönig</a> unter <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>. Tankpreis berechnet unter anderem Entfernungen, Durchschnittspreise und mögliche Ersparnisse. Preisprognosen sind Schätzungen.</p>
    <p>Preise können sich seit der letzten Abfrage geändert haben. Maßgeblich ist der an der Zapfsäule angezeigte Preis.</p>
    <h2>Kartendaten</h2>
    <p>Karten von <a href="https://openfreemap.org/">OpenFreeMap</a> mit Daten von <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap-Mitwirkenden</a>. Ortssuche über Nominatim.</p>
  </>;
}
